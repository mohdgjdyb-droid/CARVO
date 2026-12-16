import { z } from 'zod';
import { validateAndNormalizeRegistration } from '../../shared/registration';

export const ScannedRcSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .max(24)
    .refine(
      (val) => !val || validateAndNormalizeRegistration(val).valid,
      'Registration number does not match standard Indian RTO format (editable before saving).'
    ),
  ownerName: z.string().trim().max(120),
  ownerSerial: z.string().trim().max(16),
  makerModel: z.string().trim().max(120),
  registrationYear: z
    .string()
    .trim()
    .max(12)
    .refine(
      (val) => !val || /^(19\d\d|20[0-2]\d)$/.test(val.slice(0, 4)),
      'Year should be a valid 4-digit registration year.'
    ),
  fuelType: z.string().trim().max(40),
  chassisLast5: z.string().trim().max(10),
  engineLast5: z.string().trim().max(10),
  financerHypothecation: z.string().trim().max(140),
  extractionSource: z
    .enum(['gemini_vision', 'tesseract_ocr', 'pdf_text', 'manual'])
    .optional(),
});

export const ScannedInsuranceSchema = z.object({
  insurerName: z.string().trim().max(120),
  policyNumber: z.string().trim().max(80),
  policyType: z.string().trim().max(60),
  expiryDate: z.string().trim().max(40),
  extractionSource: z
    .enum(['gemini_vision', 'tesseract_ocr', 'pdf_text', 'manual'])
    .optional(),
});

export const ScannedChallanSchema = z.object({
  challanNumber: z.string().trim().max(60),
  date: z.string().trim().max(40),
  offense: z.string().trim().max(200),
  fineAmountInr: z.number().finite().min(0).max(500000),
  status: z.enum(['Pending', 'Paid', 'Unknown']),
  extractionSource: z
    .enum(['gemini_vision', 'tesseract_ocr', 'pdf_text', 'manual'])
    .optional(),
});

export const BackupStateSchema = z.object({
  vehicles: z
    .array(
      z.object({
        id: z.string().min(1),
        registrationNumber: z.string().min(1),
        title: z.string().min(1),
        make: z.string().min(1),
        model: z.string().min(1),
        year: z.number().int().min(1990).max(2030),
        odometerKm: z.number().min(0),
        sellerAskingInr: z.number().min(0),
      }).passthrough()
    )
    .min(1),
  activeVehicleId: z.string().optional(),
  isDark: z.boolean().optional(),
});

export function validateExtractedDocument<T>(
  schema: z.ZodType<T>,
  raw: unknown
): { valid: boolean; warnings: string[]; data: T } {
  const result = schema.safeParse(raw);
  if (result.success) {
    return { valid: true, warnings: [], data: result.data };
  }
  const warnings = result.error.issues.map((issue) => issue.message);
  return { valid: false, warnings, data: raw as T };
}
