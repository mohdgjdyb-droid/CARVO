export type TabId = 'home' | 'intel' | 'inspect' | 'price' | 'report';

export type InspectionStatus = 'pass' | 'attention' | 'issue';

export type DataOrigin = 'demo' | 'user_entered' | 'verified';

export type FieldProvenanceStatus =
  | 'VERIFIED'
  | 'USER ENTERED'
  | 'DOCUMENT EXTRACTED'
  | 'AI ESTIMATED'
  | 'NOT AVAILABLE'
  | 'VERIFICATION REQUIRED';

export type CarSegment =
  | 'Hatchback'
  | 'Compact SUV'
  | 'Mid-size Sedan'
  | 'Mid-size SUV'
  | 'MPV / Full-size';

export interface VehicleSpecs {
  engineCc: string;
  mileageKmpl: string;
  seating: number;
  bodyType: string;
  segment: CarSegment;
  source: 'dataset' | 'gemini_ai' | 'estimated';
}

export interface ScannedRcFields {
  registrationNumber: string;
  ownerName: string;
  ownerSerial: string;
  makerModel: string;
  registrationYear: string;
  fuelType: string;
  chassisLast5: string;
  engineLast5: string;
  financerHypothecation: string;
  extractionSource?: 'gemini_vision' | 'tesseract_ocr' | 'pdf_text' | 'manual';
}

export interface ScannedInsuranceFields {
  insurerName: string;
  policyNumber: string;
  policyType: string;
  expiryDate: string;
  extractionSource?: 'gemini_vision' | 'tesseract_ocr' | 'pdf_text' | 'manual';
}

export interface ScannedChallanFields {
  challanNumber: string;
  date: string;
  offense: string;
  fineAmountInr: number;
  status: 'Pending' | 'Paid' | 'Unknown';
  extractionSource?: 'gemini_vision' | 'tesseract_ocr' | 'pdf_text' | 'manual';
}

export interface ChallanRecord {
  id: string;
  date: string;
  violation: string;
  location: string;
  amountInr: number;
  status: 'Pending' | 'Paid';
  source?: string;
  retrievedAt?: string;
}

export interface ServiceRecord {
  id: string;
  date: string;
  odometerKm: number;
  center: string;
  workSummary: string;
  costInr: number;
  verified: boolean;
}

export interface ChecklistItem {
  id: string;
  category: 'Exterior' | 'Engine' | 'Tires & Brakes' | 'Interior' | 'Road Test';
  label: string;
  status: InspectionStatus;
  note: string;
  estimatedRepairInr: number;
}

export interface PhotoFinding {
  item: string;
  location?: string;
  affectedPart?: string;
  damageType?: string;
  damageSeverity?: 'None' | 'Minor' | 'Moderate' | 'Severe';
  severity: 'Pass' | 'Attention' | 'Critical';
  detail: string;
  visualEvidence?: string;
  confidence?: 'High' | 'Medium' | 'Low';
  suggestedInspection?: string;
  estimatedCostInr: number;
  estimatedCostMinInr?: number;
  estimatedCostMaxInr?: number;
}

export interface PhotoInspectionResult {
  id: string;
  timestamp: string;
  imageUrl: string;
  inspectionArea: string;
  detectedPart: string;
  overallCondition: 'Pass' | 'Needs Attention' | 'Critical';
  conditionScore: number;
  summary: string;
  findings: PhotoFinding[];
  mechanicalLimitationNote?: string;
  buyerAdvice: string;
  source?: 'gemini_vision' | 'manual';
}

export interface ManualDamageTag {
  id: string;
  zone: string;
  damageType: string;
  severity: 'Minor' | 'Moderate' | 'Severe';
  detail: string;
  estimatedCostInr: number;
  timestamp: string;
}

export interface ExteriorDamageFinding {
  angle: string;
  affectedPart: string;
  damageType: string;
  severity: 'Minor' | 'Moderate' | 'Severe' | 'None';
  detail: string;
  visualEvidence?: string;
  confidence?: 'High' | 'Medium' | 'Low';
  suggestedInspection?: string;
  estimatedCostInr: number;
  estimatedCostMinInr: number;
  estimatedCostMaxInr: number;
}

export interface ExteriorInspectionResult {
  timestamp: string;
  overallExteriorScore: number;
  totalEstimatedRepairInr: number;
  anglesAnalyzed: string[];
  summary: string;
  findings: ExteriorDamageFinding[];
  mechanicalLimitationNote: string;
  buyerAdvice: string;
}

export interface ComparableListing {
  id: string;
  title: string;
  priceInr: number;
  source: string;
  date: string;
  odometerKm?: number;
  note?: string;
}

export interface RepairQuotation {
  id: string;
  item: string;
  partsInr: number;
  labourInr: number;
  source: string;
  date: string;
}

export interface VehicleDocuments {
  dataStatus: 'demo' | 'verified' | 'unavailable';
  challansStatus: 'demo' | 'verified' | 'unavailable';
  serviceHistoryStatus: 'demo' | 'verified' | 'unavailable';
  rcStatus: 'Active' | 'Expired' | 'Suspended' | 'Unavailable';
  rtoLocation: string;
  registrationDate: string;
  fitnessValidUpto: string;
  hypothecation: string;
  chassisLast5?: string;
  engineLast5?: string;
  ownerName?: string;
  insuranceType: 'Comprehensive' | 'Third-Party' | 'Standalone OD' | 'Expired' | 'Unavailable';
  insuranceInsurer: string;
  insurancePolicyNumber?: string;
  insuranceValidUpto: string;
  ncbPercent: number | null;
  pucValidUpto: string;
  blacklistStatus:
    | 'Clean — No Theft / NCRB Flags'
    | 'Hold Flag'
    | 'Unavailable (No RTO Provider)';
  rcProvenance?: FieldProvenanceStatus;
  ownershipProvenance?: FieldProvenanceStatus;
  hypothecationProvenance?: FieldProvenanceStatus;
  insuranceProvenance?: FieldProvenanceStatus;
  challanProvenance?: FieldProvenanceStatus;
  rcExtractedAt?: string;
  insuranceExtractedAt?: string;
  challanRetrievedAt?: string;
  loanVerifiedIndependently?: boolean;
}

export interface VehicleProfile {
  id: string;
  dataSource: DataOrigin;
  registrationNumber: string;
  title: string;
  make: string;
  model: string;
  variant: string;
  year: number;
  fuelType: 'Petrol' | 'Diesel' | 'CNG' | 'Electric' | 'Hybrid';
  transmission: 'Manual' | 'Automatic' | 'CVT' | 'DCT';
  color: string;
  ownersCount: number;
  odometerKm: number;
  city: string;
  imageUrl: string;
  baseExShowroomInr: number;
  sellerAskingInr: number;
  statusLabel: 'Verified' | 'Needs Attention' | 'High Risk';
  lastInspectedAt: string;
  specs?: VehicleSpecs;
  documents: VehicleDocuments;
  challans: ChallanRecord[];
  serviceHistory: ServiceRecord[];
  checklist: ChecklistItem[];
  photoInspections: PhotoInspectionResult[];
  exteriorInspection?: ExteriorInspectionResult;
  manualDamageTags?: ManualDamageTag[];
  comparableListings?: ComparableListing[];
  repairQuotes?: RepairQuotation[];
}

export interface LookupUnavailableState {
  status: 'provider_unavailable' | 'not_found';
  normalizedRegistration: string;
  stateName?: string;
  rtoCode?: string;
  message: string;
}

export interface ReportExplanation {
  language: 'hinglish' | 'english';
  verdictBadge:
    | 'Safe to Buy'
    | 'Buy with Caution / Negotiate'
    | 'High Risk / Avoid'
    | 'Verification Required';
  verdictTone: 'green' | 'yellow' | 'red';
  headlineSummary: string;
  hiddenRisks: string[];
  recommendedOfferInr: number;
  negotiationScript: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  unread: boolean;
  targetTab: TabId;
  vehicleId?: string;
}
