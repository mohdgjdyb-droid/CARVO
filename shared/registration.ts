export interface RegistrationValidationResult {
  valid: boolean;
  normalized: string;
  compact: string;
  seriesType: 'STANDARD' | 'BH' | 'INVALID';
  stateCode?: string;
  stateName?: string;
  rtoCode?: string;
  error?: string;
}

const STATE_CODE_MAP: Record<string, string> = {
  AN: 'Andaman & Nicobar Islands',
  AP: 'Andhra Pradesh',
  AR: 'Arunachal Pradesh',
  AS: 'Assam',
  BR: 'Bihar',
  CG: 'Chhattisgarh',
  CH: 'Chandigarh',
  DD: 'Dadra & Nagar Haveli and Daman & Diu',
  DL: 'Delhi',
  DN: 'Dadra & Nagar Haveli and Daman & Diu',
  GA: 'Goa',
  GJ: 'Gujarat',
  HP: 'Himachal Pradesh',
  HR: 'Haryana',
  JH: 'Jharkhand',
  JK: 'Jammu & Kashmir',
  KA: 'Karnataka',
  KL: 'Kerala',
  LA: 'Ladakh',
  LD: 'Lakshadweep',
  MH: 'Maharashtra',
  ML: 'Meghalaya',
  MN: 'Manipur',
  MP: 'Madhya Pradesh',
  MZ: 'Mizoram',
  NL: 'Nagaland',
  OD: 'Odisha',
  OR: 'Odisha',
  PB: 'Punjab',
  PY: 'Puducherry',
  RJ: 'Rajasthan',
  SK: 'Sikkim',
  TN: 'Tamil Nadu',
  TR: 'Tripura',
  TS: 'Telangana',
  TG: 'Telangana',
  UK: 'Uttarakhand',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
};

/**
 * Validates and normalizes Indian vehicle registration numbers:
 * - Standard state plates: e.g. MH 12 TR 4829, KA03MN7741, DL 8C AA 1234, TN 09 B 44
 * - BH-series plates: e.g. 22 BH 4821 AB
 */
export function validateAndNormalizeRegistration(
  rawInput: string
): RegistrationValidationResult {
  if (typeof rawInput !== 'string') {
    return {
      valid: false,
      normalized: '',
      compact: '',
      seriesType: 'INVALID',
      error: 'Registration number must be a text value.',
    };
  }

  // Strip separators/whitespace and force uppercase
  const cleaned = rawInput.replace(/[\s\-_./]+/g, '').toUpperCase();

  if (!cleaned) {
    return {
      valid: false,
      normalized: '',
      compact: '',
      seriesType: 'INVALID',
      error: 'Please enter a vehicle registration number.',
    };
  }

  if (!/^[A-Z0-9]+$/.test(cleaned)) {
    return {
      valid: false,
      normalized: '',
      compact: cleaned,
      seriesType: 'INVALID',
      error: 'Registration number may only contain letters and numbers.',
    };
  }

  // Check BH-series format: YY BH NNNN XX (e.g., 22BH4821AB)
  const bhMatch = cleaned.match(/^(\d{2})BH(\d{4})([A-Z]{1,2})$/);
  if (bhMatch) {
    const [, yearPrefix, digits, suffix] = bhMatch;
    const normalized = `${yearPrefix} BH ${digits} ${suffix}`;
    return {
      valid: true,
      normalized,
      compact: cleaned,
      seriesType: 'BH',
      stateName: 'Bharat Series (All-India)',
      rtoCode: `${yearPrefix}-BH`,
    };
  }

  // Check Standard Indian format: SS RR S[SS] NNNN (or legacy SS RR NNNN with >= 7 chars)
  // Supports 1-2 digit RTO code (e.g. DL 8C AA 1234 or DL 08 CA 9102),
  // 1-3 letter series (or empty series only when followed by 4 digits), and 1-4 trailing digits.
  const stdMatch =
    cleaned.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/) ||
    cleaned.match(/^([A-Z]{2})(\d{2})()(\d{4})$/);
  if (!stdMatch) {
    return {
      valid: false,
      normalized: '',
      compact: cleaned,
      seriesType: 'INVALID',
      error:
        'Invalid Indian registration format. Use a format like MH 12 TR 4829, DL 8C AA 1234, or 22 BH 4821 AB.',
    };
  }

  const [, stateCode, rtoNum, series, numberPart] = stdMatch;
  const stateName = STATE_CODE_MAP[stateCode];

  if (!stateName) {
    return {
      valid: false,
      normalized: '',
      compact: cleaned,
      seriesType: 'INVALID',
      error: `Unrecognized Indian state/UT RTO code "${stateCode}".`,
    };
  }

  const paddedRto = rtoNum.length === 1 ? `0${rtoNum}` : rtoNum;
  const parts = [stateCode, paddedRto, series, numberPart].filter(Boolean);
  const normalized = parts.join(' ');

  return {
    valid: true,
    normalized,
    compact: `${stateCode}${paddedRto}${series}${numberPart}`,
    seriesType: 'STANDARD',
    stateCode,
    stateName,
    rtoCode: `${stateCode}-${paddedRto}`,
  };
}
