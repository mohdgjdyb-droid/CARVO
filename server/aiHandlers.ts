import type { Request, Response } from 'express';
import {
  getSafeErrorMessage,
  sanitizeText,
  validateDocumentPayload,
  validateImagePayload,
} from './security.ts';

export interface AiInteractionLike {
  output_text?: string;
}

export interface AiClientLike {
  interactions: {
    create(params: Record<string, unknown>): Promise<AiInteractionLike>;
  };
}

function isTransientAiError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const status = (err as { status?: unknown }).status;
  if (status === 503 || status === 502 || status === 500 || status === 429) {
    return true;
  }
  return /503|502|500|UNAVAILABLE|high demand|overloaded|ETIMEDOUT|ECONNRESET|timeout|fetch failed/i.test(
    err.message || ''
  );
}

async function runAiInteraction(
  ai: AiClientLike,
  params: Record<string, unknown>
): Promise<AiInteractionLike> {
  try {
    return await ai.interactions.create(params);
  } catch (err) {
    if (isTransientAiError(err) && params.model === 'gemini-4-hydrogen') {
      return await ai.interactions.create({
        ...params,
        model: 'gemini-3.5-flash-lite',
      });
    }
    throw err;
  }
}

function parseAiJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function createInspectPhotoHandler(getClient: () => AiClientLike | null) {
  return async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const imageValidation = validateImagePayload(body.imageBase64, body.mimeType);

      if (!imageValidation.ok) {
        res.status(400).json({ error: imageValidation.error });
        return;
      }

      const ai = getClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run live AI photo inspection.',
        });
        return;
      }

      const areaLabel = sanitizeText(body.inspectionArea, 120) || 'General Vehicle View';
      const contextLine = sanitizeText(body.vehicleContext, 300);

      const interaction = await runAiInteraction(ai, {
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are a senior automotive pre-purchase inspection engineer in India. Analyze the submitted vehicle photograph carefully and objectively. Detect all visible scratches, dents, broken lights/glass, rust, panel misalignment, or tire wear. Estimate repair costs in Indian Rupees (INR) strictly as approximate ranges (estimatedCostMinInr and estimatedCostMaxInr) and set estimatedCostInr to the rounded midpoint. Always state what cannot be verified from a photograph alone and never claim photo inspection replaces a physical mechanic inspection.',
        input: [
          {
            type: 'image',
            mime_type: imageValidation.mimeType,
            data: imageValidation.cleanBase64,
          },
          {
            type: 'text',
            text: `Inspect this ${areaLabel} photograph.${contextLine ? ` Vehicle context: ${contextLine}.` : ''} Return structured findings with Affected Part, Damage Type, Severity (Minor/Moderate/Severe/None), approximate INR repair cost ranges (0 if undamaged), overall condition score (0-100), and mechanical limitations.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedPart: { type: 'string' },
              overallCondition: {
                type: 'string',
                enum: ['Pass', 'Needs Attention', 'Critical'],
              },
              conditionScore: { type: 'integer' },
              summary: { type: 'string' },
              findings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    item: { type: 'string' },
                    location: { type: 'string' },
                    affectedPart: { type: 'string' },
                    damageType: { type: 'string' },
                    damageSeverity: {
                      type: 'string',
                      enum: ['None', 'Minor', 'Moderate', 'Severe'],
                    },
                    severity: { type: 'string', enum: ['Pass', 'Attention', 'Critical'] },
                    detail: { type: 'string' },
                    visualEvidence: { type: 'string' },
                    confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    suggestedInspection: { type: 'string' },
                    estimatedCostInr: { type: 'integer' },
                    estimatedCostMinInr: { type: 'integer' },
                    estimatedCostMaxInr: { type: 'integer' },
                  },
                  required: [
                    'item',
                    'severity',
                    'detail',
                    'estimatedCostInr',
                    'estimatedCostMinInr',
                    'estimatedCostMaxInr',
                  ],
                },
              },
              mechanicalLimitationNote: { type: 'string' },
              buyerAdvice: { type: 'string' },
            },
            required: [
              'detectedPart',
              'overallCondition',
              'conditionScore',
              'summary',
              'findings',
              'mechanicalLimitationNote',
              'buyerAdvice',
            ],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The AI inspector returned an empty response. Please try again with a clearer photo.',
        });
        return;
      }

      const parsed = parseAiJsonObject(rawText);
      if (!parsed) {
        res.status(502).json({
          error: 'The AI inspector returned an unreadable response format. Please retry.',
        });
        return;
      }

      const rawFindings = Array.isArray(parsed.findings) ? parsed.findings : [];
      const findings = rawFindings.map((entry) => {
        const f = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        const minCost = Math.max(0, Math.round(Number(f.estimatedCostMinInr) || 0));
        const maxCost = Math.max(minCost, Math.round(Number(f.estimatedCostMaxInr) || minCost));
        const midCost =
          typeof f.estimatedCostInr === 'number'
            ? Math.max(0, Math.round(f.estimatedCostInr))
            : Math.round((minCost + maxCost) / 2);

        const damageSeverity =
          f.damageSeverity === 'None' ||
          f.damageSeverity === 'Minor' ||
          f.damageSeverity === 'Moderate' ||
          f.damageSeverity === 'Severe'
            ? f.damageSeverity
            : f.severity === 'Pass'
              ? 'None'
              : f.severity === 'Critical'
                ? 'Severe'
                : 'Minor';

        return {
          item: sanitizeText(f.item || f.affectedPart, 140) || 'Visual Observation',
          location: sanitizeText(f.location || f.affectedPart, 120) || areaLabel,
          affectedPart: sanitizeText(f.affectedPart || f.item, 140) || areaLabel,
          damageType: sanitizeText(f.damageType, 100) || (damageSeverity === 'None' ? 'None' : 'Surface Wear'),
          damageSeverity,
          severity:
            f.severity === 'Pass' || f.severity === 'Critical' ? f.severity : 'Attention',
          detail: sanitizeText(f.detail, 400) || 'Inspect closely in person.',
          visualEvidence:
            sanitizeText(f.visualEvidence || f.detail, 260) || 'Visible in uploaded photograph.',
          confidence:
            f.confidence === 'High' || f.confidence === 'Low' ? f.confidence : 'Medium',
          suggestedInspection:
            sanitizeText(f.suggestedInspection, 240) ||
            'Verify physically under daylight and with a mechanic.',
          estimatedCostInr: midCost,
          estimatedCostMinInr: minCost,
          estimatedCostMaxInr: maxCost,
        };
      });

      const scoreRaw = Number(parsed.conditionScore);
      const conditionScore = Number.isFinite(scoreRaw)
        ? Math.max(0, Math.min(100, Math.round(scoreRaw)))
        : 70;

      const overallCondition =
        parsed.overallCondition === 'Pass' ||
        parsed.overallCondition === 'Critical' ||
        parsed.overallCondition === 'Needs Attention'
          ? parsed.overallCondition
          : 'Needs Attention';

      res.json({
        detectedPart: sanitizeText(parsed.detectedPart, 160) || areaLabel,
        overallCondition,
        conditionScore,
        summary:
          sanitizeText(parsed.summary, 600) ||
          'Visual inspection completed based on visible areas of the photograph.',
        findings,
        mechanicalLimitationNote:
          sanitizeText(parsed.mechanicalLimitationNote, 500) ||
          'A photograph only shows visible surfaces. Internal engine health, transmission smoothness, suspension wear, electrical faults, and hidden structural repairs require an in-person physical mechanic inspection.',
        buyerAdvice:
          sanitizeText(parsed.buyerAdvice, 500) ||
          'Confirm all findings in person with a physical mechanic before finalizing the price.',
      });
    } catch (err: unknown) {
      const safeMsg = getSafeErrorMessage(err, 'Unable to analyze vehicle photo right now.');
      console.error('AI photo inspection failed:', safeMsg);
      res.status(502).json({ error: safeMsg });
    }
  };
}

export function createInspectExteriorHandler(getClient: () => AiClientLike | null) {
  return async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawAngles = Array.isArray(body.angles) ? body.angles : [];

      if (rawAngles.length === 0 || rawAngles.length > 4) {
        res.status(400).json({
          error: 'Upload 1 to 4 exterior angle photographs (Front, Back, Left, Right).',
        });
        return;
      }

      const validatedBlocks: Array<{
        angle: string;
        cleanBase64: string;
        mimeType: string;
      }> = [];

      for (const entry of rawAngles) {
        if (!entry || typeof entry !== 'object') {
          res.status(400).json({ error: 'Invalid exterior angle payload.' });
          return;
        }
        const rec = entry as Record<string, unknown>;
        const angleName = sanitizeText(rec.angle, 30) || 'Exterior';
        const imgCheck = validateImagePayload(rec.imageBase64, rec.mimeType);
        if (!imgCheck.ok) {
          res.status(400).json({ error: `${angleName} photo: ${imgCheck.error}` });
          return;
        }
        validatedBlocks.push({
          angle: angleName,
          cleanBase64: imgCheck.cleanBase64,
          mimeType: imgCheck.mimeType,
        });
      }

      const ai = getClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to inspect exterior photos.',
        });
        return;
      }

      const vehicleContext = sanitizeText(body.vehicleContext, 300);
      const inputBlocks: Array<Record<string, unknown>> = [];
      for (const block of validatedBlocks) {
        inputBlocks.push({
          type: 'text',
          text: `Angle: ${block.angle}`,
        });
        inputBlocks.push({
          type: 'image',
          mime_type: block.mimeType,
          data: block.cleanBase64,
        });
      }
      inputBlocks.push({
        type: 'text',
        text: `Perform a full Indian used-car exterior visual damage & scratch inspection across these ${validatedBlocks.length} angle photo(s).${vehicleContext ? ` Vehicle: ${vehicleContext}.` : ''} Detect all visible scratches, dents, broken lights/glass, panel gaps, and rust. Return structured JSON with Affected Part, Damage Type, Severity (Minor/Moderate/Severe), approximate INR repair cost range, and an Overall Exterior Condition Score (0-100).`,
      });

      const interaction = await runAiInteraction(ai, {
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are a senior automotive bodyshop & pre-purchase inspector in India. Inspect all submitted car angle photos objectively. Only report defects visible in the photographs. Estimate repair costs in INR as realistic Indian workshop ranges. Always include a mechanical limitation note clarifying that exterior photos cannot verify engine, transmission, underbody, or suspension health.',
        input: inputBlocks,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallExteriorScore: { type: 'integer' },
              summary: { type: 'string' },
              findings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    angle: { type: 'string' },
                    affectedPart: { type: 'string' },
                    damageType: { type: 'string' },
                    severity: { type: 'string', enum: ['Minor', 'Moderate', 'Severe', 'None'] },
                    detail: { type: 'string' },
                    estimatedCostInr: { type: 'integer' },
                    estimatedCostMinInr: { type: 'integer' },
                    estimatedCostMaxInr: { type: 'integer' },
                  },
                  required: [
                    'angle',
                    'affectedPart',
                    'damageType',
                    'severity',
                    'detail',
                    'estimatedCostInr',
                    'estimatedCostMinInr',
                    'estimatedCostMaxInr',
                  ],
                },
              },
              mechanicalLimitationNote: { type: 'string' },
              buyerAdvice: { type: 'string' },
            },
            required: [
              'overallExteriorScore',
              'summary',
              'findings',
              'mechanicalLimitationNote',
              'buyerAdvice',
            ],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Exterior AI inspector returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = parseAiJsonObject(rawText);
      if (!parsed) {
        res.status(502).json({
          error: 'Exterior AI inspector returned an unreadable response format. Please retry.',
        });
        return;
      }
      const rawFindings = Array.isArray(parsed.findings) ? parsed.findings : [];
      const findings = rawFindings.map((entry) => {
        const f = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
        const minCost = Math.max(0, Math.round(Number(f.estimatedCostMinInr) || 0));
        const maxCost = Math.max(minCost, Math.round(Number(f.estimatedCostMaxInr) || minCost));
        const midCost =
          typeof f.estimatedCostInr === 'number'
            ? Math.max(0, Math.round(f.estimatedCostInr))
            : Math.round((minCost + maxCost) / 2);
        const sev =
          f.severity === 'Minor' ||
          f.severity === 'Moderate' ||
          f.severity === 'Severe' ||
          f.severity === 'None'
            ? f.severity
            : 'Minor';

        return {
          angle: sanitizeText(f.angle, 30) || 'Exterior',
          affectedPart: sanitizeText(f.affectedPart, 140) || 'Body Panel',
          damageType: sanitizeText(f.damageType, 100) || 'Surface Inspection',
          severity: sev,
          detail: sanitizeText(f.detail, 400) || 'Inspect closely in person.',
          estimatedCostInr: midCost,
          estimatedCostMinInr: minCost,
          estimatedCostMaxInr: maxCost,
        };
      });

      const scoreRaw = Number(parsed.overallExteriorScore);
      const overallExteriorScore = Number.isFinite(scoreRaw)
        ? Math.max(0, Math.min(100, Math.round(scoreRaw)))
        : 75;

      const totalEstimatedRepairInr = findings.reduce(
        (sum, f) => sum + (f.severity === 'None' ? 0 : f.estimatedCostInr),
        0
      );

      res.json({
        overallExteriorScore,
        totalEstimatedRepairInr,
        anglesAnalyzed: validatedBlocks.map((b) => b.angle),
        summary:
          sanitizeText(parsed.summary, 600) ||
          'Exterior visual inspection completed across uploaded angles.',
        findings,
        mechanicalLimitationNote:
          sanitizeText(parsed.mechanicalLimitationNote, 500) ||
          'Exterior photographs only capture visible body panels and paintwork. Engine, gearbox, suspension, brakes, and chassis underbody require a physical mechanic inspection.',
        buyerAdvice:
          sanitizeText(parsed.buyerAdvice, 500) ||
          'Use the estimated body-repair range during price negotiation and verify structural pillars in person.',
      });
    } catch (err: unknown) {
      const safeMsg = getSafeErrorMessage(err, 'Unable to analyze exterior photos right now.');
      console.error('Multi-angle exterior inspection failed:', safeMsg);
      res.status(502).json({ error: safeMsg });
    }
  };
}

export function createScanDocumentHandler(getClient: () => AiClientLike | null) {
  return async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const docType =
        body.docType === 'rc' || body.docType === 'insurance' || body.docType === 'challan'
          ? body.docType
          : null;

      if (!docType) {
        res.status(400).json({ error: 'Document type must be rc, insurance, or challan.' });
        return;
      }

      const fileCheck = validateDocumentPayload(body.fileBase64, body.mimeType);
      if (!fileCheck.ok) {
        res.status(400).json({ error: fileCheck.error });
        return;
      }

      const ai = getClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Offline OCR fallback can still process image files.',
        });
        return;
      }

      const blockType = fileCheck.mimeType === 'application/pdf' ? 'document' : 'image';

      const schemaByType: Record<'rc' | 'insurance' | 'challan', Record<string, unknown>> = {
        rc: {
          type: 'object',
          properties: {
            registrationNumber: { type: 'string' },
            ownerName: { type: 'string' },
            ownerSerial: { type: 'string' },
            makerModel: { type: 'string' },
            registrationYear: { type: 'string' },
            fuelType: { type: 'string' },
            chassisLast5: { type: 'string' },
            engineLast5: { type: 'string' },
            financerHypothecation: { type: 'string' },
          },
          required: [
            'registrationNumber',
            'ownerName',
            'ownerSerial',
            'makerModel',
            'registrationYear',
            'fuelType',
            'chassisLast5',
            'engineLast5',
            'financerHypothecation',
          ],
        },
        insurance: {
          type: 'object',
          properties: {
            insurerName: { type: 'string' },
            policyNumber: { type: 'string' },
            policyType: { type: 'string' },
            expiryDate: { type: 'string' },
          },
          required: ['insurerName', 'policyNumber', 'policyType', 'expiryDate'],
        },
        challan: {
          type: 'object',
          properties: {
            challanNumber: { type: 'string' },
            date: { type: 'string' },
            offense: { type: 'string' },
            fineAmountInr: { type: 'integer' },
            status: { type: 'string', enum: ['Pending', 'Paid', 'Unknown'] },
          },
          required: ['challanNumber', 'date', 'offense', 'fineAmountInr', 'status'],
        },
      };

      const instructionByType: Record<'rc' | 'insurance' | 'challan', string> = {
        rc: 'Extract Indian Vehicle Registration Certificate (RC) fields from this document. Use empty string "" if any field is not legible. For ownerSerial return "1", "2", or "3+". For chassisLast5 and engineLast5 extract only the last 5 characters.',
        insurance:
          'Extract Indian Motor Insurance Policy fields: insurerName, policyNumber, policyType (e.g. Comprehensive / Third-Party / Standalone OD), and expiryDate. Use empty string "" if illegible.',
        challan:
          'Extract Indian Traffic e-Challan receipt fields: challanNumber, date, offense, fineAmountInr (integer INR, 0 if not found), and status ("Pending", "Paid", or "Unknown").',
      };

      const interaction = await runAiInteraction(ai, {
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an accurate Indian automotive document OCR & extraction assistant. Extract only fields visibly present in the document. Never guess or fabricate missing values—return empty string "" or 0 if not readable.',
        input: [
          {
            type: blockType,
            mime_type: fileCheck.mimeType,
            data: fileCheck.cleanBase64,
          },
          {
            type: 'text',
            text: instructionByType[docType],
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: schemaByType[docType],
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Document scanner returned an empty response.',
        });
        return;
      }

      const parsed = parseAiJsonObject(rawText);
      if (!parsed) {
        res.status(502).json({
          error: 'Document scanner returned an unreadable response format. Please retry.',
        });
        return;
      }
      const sanitized: Record<string, unknown> = { docType, source: 'gemini_vision' };

      for (const [key, val] of Object.entries(parsed)) {
        if (key === 'fineAmountInr') {
          sanitized[key] = Math.max(0, Math.round(Number(val) || 0));
        } else {
          sanitized[key] = sanitizeText(val, 160);
        }
      }

      res.json(sanitized);
    } catch (err: unknown) {
      const safeMsg = getSafeErrorMessage(err, 'Unable to scan document right now.');
      console.error('Document scan failed:', safeMsg);
      res.status(502).json({ error: safeMsg });
    }
  };
}

export function createVehicleSpecsHandler(getClient: () => AiClientLike | null) {
  return async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const make = sanitizeText(body.make, 80);
      const model = sanitizeText(body.model, 80);
      const fuelType = sanitizeText(body.fuelType, 30) || 'Petrol';

      if (!make || !model) {
        res.status(400).json({ error: 'Vehicle make and model are required.' });
        return;
      }

      const ai = getClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured for live specs lookup.',
        });
        return;
      }

      const interaction = await runAiInteraction(ai, {
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an Indian automotive specifications database. Provide accurate Indian-market specifications for the requested car model.',
        input: `Provide Indian-spec details for ${make} ${model} (${fuelType}): engineCc (string like "1497 cc" or "Electric"), mileageKmpl (string like "17.4 km/l" or "452 km range"), seating (integer), bodyType (e.g. "Compact SUV", "Sedan", "Hatchback", "MPV"), segment (one of: "Hatchback", "Compact SUV", "Mid-size Sedan", "Mid-size SUV", "MPV / Full-size"), and typicalExShowroomInr (integer INR).`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              engineCc: { type: 'string' },
              mileageKmpl: { type: 'string' },
              seating: { type: 'integer' },
              bodyType: { type: 'string' },
              segment: {
                type: 'string',
                enum: [
                  'Hatchback',
                  'Compact SUV',
                  'Mid-size Sedan',
                  'Mid-size SUV',
                  'MPV / Full-size',
                ],
              },
              typicalExShowroomInr: { type: 'integer' },
            },
            required: [
              'engineCc',
              'mileageKmpl',
              'seating',
              'bodyType',
              'segment',
              'typicalExShowroomInr',
            ],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty specs response from AI.' });
        return;
      }

      const parsed = parseAiJsonObject(rawText);
      if (!parsed) {
        res.status(502).json({
          error: 'Vehicle specs lookup returned an unreadable response format. Please retry.',
        });
        return;
      }
      res.json({
        engineCc: sanitizeText(parsed.engineCc, 40) || 'N/A',
        mileageKmpl: sanitizeText(parsed.mileageKmpl, 40) || 'N/A',
        seating: Math.max(2, Math.min(9, Math.round(Number(parsed.seating) || 5))),
        bodyType: sanitizeText(parsed.bodyType, 40) || 'Car',
        segment: sanitizeText(parsed.segment, 40) || 'Compact SUV',
        typicalExShowroomInr: Math.max(
          400000,
          Math.round(Number(parsed.typicalExShowroomInr) || 1000000)
        ),
      });
    } catch (err: unknown) {
      const safeMsg = getSafeErrorMessage(err, 'Unable to fetch vehicle specifications.');
      console.error('Vehicle specs lookup failed:', safeMsg);
      res.status(502).json({ error: safeMsg });
    }
  };
}

export function createExplainReportHandler(getClient: () => AiClientLike | null) {
  return async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const vehicleSummary = sanitizeText(body.vehicleSummary, 3500);
      const language = body.language === 'english' ? 'english' : 'hinglish';

      if (!vehicleSummary) {
        res.status(400).json({ error: 'Vehicle report context is required.' });
        return;
      }

      const ai = getClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to generate AI buyer report explanations.',
        });
        return;
      }

      const langInstruction =
        language === 'hinglish'
          ? 'Write headlineSummary, hiddenRisks bullets, and negotiationScript in simple, natural everyday Hinglish (easy Hindi written in English script, e.g. "Is gaadi par bank hypothecation check zaroori hai...") so a first-time Indian car buyer understands effortlessly.'
          : 'Write headlineSummary, hiddenRisks bullets, and negotiationScript in plain, beginner-friendly English.';

      const interaction = await runAiInteraction(ai, {
        model: 'gemini-4-hydrogen',
        system_instruction: `You are CARVO AI Buyer Advisor ("Puri Report Samjhein"). Evaluate all provided vehicle data, seller asking price, document status, pending challans, exterior damage findings, and maintenance estimates. ${langInstruction} IMPORTANT SAFETY RULE: Never return "Safe to Buy" or a definitive "High Risk / Avoid" when critical documents (RC, Hypothecation/Loan, Insurance, or Challans) are marked UNAVAILABLE or VERIFICATION REQUIRED—use "Verification Required" or "Buy with Caution / Negotiate" and clearly list what must be verified first.`,
        input: `Analyze this complete vehicle dossier and generate the buyer verdict:\n\n${vehicleSummary}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verdictBadge: {
                type: 'string',
                enum: [
                  'Safe to Buy',
                  'Buy with Caution / Negotiate',
                  'High Risk / Avoid',
                  'Verification Required',
                ],
              },
              verdictTone: { type: 'string', enum: ['green', 'yellow', 'red'] },
              headlineSummary: { type: 'string' },
              hiddenRisks: {
                type: 'array',
                items: { type: 'string' },
              },
              recommendedOfferInr: { type: 'integer' },
              negotiationScript: { type: 'string' },
            },
            required: [
              'verdictBadge',
              'verdictTone',
              'headlineSummary',
              'hiddenRisks',
              'recommendedOfferInr',
              'negotiationScript',
            ],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'AI report explainer returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = parseAiJsonObject(rawText);
      if (!parsed) {
        res.status(502).json({
          error: 'AI report explainer returned an unreadable response format. Please retry.',
        });
        return;
      }
      res.json({
        verdictBadge:
          parsed.verdictBadge === 'Safe to Buy' ||
          parsed.verdictBadge === 'High Risk / Avoid' ||
          parsed.verdictBadge === 'Verification Required'
            ? parsed.verdictBadge
            : 'Buy with Caution / Negotiate',
        verdictTone:
          parsed.verdictTone === 'green' || parsed.verdictTone === 'red'
            ? parsed.verdictTone
            : 'yellow',
        headlineSummary:
          sanitizeText(parsed.headlineSummary, 500) ||
          'Review the deductions and verify original RC documents before making an offer.',
        hiddenRisks: Array.isArray(parsed.hiddenRisks)
          ? parsed.hiddenRisks
              .map((r) => sanitizeText(r, 260))
              .filter(Boolean)
              .slice(0, 6)
          : [],
        recommendedOfferInr: Math.max(
          100000,
          Math.round(Number(parsed.recommendedOfferInr) || 500000)
        ),
        negotiationScript:
          sanitizeText(parsed.negotiationScript, 500) ||
          'Share the verified repair & challan deductions politely to negotiate a fair price.',
      });
    } catch (err: unknown) {
      const safeMsg = getSafeErrorMessage(err, 'Unable to explain the report right now.');
      console.error('Report explanation failed:', safeMsg);
      res.status(502).json({ error: safeMsg });
    }
  };
}

export function createAssistantHandler(getClient: () => AiClientLike | null) {
  return async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const question = sanitizeText(body.question, 1000);

      if (!question) {
        res.status(400).json({ error: 'Please enter a valid question for the CARVO AI Expert.' });
        return;
      }

      const ai = getClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to chat with the CARVO AI Expert.',
        });
        return;
      }

      const vehicleSummary = sanitizeText(body.vehicleSummary, 3500);
      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const historyLines = rawHistory
        .slice(-8)
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return '';
          const rec = entry as Record<string, unknown>;
          const role = rec.role === 'user' ? 'Buyer' : 'CARVO Expert';
          const text = sanitizeText(rec.text, 600);
          return text ? `${role}: ${text}` : '';
        })
        .filter(Boolean)
        .join('\n');

      const prompt = [
        vehicleSummary
          ? `Active Vehicle Context (treat missing or "Unavailable" fields strictly as unknown—never invent them):\n${vehicleSummary}`
          : 'Active Vehicle Context: None provided. Answer as a general Indian used-car buying, inspection, valuation, documentation, and ownership advisor, and mention what vehicle details would help refine the advice.',
        historyLines ? `Recent Conversation:\n${historyLines}` : '',
        `Buyer Question: ${question}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await runAiInteraction(ai, {
        model: 'gemini-4-hydrogen',
        system_instruction: [
          'You are CARVO AI Expert ("Gaadi Ke Baare Mein Sawal Puchein"), an objective automotive advisor specializing in the Indian used-car market.',
          'Respond in the same language or style as the buyer (Hindi, Hinglish, or English).',
          'Your expertise covers: used-car buying decisions, visual & physical inspection findings, price negotiation strategy, routine maintenance & repair ranges in INR (₹ / Lakhs), ongoing ownership costs (insurance, fuel, depreciation), valuation factors, Indian vehicle documentation (RC validity, hypothecation Form 35 & bank NOC, Form 29/30 transfer, PUC, NCB insurance transfer, e-challans), and risk identification.',
          'Rules:',
          '1. Base vehicle-specific advice strictly on the Active Vehicle Context provided.',
          '2. Explicitly disclose when RC, service history, challan, or inspection data is marked as Demo Data, User-Entered, or Unavailable—never pretend unavailable records exist.',
          '3. State repair and valuation numbers as approximate ranges unless exact figures are provided in context.',
          '4. Keep answers clear, friendly, and practical (3–5 concise bullet points or short paragraphs).',
        ].join(' '),
        input: prompt,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'CARVO AI Expert returned an empty response. Please rephrase and try again.',
        });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const safeMsg = getSafeErrorMessage(err, 'CARVO AI Expert could not respond right now.');
      console.error('AI assistant failed:', safeMsg);
      res.status(502).json({ error: safeMsg });
    }
  };
}
