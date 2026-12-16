import { validateAndNormalizeRegistration } from '../shared/registration.ts';

export interface VerifiedVehicleProviderPayload {
  registrationNumber: string;
  make?: string;
  model?: string;
  variant?: string;
  year?: number;
  fuelType?: string;
  transmission?: string;
  color?: string;
  rtoLocation?: string;
  registrationDate?: string;
  fitnessValidUpto?: string;
  hypothecationStatus?: string;
  insuranceType?: string;
  insuranceValidUpto?: string;
  pucValidUpto?: string;
  blacklistStatus?: string;
}

export interface VehicleLookupResponse {
  status: 'verified' | 'provider_unavailable' | 'not_found' | 'invalid_format';
  normalizedRegistration: string;
  compactRegistration: string;
  seriesType: 'STANDARD' | 'BH' | 'INVALID';
  decodedRegion: {
    stateCode?: string;
    stateName?: string;
    rtoCode?: string;
  };
  providerConfigured: boolean;
  providerName?: string;
  message: string;
  verifiedVehicle?: VerifiedVehicleProviderPayload;
}

export interface VehicleDataProvider {
  readonly name: string;
  isConfigured(): boolean;
  lookup(normalizedReg: string, compactReg: string): Promise<VerifiedVehicleProviderPayload | null>;
}

/**
 * Authorized external provider adapter.
 * Connects ONLY when VEHICLE_DATA_PROVIDER_URL and VEHICLE_DATA_API_KEY are configured.
 * Explicitly strips any private personal owner fields (name, phone, address) to avoid
 * exposing personal owner information without lawful authorization.
 */
export class AuthorizedEnvVehicleProvider implements VehicleDataProvider {
  readonly name = 'Authorized Vehicle Data Gateway';

  private getConfig() {
    const url = process.env.VEHICLE_DATA_PROVIDER_URL?.trim();
    const apiKey = process.env.VEHICLE_DATA_API_KEY?.trim();
    const clientId = process.env.VEHICLE_DATA_CLIENT_ID?.trim();
    return { url, apiKey, clientId };
  }

  isConfigured(): boolean {
    const { url, apiKey } = this.getConfig();
    if (!url || !apiKey) return false;
    if (/^MY_/i.test(apiKey) || /^MY_/i.test(url)) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }

  async lookup(
    normalizedReg: string,
    compactReg: string
  ): Promise<VerifiedVehicleProviderPayload | null> {
    const { url, apiKey, clientId } = this.getConfig();
    if (!this.isConfigured() || !url || !apiKey) {
      return null;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };
      if (clientId) {
        headers['X-Client-Id'] = clientId;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ registrationNumber: compactReg }),
        signal: controller.signal,
      });

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        throw new Error(`Vehicle provider returned HTTP ${response.status}`);
      }

      const raw = (await response.json()) as Record<string, unknown>;

      // Map only non-PII vehicle & compliance attributes; never forward owner name/phone/address.
      return {
        registrationNumber: normalizedReg,
        make: typeof raw.make === 'string' ? raw.make : undefined,
        model: typeof raw.model === 'string' ? raw.model : undefined,
        variant: typeof raw.variant === 'string' ? raw.variant : undefined,
        year: typeof raw.year === 'number' ? raw.year : undefined,
        fuelType: typeof raw.fuelType === 'string' ? raw.fuelType : undefined,
        transmission: typeof raw.transmission === 'string' ? raw.transmission : undefined,
        color: typeof raw.color === 'string' ? raw.color : undefined,
        rtoLocation: typeof raw.rtoLocation === 'string' ? raw.rtoLocation : undefined,
        registrationDate:
          typeof raw.registrationDate === 'string' ? raw.registrationDate : undefined,
        fitnessValidUpto:
          typeof raw.fitnessValidUpto === 'string' ? raw.fitnessValidUpto : undefined,
        hypothecationStatus:
          typeof raw.hypothecationStatus === 'string'
            ? raw.hypothecationStatus
            : undefined,
        insuranceType:
          typeof raw.insuranceType === 'string' ? raw.insuranceType : undefined,
        insuranceValidUpto:
          typeof raw.insuranceValidUpto === 'string'
            ? raw.insuranceValidUpto
            : undefined,
        pucValidUpto: typeof raw.pucValidUpto === 'string' ? raw.pucValidUpto : undefined,
        blacklistStatus:
          typeof raw.blacklistStatus === 'string' ? raw.blacklistStatus : undefined,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export async function lookupVehicleByRegistration(
  rawRegistration: string,
  provider: VehicleDataProvider = new AuthorizedEnvVehicleProvider()
): Promise<VehicleLookupResponse> {
  const validation = validateAndNormalizeRegistration(rawRegistration);

  if (!validation.valid) {
    return {
      status: 'invalid_format',
      normalizedRegistration: '',
      compactRegistration: validation.compact,
      seriesType: 'INVALID',
      decodedRegion: {},
      providerConfigured: provider.isConfigured(),
      message: validation.error || 'Invalid registration number.',
    };
  }

  const decodedRegion = {
    stateCode: validation.stateCode,
    stateName: validation.stateName,
    rtoCode: validation.rtoCode,
  };

  if (!provider.isConfigured()) {
    return {
      status: 'provider_unavailable',
      normalizedRegistration: validation.normalized,
      compactRegistration: validation.compact,
      seriesType: validation.seriesType,
      decodedRegion,
      providerConfigured: false,
      message:
        'No authorized RTO / Vahan vehicle-data provider is configured. Registration format and RTO region are valid, but live RC, insurance, and e-challan records are unavailable.',
    };
  }

  const verifiedVehicle = await provider.lookup(
    validation.normalized,
    validation.compact
  );

  if (!verifiedVehicle) {
    return {
      status: 'not_found',
      normalizedRegistration: validation.normalized,
      compactRegistration: validation.compact,
      seriesType: validation.seriesType,
      decodedRegion,
      providerConfigured: true,
      providerName: provider.name,
      message: `No verified record was returned for ${validation.normalized}. You can enter vehicle specifications manually to inspect and value this car.`,
    };
  }

  return {
    status: 'verified',
    normalizedRegistration: validation.normalized,
    compactRegistration: validation.compact,
    seriesType: validation.seriesType,
    decodedRegion,
    providerConfigured: true,
    providerName: provider.name,
    message: `Verified registration records loaded for ${validation.normalized}.`,
    verifiedVehicle,
  };
}
