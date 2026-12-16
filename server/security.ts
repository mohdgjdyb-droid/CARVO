import type { NextFunction, Request, Response } from 'express';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOCUMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const MAX_DECODED_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded binary max
const MAX_DECODED_DOC_BYTES = 10 * 1024 * 1024; // 10 MB decoded binary max

/**
 * Strips control characters, normalizes whitespace, and enforces max length.
 */
export function sanitizeText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Verifies image MIME type, base64 encoding, decoded byte size, and magic bytes.
 */
export function validateImagePayload(
  imageBase64: unknown,
  mimeType: unknown
):
  | { ok: true; cleanBase64: string; mimeType: string; byteLength: number }
  | { ok: false; error: string } {
  return validateBinaryPayload(
    imageBase64,
    mimeType,
    ALLOWED_IMAGE_MIMES,
    MAX_DECODED_IMAGE_BYTES,
    'Unsupported image format. Please upload a JPEG, PNG, or WebP photograph.'
  );
}

/**
 * Verifies document/image MIME type (JPEG/PNG/WebP/PDF), base64, size, and magic bytes.
 */
export function validateDocumentPayload(
  fileBase64: unknown,
  mimeType: unknown
):
  | { ok: true; cleanBase64: string; mimeType: string; byteLength: number }
  | { ok: false; error: string } {
  return validateBinaryPayload(
    fileBase64,
    mimeType,
    ALLOWED_DOCUMENT_MIMES,
    MAX_DECODED_DOC_BYTES,
    'Unsupported document format. Please upload a JPEG, PNG, WebP image or a PDF file.'
  );
}

function validateBinaryPayload(
  fileBase64: unknown,
  mimeType: unknown,
  allowedMimes: Set<string>,
  maxBytes: number,
  unsupportedMimeError: string
):
  | { ok: true; cleanBase64: string; mimeType: string; byteLength: number }
  | { ok: false; error: string } {
  if (typeof fileBase64 !== 'string' || typeof mimeType !== 'string') {
    return { ok: false, error: 'File data and MIME type are required.' };
  }

  const normalizedMime = mimeType.trim().toLowerCase();
  if (!allowedMimes.has(normalizedMime)) {
    return { ok: false, error: unsupportedMimeError };
  }

  let rawBase64 = fileBase64.trim();
  if (rawBase64.startsWith('data:')) {
    const commaIdx = rawBase64.indexOf(',');
    if (commaIdx === -1) {
      return { ok: false, error: 'Malformed file data URI.' };
    }
    rawBase64 = rawBase64.slice(commaIdx + 1).trim();
  }

  if (!rawBase64 || rawBase64.length < 32) {
    return { ok: false, error: 'Image payload is empty or too small to analyze.' };
  }

  // Strict base64 character validation
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(rawBase64)) {
    return { ok: false, error: 'Invalid base64 file encoding.' };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(rawBase64, 'base64');
  } catch {
    return { ok: false, error: 'Unable to decode uploaded file.' };
  }

  if (buffer.length < 32) {
    return { ok: false, error: 'Uploaded file is corrupted or incomplete.' };
  }

  if (buffer.length > maxBytes) {
    return {
      ok: false,
      error: `File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
    };
  }

  // Check magic bytes matching declared MIME type
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  const isPdf = buffer.subarray(0, 5).toString('ascii') === '%PDF-';

  if (
    (normalizedMime === 'image/jpeg' && !isJpeg) ||
    (normalizedMime === 'image/png' && !isPng) ||
    (normalizedMime === 'image/webp' && !isWebp) ||
    (normalizedMime === 'application/pdf' && !isPdf)
  ) {
    return {
      ok: false,
      error: 'The uploaded file content does not match its declared image/PDF format.',
    };
  }

  return {
    ok: true,
    cleanBase64: rawBase64,
    mimeType: normalizedMime,
    byteLength: buffer.length,
  };
}

/**
 * Simple sliding-window in-memory rate limiter per client IP.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  name: string;
}) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
      req.ip ||
      'unknown';

    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (hits.get(clientIp) || []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((recent[0] + options.windowMs - now) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many ${options.name} requests. Please wait ${retryAfterSec}s and try again.`,
      });
      return;
    }

    recent.push(now);
    hits.set(clientIp, recent);

    if (hits.size > 2000) {
      for (const [ip, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          hits.delete(ip);
        }
      }
    }

    next();
  };
}

export function getSafeErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message || '';
  if (/API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|API key not valid|\b401\b|\b403\b/i.test(msg)) {
    return 'AI service authentication failed. Verify GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(msg)) {
    return 'AI quota limit reached. Please retry shortly or check your API plan.';
  }
  if (/high demand|overloaded|UNAVAILABLE|\b503\b/i.test(msg)) {
    return 'AI service is temporarily experiencing high demand. Please retry in a few seconds.';
  }
  if (/timeout|ETIMEDOUT|ABORT/i.test(msg)) {
    return 'Upstream service timed out. Please try again.';
  }
  return fallback;
}
