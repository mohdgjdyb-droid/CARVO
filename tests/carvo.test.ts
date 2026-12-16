import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { validateAndNormalizeRegistration } from '../shared/registration.ts';
import {
  createAssistantHandler,
  createExplainReportHandler,
  createInspectExteriorHandler,
  createInspectPhotoHandler,
  createScanDocumentHandler,
  createVehicleSpecsHandler,
  type AiClientLike,
} from '../server/aiHandlers.ts';
import {
  createRateLimiter,
  validateDocumentPayload,
  validateImagePayload,
} from '../server/security.ts';
import {
  lookupVehicleByRegistration,
  type VehicleDataProvider,
} from '../server/vehicleLookup.ts';
import { createApp } from '../server.ts';
import {
  calculateIndianMaintenanceSchedule,
  lookupLocalIndianCarSpecs,
} from '../src/data/indianCars.ts';
import {
  calculateVehicleMetrics,
  createCustomVehicle,
  detectDocumentInconsistencies,
  getVehicleProvenance,
} from '../src/data/vehicles.ts';
import { parseDocumentText } from '../src/utils/documentOcrFallback.ts';
import {
  BackupStateSchema,
  ScannedRcSchema,
  validateExtractedDocument,
} from '../src/utils/documentSchemas.ts';

// Minimal valid 36-byte JPEG payload (SOI + APP0 marker + padding + EOI)
const VALID_JPEG_BUFFER = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]),
  Buffer.alloc(24, 0x01),
  Buffer.from([0xff, 0xd9]),
]);
const VALID_JPEG_BASE64 = VALID_JPEG_BUFFER.toString('base64');

async function withServer(
  app: express.Express,
  fn: (baseUrl: string) => Promise<void>
) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

test('Registration validation & normalization: valid standard & BH plates', () => {
  const mh = validateAndNormalizeRegistration('mh12tr4829');
  assert.equal(mh.valid, true);
  assert.equal(mh.normalized, 'MH 12 TR 4829');
  assert.equal(mh.stateName, 'Maharashtra');
  assert.equal(mh.rtoCode, 'MH-12');

  const dl = validateAndNormalizeRegistration('dl 8c aa 1234');
  assert.equal(dl.valid, true);
  assert.equal(dl.normalized, 'DL 08 CAA 1234');
  assert.equal(dl.stateName, 'Delhi');

  const bh = validateAndNormalizeRegistration('22bh4821ab');
  assert.equal(bh.valid, true);
  assert.equal(bh.normalized, '22 BH 4821 AB');
  assert.equal(bh.seriesType, 'BH');
});

test('Registration validation: rejects invalid and malicious plates', () => {
  for (const bad of ['', '12345', 'ZZ 12 AB 1234', '<script>alert(1)</script>', 'MH-12']) {
    const res = validateAndNormalizeRegistration(bad);
    assert.equal(res.valid, false, `Expected "${bad}" to be invalid`);
    assert.equal(res.seriesType, 'INVALID');
  }
});

test('Vehicle lookup returns provider_unavailable without fabricating data', async () => {
  const originalUrl = process.env.VEHICLE_DATA_PROVIDER_URL;
  const originalKey = process.env.VEHICLE_DATA_API_KEY;
  delete process.env.VEHICLE_DATA_PROVIDER_URL;
  delete process.env.VEHICLE_DATA_API_KEY;

  try {
    const app = createApp();
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/vehicle-lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationNumber: 'tn09bx2024' }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, 'provider_unavailable');
      assert.equal(body.normalizedRegistration, 'TN 09 BX 2024');
      assert.equal(body.decodedRegion.stateName, 'Tamil Nadu');
      assert.equal(body.providerConfigured, false);
      assert.equal(body.verifiedVehicle, undefined);

      // Invalid plate returns 400
      const badRes = await fetch(`${baseUrl}/api/vehicle-lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationNumber: 'NOT-A-PLATE' }),
      });
      assert.equal(badRes.status, 400);
      const badBody = await badRes.json();
      assert.equal(badBody.status, 'invalid_format');
    });
  } finally {
    if (originalUrl !== undefined) process.env.VEHICLE_DATA_PROVIDER_URL = originalUrl;
    if (originalKey !== undefined) process.env.VEHICLE_DATA_API_KEY = originalKey;
  }
});

test('Vehicle lookup uses authorized provider when configured', async () => {
  const mockProvider: VehicleDataProvider = {
    name: 'Mock Authorized Vahan Gateway',
    isConfigured: () => true,
    async lookup(normalizedReg) {
      return {
        registrationNumber: normalizedReg,
        make: 'Hyundai',
        model: 'i20',
        year: 2022,
        rcStatus: 'Active',
      } as unknown as Awaited<ReturnType<VehicleDataProvider['lookup']>>;
    },
  };

  const result = await lookupVehicleByRegistration('ka01ab9988', mockProvider);
  assert.equal(result.status, 'verified');
  assert.equal(result.normalizedRegistration, 'KA 01 AB 9988');
  assert.equal(result.verifiedVehicle?.make, 'Hyundai');
});

test('Image validation rejects unsupported MIME, invalid base64, and spoofed magic bytes', () => {
  assert.equal(validateImagePayload(VALID_JPEG_BASE64, 'image/jpeg').ok, true);
  assert.equal(validateImagePayload(VALID_JPEG_BASE64, 'image/gif').ok, false);
  assert.equal(validateImagePayload('not-base64!!!', 'image/jpeg').ok, false);

  const textAsJpeg = Buffer.from('This is plain text disguised as JPEG').toString('base64');
  const spoofCheck = validateImagePayload(textAsJpeg, 'image/jpeg');
  assert.equal(spoofCheck.ok, false);
});

test('Inspect photo & Assistant return 503 when GEMINI_API_KEY is missing', async () => {
  const app = express();
  app.use(express.json());
  app.post('/api/inspect-photo', createInspectPhotoHandler(() => null));
  app.post('/api/assistant', createAssistantHandler(() => null));

  await withServer(app, async (baseUrl) => {
    const inspectRes = await fetch(`${baseUrl}/api/inspect-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: VALID_JPEG_BASE64,
        mimeType: 'image/jpeg',
        inspectionArea: 'Front Bumper',
      }),
    });
    assert.equal(inspectRes.status, 503);
    const inspectBody = await inspectRes.json();
    assert.match(inspectBody.error, /GEMINI_API_KEY/i);

    const astRes = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Is 40k km high for a 2021 petrol SUV?' }),
    });
    assert.equal(astRes.status, 503);
    const astBody = await astRes.json();
    assert.match(astBody.error, /GEMINI_API_KEY/i);
  });
});

test('Inspect photo handles AI errors, empty responses, and valid range outputs', async () => {
  let mode: 'throw' | 'empty' | 'bad_json' | 'valid' = 'throw';

  const mockAi: AiClientLike = {
    interactions: {
      async create() {
        if (mode === 'throw') throw new Error('Upstream AI error with internal token sk-secret');
        if (mode === 'empty') return { output_text: '   ' };
        if (mode === 'bad_json') return { output_text: '{not valid json' };
        return {
          output_text: JSON.stringify({
            detectedPart: 'Front Bumper Corner',
            overallCondition: 'Needs Attention',
            conditionScore: 78,
            summary: 'Minor cosmetic scuff visible on bumper corner.',
            findings: [
              {
                item: 'Corner Paint Scuff',
                severity: 'Attention',
                detail: 'Surface clear-coat scrape.',
                estimatedCostInr: 4500,
                estimatedCostMinInr: 3500,
                estimatedCostMaxInr: 5500,
              },
            ],
            mechanicalLimitationNote:
              'Visual check cannot inspect behind-bumper sensors or mechanical parts.',
            buyerAdvice: 'Deduct approx ₹3,500–₹5,500 for touch-up.',
          }),
        };
      },
    },
  };

  const app = express();
  app.use(express.json());
  app.post('/api/inspect-photo', createInspectPhotoHandler(() => mockAi));

  await withServer(app, async (baseUrl) => {
    mode = 'throw';
    const failRes = await fetch(`${baseUrl}/api/inspect-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: VALID_JPEG_BASE64, mimeType: 'image/jpeg' }),
    });
    assert.equal(failRes.status, 502);
    const failBody = await failRes.json();
    assert.equal(failBody.error.includes('sk-secret'), false);

    mode = 'empty';
    const emptyRes = await fetch(`${baseUrl}/api/inspect-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: VALID_JPEG_BASE64, mimeType: 'image/jpeg' }),
    });
    assert.equal(emptyRes.status, 502);

    mode = 'bad_json';
    const badJsonRes = await fetch(`${baseUrl}/api/inspect-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: VALID_JPEG_BASE64, mimeType: 'image/jpeg' }),
    });
    assert.equal(badJsonRes.status, 502);

    mode = 'valid';
    const okRes = await fetch(`${baseUrl}/api/inspect-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: VALID_JPEG_BASE64, mimeType: 'image/jpeg' }),
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.conditionScore, 78);
    assert.equal(okBody.findings[0].estimatedCostMinInr, 3500);
    assert.equal(okBody.findings[0].estimatedCostMaxInr, 5500);
    assert.match(okBody.mechanicalLimitationNote, /mechanical/i);
  });
});

test('Assistant works with and without vehicle context, and handles failures/empty output', async () => {
  let capturedInput = '';
  let behavior: 'ok' | 'empty' | 'throw' = 'ok';

  const mockAi: AiClientLike = {
    interactions: {
      async create(params) {
        capturedInput = String(params.input || '');
        if (behavior === 'throw') throw new Error('Network failure');
        if (behavior === 'empty') return { output_text: '' };
        return { output_text: 'Check Form 29/30 and bank NOC before paying.' };
      },
    },
  };

  const app = express();
  app.use(express.json());
  app.post('/api/assistant', createAssistantHandler(() => mockAi));

  await withServer(app, async (baseUrl) => {
    // 1. With vehicle context
    const withCtx = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'What should I verify?',
        vehicleSummary: '2021 Hyundai Creta (MH 12 TR 4829), Docs: Demo Data',
      }),
    });
    assert.equal(withCtx.status, 200);
    assert.match(capturedInput, /MH 12 TR 4829/);

    // 2. Without vehicle context
    const withoutCtx = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'What documents are needed for RC transfer in India?',
      }),
    });
    assert.equal(withoutCtx.status, 200);
    assert.match(capturedInput, /None provided/i);

    // 3. Empty question -> 400
    const badQ = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '   ' }),
    });
    assert.equal(badQ.status, 400);

    // 4. Empty AI response -> 502
    behavior = 'empty';
    const emptyRes = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Help?' }),
    });
    assert.equal(emptyRes.status, 502);

    // 5. Upstream AI throw -> 502
    behavior = 'throw';
    const errRes = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Help?' }),
    });
    assert.equal(errRes.status, 502);
  });
});

test('Rate limiter returns 429 after threshold is exceeded', async () => {
  const app = express();
  app.use(createRateLimiter({ windowMs: 60_000, maxRequests: 2, name: 'test' }));
  app.get('/ping', (_req, res) => res.json({ ok: true }));

  await withServer(app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/ping`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/ping`)).status, 200);
    const limited = await fetch(`${baseUrl}/ping`);
    assert.equal(limited.status, 429);
    assert.ok(limited.headers.get('retry-after'));
  });
});

test('Document validation supports valid PDF magic bytes and rejects spoofed PDFs', () => {
  const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n').toString('base64');
  assert.equal(validateDocumentPayload(validPdf, 'application/pdf').ok, true);

  const spoofPdf = Buffer.from('Not actually a PDF').toString('base64');
  assert.equal(validateDocumentPayload(spoofPdf, 'application/pdf').ok, false);
});

test('Scan document, exterior 4-angle inspection, vehicle specs, and explain-report handlers work end-to-end', async () => {
  const validPdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n').toString('base64');
  let capturedPrompt = '';

  const mockAi: AiClientLike = {
    interactions: {
      async create(params) {
        const inputStr =
          typeof params.input === 'string'
            ? params.input
            : JSON.stringify(params.input || '');
        capturedPrompt = inputStr;

        if (inputStr.includes('Registration Certificate')) {
          return {
            output_text: JSON.stringify({
              registrationNumber: 'MH 12 TR 4829',
              ownerName: 'Aarav Mehta',
              ownerSerial: '1',
              makerModel: 'Hyundai Creta',
              registrationYear: '2021',
              fuelType: 'Petrol',
              chassisLast5: '84921',
              engineLast5: '19304',
              financerHypothecation: 'HDFC Bank Ltd',
            }),
          };
        }

        if (inputStr.includes('4 angle photo') || inputStr.includes('angle photo')) {
          return {
            output_text: JSON.stringify({
              overallExteriorScore: 81,
              summary: 'Minor front bumper scuff and rear door dent.',
              findings: [
                {
                  angle: 'Front',
                  affectedPart: 'Front Bumper',
                  damageType: 'Scratch',
                  severity: 'Minor',
                  detail: 'Shallow clear-coat scratch.',
                  estimatedCostInr: 4000,
                  estimatedCostMinInr: 3000,
                  estimatedCostMaxInr: 5000,
                },
              ],
              mechanicalLimitationNote:
                'Exterior photos cannot inspect engine or suspension health.',
              buyerAdvice: 'Negotiate ₹4,000 for bumper paint blend.',
            }),
          };
        }

        if (inputStr.includes('Indian-spec details')) {
          return {
            output_text: JSON.stringify({
              engineCc: '1493 cc',
              mileageKmpl: '20.2 km/l',
              seating: 5,
              bodyType: 'Compact SUV',
              segment: 'Compact SUV',
              typicalExShowroomInr: 1450000,
            }),
          };
        }

        return {
          output_text: JSON.stringify({
            verdictBadge: 'Buy with Caution / Negotiate',
            verdictTone: 'yellow',
            headlineSummary: 'Gaadi achi hai par bank NOC aur bumper touch-up check zaroori hai.',
            hiddenRisks: ['Hypothecation NOC verify karein', 'Bumper scratch repair ~₹4,000'],
            recommendedOfferInr: 1180000,
            negotiationScript: 'Bumper paint aur pending challan adjust karke ₹11.80L final karte hain.',
          }),
        };
      },
    },
  };

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.post('/api/scan-document', createScanDocumentHandler(() => mockAi));
  app.post('/api/inspect-exterior', createInspectExteriorHandler(() => mockAi));
  app.post('/api/vehicle-specs', createVehicleSpecsHandler(() => mockAi));
  app.post('/api/explain-report', createExplainReportHandler(() => mockAi));

  await withServer(app, async (baseUrl) => {
    // 1. Scan RC PDF
    const rcRes = await fetch(`${baseUrl}/api/scan-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        docType: 'rc',
        fileBase64: validPdfBase64,
        mimeType: 'application/pdf',
      }),
    });
    assert.equal(rcRes.status, 200);
    const rcBody = await rcRes.json();
    assert.equal(rcBody.registrationNumber, 'MH 12 TR 4829');
    assert.equal(rcBody.financerHypothecation, 'HDFC Bank Ltd');

    // 2. Invalid docType rejected
    const badDoc = await fetch(`${baseUrl}/api/scan-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        docType: 'passport',
        fileBase64: validPdfBase64,
        mimeType: 'application/pdf',
      }),
    });
    assert.equal(badDoc.status, 400);

    // 3. Multi-angle exterior inspection
    const extRes = await fetch(`${baseUrl}/api/inspect-exterior`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        angles: [
          { angle: 'Front', imageBase64: VALID_JPEG_BASE64, mimeType: 'image/jpeg' },
          { angle: 'Back', imageBase64: VALID_JPEG_BASE64, mimeType: 'image/jpeg' },
        ],
        vehicleContext: '2021 Hyundai Creta',
      }),
    });
    assert.equal(extRes.status, 200);
    const extBody = await extRes.json();
    assert.equal(extBody.overallExteriorScore, 81);
    assert.equal(extBody.totalEstimatedRepairInr, 4000);
    assert.deepEqual(extBody.anglesAnalyzed, ['Front', 'Back']);

    // 4. Vehicle specs lookup
    const specsRes = await fetch(`${baseUrl}/api/vehicle-specs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ make: 'Mahindra', model: 'XUV 3XO', fuelType: 'Diesel' }),
    });
    assert.equal(specsRes.status, 200);
    const specsBody = await specsRes.json();
    assert.equal(specsBody.segment, 'Compact SUV');

    // 5. Explain full report in Hinglish
    const expRes = await fetch(`${baseUrl}/api/explain-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleSummary: '2021 Hyundai Creta, Seller asking 13.2L, Fair 12.1L',
        language: 'hinglish',
      }),
    });
    assert.equal(expRes.status, 200);
    const expBody = await expRes.json();
    assert.equal(expBody.verdictTone, 'yellow');
    assert.equal(expBody.recommendedOfferInr, 1180000);
    assert.match(capturedPrompt, /Creta/);
  });
});

test('Indian valuation owner deductions (-8% / -15%) and maintenance estimator work accurately', () => {
  const specs = lookupLocalIndianCarSpecs('Hyundai', 'Creta', 'Petrol');
  assert.ok(specs);
  assert.equal(specs.segment, 'Compact SUV');

  const baseInput = {
    registrationNumber: 'MH12AB1234',
    make: 'Hyundai',
    model: 'Creta',
    variant: 'SX',
    year: 2021,
    fuelType: 'Petrol' as const,
    transmission: 'Manual' as const,
    odometerKm: 40000,
    ownersCount: 1,
    city: 'Pune',
    sellerAskingInr: 1100000,
  };

  const owner1Metrics = calculateVehicleMetrics(createCustomVehicle(baseInput));
  const owner2Metrics = calculateVehicleMetrics(
    createCustomVehicle({ ...baseInput, ownersCount: 2 })
  );
  const owner3Metrics = calculateVehicleMetrics(
    createCustomVehicle({ ...baseInput, ownersCount: 3 })
  );

  assert.equal(owner1Metrics.ownerDeductionPct, 0);
  assert.equal(owner2Metrics.ownerDeductionPct, 8);
  assert.equal(owner3Metrics.ownerDeductionPct, 15);
  assert.ok(owner2Metrics.fairMidInr < owner1Metrics.fairMidInr);
  assert.ok(owner3Metrics.fairMidInr < owner2Metrics.fairMidInr);

  const maint = calculateIndianMaintenanceSchedule('Compact SUV', 'Petrol', 45000, 5000);
  assert.ok(maint.items.length >= 4);
  assert.ok(maint.totalAuthorizedInr > maint.totalLocalInr);
});

test('Assistant automatically falls back to gemini-3.5-flash-lite when gemini-4-hydrogen returns 503 high demand', async () => {
  const attemptedModels: string[] = [];
  const mockAi: AiClientLike = {
    interactions: {
      async create(params) {
        const model = String(params.model || '');
        attemptedModels.push(model);
        if (model === 'gemini-4-hydrogen') {
          throw new Error('503 gemini-4-hydrogen is currently experiencing high demand');
        }
        return { output_text: 'Fallback response: check bank NOC and Form 35.' };
      },
    },
  };

  const app = express();
  app.use(express.json());
  app.post('/api/assistant', createAssistantHandler(() => mockAi));

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Kya is gaadi par loan chalu hai?' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.match(body.reply, /Form 35/);
    assert.deepEqual(attemptedModels, ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
  });
});

test('Provenance, document inconsistency detection, and missing-info verdict guardrails work properly', () => {
  const manualCar = createCustomVehicle({
    registrationNumber: 'KA 05 AB 4321',
    make: 'Maruti Suzuki',
    model: 'Swift',
    variant: 'ZXi',
    year: 2021,
    fuelType: 'Petrol',
    transmission: 'Manual',
    odometerKm: 28000,
    ownersCount: 1,
    city: 'Bengaluru',
    sellerAskingInr: 680000,
  });

  const provenance = getVehicleProvenance(manualCar);
  assert.equal(provenance.identity, 'USER ENTERED');
  assert.equal(provenance.rc, 'NOT AVAILABLE');
  assert.equal(provenance.insurance, 'NOT AVAILABLE');
  assert.equal(provenance.challans, 'NOT AVAILABLE');
  assert.equal(provenance.specs, 'VERIFIED'); // Matched Indian Car Dataset

  const baseMetrics = calculateVehicleMetrics(manualCar);
  assert.ok(baseMetrics.criticalMissingInfo.length >= 3);
  assert.equal(baseMetrics.insufficientMarketData, false);

  // Add an odometer service log higher than declared odometer -> flag discrepancy
  manualCar.serviceHistory = [
    {
      id: 'srv-1',
      date: 'Jan 2026',
      odometerKm: 42500,
      center: 'Authorized Service',
      workSummary: 'Periodic Service',
      costInr: 6500,
      verified: false,
    },
  ];
  const issues = detectDocumentInconsistencies(manualCar);
  assert.ok(issues.some((msg) => /Odometer discrepancy/i.test(msg)));
  assert.ok(issues.some((msg) => /Loan \/ Finance Status Could Not Be Independently Verified/i.test(msg)));
});

test('Comparable listings blend valuation and Parts+Labour quotes update maintenance totals', () => {
  const car = createCustomVehicle({
    registrationNumber: 'UP 16 CD 9876',
    make: 'CustomBrand',
    model: 'SpecialEdition',
    variant: 'Top',
    year: 2022,
    fuelType: 'Petrol',
    transmission: 'Manual',
    odometerKm: 36000,
    ownersCount: 1,
    city: 'Noida',
    sellerAskingInr: 900000,
  });

  const before = calculateVehicleMetrics(car);
  assert.equal(before.insufficientMarketData, true);

  car.comparableListings = [
    { id: 'c1', title: '2022 Top 35k', priceInr: 720000, source: 'Spinny', date: 'Today' },
    { id: 'c2', title: '2022 Top 40k', priceInr: 760000, source: 'Cars24', date: 'Today' },
  ];
  car.manualDamageTags = [
    {
      id: 'm1',
      zone: 'Rear view',
      damageType: 'Scratch',
      severity: 'Minor',
      detail: 'Bumper scuff',
      estimatedCostInr: 5000,
      timestamp: 'Now',
    },
  ];
  car.repairQuotes = [
    {
      id: 'q1',
      item: 'Clutch overhaul',
      partsInr: 9000,
      labourInr: 3500,
      source: 'FNG Workshop',
      date: 'Today',
    },
  ];

  const after = calculateVehicleMetrics(car);
  assert.equal(after.insufficientMarketData, false);
  assert.equal(after.provenance.valuation, 'USER ENTERED');
  assert.equal(after.comparablesAvgInr, 740000);
  assert.equal(after.manualDamageRepairInr, 5000);
  assert.equal(after.userQuotesInr, 12500);

  const maint = calculateIndianMaintenanceSchedule(
    'Compact SUV',
    'Petrol',
    36000,
    after.totalRepairAndDamageInr,
    car.repairQuotes
  );
  assert.equal(maint.totalPartsInr + maint.totalLabourInr, maint.totalLocalInr);
  assert.ok(maint.items.some((i) => i.item.includes('Clutch overhaul') && i.confidence === 'User Quote'));
});

test('Zod document validation, backup schema, and offline OCR text parser work reliably', () => {
  const parsedRc = parseDocumentText(
    'REG NO: MH 12 TR 4829\nOwner Name: Aarav Mehta\nMaker/Model: Hyundai Creta\nYear: 2021\nFuel: Petrol\nChassis No: ABCDE84921\nEngine No: XYZAB19304\nHypothecated To: HDFC Bank Ltd',
    'rc',
    'pdf_text'
  );
  assert.equal(parsedRc.docType, 'rc');
  if (parsedRc.docType === 'rc') {
    assert.equal(parsedRc.data.registrationNumber, 'MH 12 TR 4829');
    assert.equal(parsedRc.data.chassisLast5, '84921');
    const validCheck = validateExtractedDocument(ScannedRcSchema, parsedRc.data);
    assert.equal(validCheck.valid, true);
  }

  const badRc = validateExtractedDocument(ScannedRcSchema, {
    registrationNumber: 'INVALID-123',
    ownerName: 'Test',
    ownerSerial: '1',
    makerModel: 'Car',
    registrationYear: '9999',
    fuelType: 'Petrol',
    chassisLast5: '',
    engineLast5: '',
    financerHypothecation: '',
  });
  assert.equal(badRc.valid, false);
  assert.ok(badRc.warnings.length >= 1);

  assert.equal(BackupStateSchema.safeParse({ vehicles: [] }).success, false);
  const validBackup = BackupStateSchema.safeParse({
    vehicles: [
      {
        id: 'v1',
        registrationNumber: 'MH 12 TR 4829',
        title: '2021 Hyundai Creta',
        make: 'Hyundai',
        model: 'Creta',
        year: 2021,
        odometerKm: 41200,
        sellerAskingInr: 1320000,
      },
    ],
  });
  assert.equal(validBackup.success, true);
});

test('Quota exhaustion (429) on Gemini routes returns safe error without leaking internal secrets', async () => {
  const attempted: string[] = [];
  const quotaAi: AiClientLike = {
    interactions: {
      async create(params) {
        attempted.push(String(params.model || ''));
        throw new Error('429 RESOURCE_EXHAUSTED Quota exceeded for key AIzaSySecretToken12345');
      },
    },
  };

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.post('/api/scan-document', createScanDocumentHandler(() => quotaAi));
  app.post('/api/explain-report', createExplainReportHandler(() => quotaAi));

  const validPdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n').toString('base64');

  await withServer(app, async (baseUrl) => {
    const scanRes = await fetch(`${baseUrl}/api/scan-document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        docType: 'rc',
        fileBase64: validPdfBase64,
        mimeType: 'application/pdf',
      }),
    });
    assert.equal(scanRes.status, 502);
    const scanBody = await scanRes.json();
    assert.equal(String(scanBody.error).includes('AIzaSy'), false);
    assert.match(String(scanBody.error), /quota/i);
    assert.deepEqual(attempted, ['gemini-4-hydrogen']);

    const expRes = await fetch(`${baseUrl}/api/explain-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleSummary: '2021 Creta', language: 'hinglish' }),
    });
    assert.equal(expRes.status, 502);
    const expBody = await expRes.json();
    assert.equal(String(expBody.error).includes('AIzaSy'), false);
    assert.match(String(expBody.error), /quota/i);
  });
});

test('Single-photo inspection finding costs flow into totalRepairAndDamageInr and expanded Indian car dataset resolves', () => {
  for (const [make, model, fuel] of [
    ['Tata', 'Tiago', 'Petrol'],
    ['Mahindra', 'Scorpio-N', 'Diesel'],
    ['Toyota', 'Fortuner', 'Diesel'],
    ['Maruti', 'Fronx', 'Petrol'],
    ['Honda', 'Elevate', 'Petrol'],
  ] as const) {
    const specs = lookupLocalIndianCarSpecs(make, model, fuel);
    assert.ok(specs, `Expected Indian dataset match for ${make} ${model} ${fuel}`);
  }

  const car = createCustomVehicle({
    registrationNumber: 'DL 08 AB 1234',
    make: 'Tata',
    model: 'Tiago',
    variant: 'XZ',
    year: 2022,
    fuelType: 'Petrol',
    transmission: 'Manual',
    odometerKm: 22000,
    ownersCount: 1,
    city: 'Delhi',
    sellerAskingInr: 560000,
  });

  // Override checklist so repair cost comes solely from single-photo inspection findings
  car.checklist = car.checklist.map((c) => ({ ...c, status: 'pass', estimatedRepairInr: 0 }));
  car.photoInspections = [
    {
      id: 'pi-test',
      timestamp: 'Just now',
      imageUrl: '',
      inspectionArea: 'Front view',
      detectedPart: 'Front Bumper',
      overallCondition: 'Needs Attention',
      conditionScore: 76,
      summary: 'Crack & scuff on front bumper.',
      findings: [
        {
          item: 'Front Bumper Crack',
          severity: 'Attention',
          detail: 'Requires bumper repair & paint',
          estimatedCostInr: 7500,
        },
      ],
      buyerAdvice: 'Deduct ₹7,500.',
      source: 'gemini_vision',
    },
  ];

  const metrics = calculateVehicleMetrics(car);
  assert.equal(metrics.photoInspectionRepairInr, 7500);
  assert.equal(metrics.totalRepairAndDamageInr, 7500);
});

test('/api/health reports configuration safely without exposing secrets', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const app = createApp();
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/health?verifyAi=true`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.ok, true);
      assert.equal(body.aiConfigured, false);
      assert.equal(body.aiLiveVerified, false);
      assert.equal(body.aiPrimaryModel, 'gemini-4-hydrogen');
      assert.equal(body.aiFallbackModel, 'gemini-3.5-flash-lite');
    });
  } finally {
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    }
  }
});

test('Express 4 SPA fallback serves index.html on deep routes while /api/* returns JSON 404', async () => {
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'carvo-dist-'));
  try {
    fs.writeFileSync(
      path.join(tmpDist, 'index.html'),
      '<!doctype html><html><head><link rel="icon" href="/favicon.svg" /></head><body><div id="root">CARVO</div></body></html>',
      'utf8'
    );
    fs.copyFileSync(path.resolve('public/favicon.svg'), path.join(tmpDist, 'favicon.svg'));

    const app = createApp({ serveStatic: true, distDir: tmpDist });
    await withServer(app, async (baseUrl) => {
      const rootRes = await fetch(`${baseUrl}/`);
      assert.equal(rootRes.status, 200);
      assert.match(await rootRes.text(), /<div id="root">CARVO<\/div>/);

      const spaRes = await fetch(`${baseUrl}/report/creta-mh12/summary`);
      assert.equal(spaRes.status, 200);
      assert.match(await spaRes.text(), /<div id="root">CARVO<\/div>/);

      const favRes = await fetch(`${baseUrl}/favicon.svg`);
      assert.equal(favRes.status, 200);
      assert.match(await favRes.text(), /#101828/);

      const api404Res = await fetch(`${baseUrl}/api/non-existent-route`);
      assert.equal(api404Res.status, 404);
      const api404Body = await api404Res.json();
      assert.equal(api404Body.error, 'API endpoint not found.');
    });
  } finally {
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});

test('Vehicle lookup rejects placeholder or non-HTTPS provider URLs honestly', async () => {
  const originalUrl = process.env.VEHICLE_DATA_PROVIDER_URL;
  const originalKey = process.env.VEHICLE_DATA_API_KEY;
  process.env.VEHICLE_DATA_PROVIDER_URL = 'http://insecure.example.com/vahan';
  process.env.VEHICLE_DATA_API_KEY = 'MY_VEHICLE_API_KEY';

  try {
    const res = await lookupVehicleByRegistration('MH 12 TR 4829');
    assert.equal(res.status, 'provider_unavailable');
    assert.equal(res.providerConfigured, false);
  } finally {
    if (originalUrl !== undefined) process.env.VEHICLE_DATA_PROVIDER_URL = originalUrl;
    else delete process.env.VEHICLE_DATA_PROVIDER_URL;
    if (originalKey !== undefined) process.env.VEHICLE_DATA_API_KEY = originalKey;
    else delete process.env.VEHICLE_DATA_API_KEY;
  }
});

test('All JSON AI handlers safely handle markdown-fenced JSON and reject malformed JSON with 502', async () => {
  let mode: 'fenced' | 'malformed' = 'fenced';
  const mockAi: AiClientLike = {
    interactions: {
      async create() {
        if (mode === 'malformed') return { output_text: 'not-json-at-all' };
        return {
          output_text:
            '```json\n{"engineCc":"1497 cc","mileageKmpl":"17.4 km/l","seating":5,"bodyType":"Compact SUV","segment":"Compact SUV","typicalExShowroomInr":1200000}\n```',
        };
      },
    },
  };

  const app = express();
  app.use(express.json());
  app.post('/api/vehicle-specs', createVehicleSpecsHandler(() => mockAi));
  app.post('/api/explain-report', createExplainReportHandler(() => mockAi));

  await withServer(app, async (baseUrl) => {
    mode = 'fenced';
    const okRes = await fetch(`${baseUrl}/api/vehicle-specs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ make: 'Hyundai', model: 'Creta', fuelType: 'Petrol' }),
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.engineCc, '1497 cc');

    mode = 'malformed';
    const badRes = await fetch(`${baseUrl}/api/explain-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleSummary: '2021 Hyundai Creta', language: 'english' }),
    });
    assert.equal(badRes.status, 502);
    const badBody = await badRes.json();
    assert.match(badBody.error, /unreadable response format/i);
  });
});





