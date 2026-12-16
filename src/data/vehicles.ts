import { validateAndNormalizeRegistration } from '../../shared/registration';
import type {
  AppNotification,
  ChecklistItem,
  FieldProvenanceStatus,
  VehicleProfile,
} from '../types/carvo';
import { lookupLocalIndianCarSpecs } from './indianCars';

export const USER_PROFILE = {
  name: 'Aarav Mehta',
  city: 'Pune, Maharashtra',
  role: 'Car Buyer',
  avatarUrl:
    'https://lh3.googleusercontent.com/aida/ALJJyrDHaxFWPz62vd2gkl2P9nmAzZOvjVeNIQbWGgwZZfmwu_4d2p156l05GRHObhlCcq3YWH73E1N8ev6NTmzZ0Kiky3F8N8c7u3U_Ahbd0vq0kTdgHsiHT4D7nqMW4SWxb9qs6cMv9rRY_cfpuVdnnf-L_ZcqiQ8pz0BBInuLFiLTohHafOxXvs4L3I2F0iixzhH00Km7D7s8dbRqMuGTgGXSHplYxu13x735j02bKJQK4JwuBYGnrA',
};

export const SAMPLE_INSPECTION_IMAGES = [
  {
    id: 'bumper',
    label: 'Front Bumper Corner',
    area: 'Front Bumper & Fender',
    imageUrl: '/src/assets/images/inspect_front_bumper_1797351415469.jpg',
    hint: 'Check cosmetic scuffs, clips & panel gap',
  },
  {
    id: 'engine',
    label: 'Engine Bay Overview',
    area: 'Engine Bay & Fluid Reservoirs',
    imageUrl: '/src/assets/images/inspect_engine_bay_1797351416042.jpg',
    hint: 'Check hoses, coolant level & oil seepage',
  },
  {
    id: 'tire',
    label: 'Tire Tread & Brake Disc',
    area: 'Wheel, Tire Tread & Rotor',
    imageUrl: '/src/assets/images/inspect_tire_tread_1797351416892.jpg',
    hint: 'Check tread depth, sidewall cracks & disc lip',
  },
];

const CRETA_IMAGE =
  'https://lh3.googleusercontent.com/aida/ALJJyrBWcA7c5aMs997sTR1a0Qd4QUc_zUKEwnqAhL1J87J_A5ljWtF_-60FTnaEi2eXyAj6qx7KSSjfTY_0UdmXjH8WqqEijsRIt68gMski6sdGKpA3e4Ur9McUKA9--QNRr6xnD44z2Ndg1u9_Me8ct6-VA3VcBCrR92IYpa3hEiq288uPccPKc5Ssw71MncjoVQbVL9xVSlE6nxwpZNhL-o13Nl9Hu8HxBViqW8vbA4rng9DgbbE9AIVfjEs';

const CITY_IMAGE =
  'https://lh3.googleusercontent.com/aida/ALJJyrA0w9M5WW7D3rNyX8ocUZ8VjAhgo1vA1Ir4yZ8CC0Tg0kbpGfyp2I2Vaf5uE9XHfPFzT5W-iFpWiv5U8IuqIftZjA6uyvrAzPF4FDQrw2-r0PwfKtqNAy6TTwt0U9q1ORNzMIIbFs9KeKP7kqOzErO1nO-v6-DwXgEPp0AsPO_adMSGKhyY4xbDpOmwMyxrce-CwUWJurqoa75Db_DaxSN2Y4B4Y0JPAgtvMuHrlncvb-gm7Scbtnv4';

export const INITIAL_VEHICLES: VehicleProfile[] = [
  {
    id: 'creta-mh12',
    dataSource: 'demo',
    registrationNumber: 'MH 12 TR 4829',
    title: '2021 Hyundai Creta',
    make: 'Hyundai',
    model: 'Creta',
    variant: 'SX(O) 1.4 Turbo',
    year: 2021,
    fuelType: 'Petrol',
    transmission: 'DCT',
    color: 'Polar White',
    ownersCount: 1,
    odometerKm: 41200,
    city: 'Pune',
    imageUrl: CRETA_IMAGE,
    baseExShowroomInr: 1765000,
    sellerAskingInr: 1320000,
    statusLabel: 'Needs Attention',
    lastInspectedAt: 'Today, 10:40 AM',
    specs: {
      engineCc: '1353 cc Turbo GDi',
      mileageKmpl: '16.8 km/l',
      seating: 5,
      bodyType: 'Compact SUV',
      segment: 'Compact SUV',
      source: 'dataset',
    },
    documents: {
      dataStatus: 'demo',
      challansStatus: 'demo',
      serviceHistoryStatus: 'demo',
      rcStatus: 'Active',
      rtoLocation: 'Pune RTO (MH-12)',
      registrationDate: '18 Mar 2021',
      fitnessValidUpto: '17 Mar 2036',
      hypothecation: 'Cleared (NOC Verified)',
      chassisLast5: '84921',
      engineLast5: '19304',
      insuranceType: 'Comprehensive',
      insuranceInsurer: 'HDFC ERGO General Insurance',
      insurancePolicyNumber: '2311/60482910/00',
      insuranceValidUpto: '14 Mar 2027',
      ncbPercent: 25,
      pucValidUpto: '29 May 2027',
      blacklistStatus: 'Clean — No Theft / NCRB Flags',
    },
    challans: [
      {
        id: 'ch-1',
        date: '14 Oct 2026',
        violation: 'Overspeeding Camera Capture (68 km/h in 50 zone)',
        location: 'Mumbai-Pune Expressway, Wakad',
        amountInr: 1000,
        status: 'Pending',
      },
      {
        id: 'ch-2',
        date: '02 Aug 2026',
        violation: 'No-Parking Zone',
        location: 'FC Road, Pune',
        amountInr: 500,
        status: 'Pending',
      },
      {
        id: 'ch-3',
        date: '19 Jan 2025',
        violation: 'Signal Jump Stop-Line',
        location: 'Baner Junction, Pune',
        amountInr: 500,
        status: 'Paid',
      },
    ],
    serviceHistory: [
      {
        id: 'srv-1',
        date: '22 Sep 2026',
        odometerKm: 39450,
        center: 'Kothari Hyundai Authorized, Pune',
        workSummary: '40k Periodic Service, Synthetic Oil, Cabin & Air Filter',
        costInr: 8900,
        verified: true,
      },
      {
        id: 'srv-2',
        date: '11 Nov 2025',
        odometerKm: 28100,
        center: 'Kothari Hyundai Authorized, Pune',
        workSummary: '30k Service, Brake Pad Inspection, Wheel Alignment',
        costInr: 7450,
        verified: true,
      },
      {
        id: 'srv-3',
        date: '05 Dec 2024',
        odometerKm: 17900,
        center: 'Garve Hyundai, Wakad',
        workSummary: '20k Service, Coolant Top-up, Battery Health Check',
        costInr: 6200,
        verified: true,
      },
    ],
    checklist: [
      {
        id: 'chk-1',
        category: 'Exterior',
        label: 'Front Bumper & Left Arch Paint',
        status: 'attention',
        note: 'Minor parking scuff & hairline dent on left corner; repainted clear coat.',
        estimatedRepairInr: 4500,
      },
      {
        id: 'chk-2',
        category: 'Exterior',
        label: 'Chassis Aprons & Pillars',
        status: 'pass',
        note: 'Original factory spot welds intact; zero structural repair.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-3',
        category: 'Engine',
        label: 'Turbocharger & Oil Seepage',
        status: 'pass',
        note: 'Dry valve cover and turbo intercooler piping; clean cold start.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-4',
        category: 'Engine',
        label: '7-Speed DCT Clutch Engagement',
        status: 'attention',
        note: 'Slight low-speed crawl shudder in traffic; fluid calibration advised.',
        estimatedRepairInr: 8500,
      },
      {
        id: 'chk-5',
        category: 'Tires & Brakes',
        label: 'Front Tire Tread Depth (3.2 mm)',
        status: 'attention',
        note: 'Front pair has ~8,000 km remaining before replacement due.',
        estimatedRepairInr: 14000,
      },
      {
        id: 'chk-6',
        category: 'Tires & Brakes',
        label: 'Brake Rotors & ABS Module',
        status: 'pass',
        note: 'Smooth pedal bite, no pulsation under hard braking.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-7',
        category: 'Interior',
        label: 'Panoramic Sunroof & Electronics',
        status: 'pass',
        note: 'Sunroof track silent, ventilated seats & Bose audio working cleanly.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-8',
        category: 'Road Test',
        label: 'Front Suspension & Steering Rack',
        status: 'pass',
        note: 'Tracks straight at 80 km/h; mild link-rod play over sharp bumps.',
        estimatedRepairInr: 0,
      },
    ],
    photoInspections: [
      {
        id: 'pi-creta-1',
        timestamp: 'Today, 10:32 AM',
        imageUrl: SAMPLE_INSPECTION_IMAGES[0].imageUrl,
        inspectionArea: 'Front Bumper & Fender',
        detectedPart: 'Front Left Bumper Corner & Wheel Arch Cladding',
        overallCondition: 'Needs Attention',
        conditionScore: 76,
        summary:
          'Visible shallow dent and localized clear-coat scrape near the fog lamp housing. Wheel arch molding and headlight alignment remain structurally sound.',
        findings: [
          {
            item: 'Bumper Corner Scuff & Dent',
            affectedPart: 'Front Left Bumper',
            damageType: 'Scuff & Shallow Dent',
            damageSeverity: 'Minor',
            severity: 'Attention',
            detail: 'Localized paint transfer and dimple dent requiring spot dent pull and blend.',
            estimatedCostInr: 4500,
            estimatedCostMinInr: 3500,
            estimatedCostMaxInr: 6000,
          },
          {
            item: 'Fog Lamp & Fender Alignment',
            affectedPart: 'Left Fog Lamp Housing',
            damageType: 'None',
            damageSeverity: 'None',
            severity: 'Pass',
            detail: 'Panel gap to fender is even with intact clips.',
            estimatedCostInr: 0,
            estimatedCostMinInr: 0,
            estimatedCostMaxInr: 0,
          },
        ],
        mechanicalLimitationNote:
          'This visual check cannot assess radiator core support behind the bumper, parking sensor wiring, or mechanical components. Confirm with an in-person workshop check.',
        buyerAdvice:
          'Cosmetic only—use the ₹3,500–₹6,000 bumper touch-up range to negotiate down from the asking price.',
      },
    ],
  },
  {
    id: 'city-ka03',
    dataSource: 'demo',
    registrationNumber: 'KA 03 MN 7741',
    title: '2020 Honda City ZX',
    make: 'Honda',
    model: 'City',
    variant: 'ZX i-VTEC',
    year: 2020,
    fuelType: 'Petrol',
    transmission: 'CVT',
    color: 'Lunar Silver',
    ownersCount: 1,
    odometerKm: 33850,
    city: 'Bengaluru',
    imageUrl: CITY_IMAGE,
    baseExShowroomInr: 1495000,
    sellerAskingInr: 960000,
    statusLabel: 'Verified',
    lastInspectedAt: 'Yesterday, 4:15 PM',
    specs: {
      engineCc: '1498 cc i-VTEC',
      mileageKmpl: '18.4 km/l',
      seating: 5,
      bodyType: 'Mid-size Sedan',
      segment: 'Mid-size Sedan',
      source: 'dataset',
    },
    documents: {
      dataStatus: 'demo',
      challansStatus: 'demo',
      serviceHistoryStatus: 'demo',
      rcStatus: 'Active',
      rtoLocation: 'Bengaluru East RTO (KA-03)',
      registrationDate: '09 Sep 2020',
      fitnessValidUpto: '08 Sep 2035',
      hypothecation: 'None (Cash Purchase)',
      chassisLast5: '50219',
      engineLast5: '77410',
      insuranceType: 'Comprehensive',
      insuranceInsurer: 'ICICI Lombard',
      insurancePolicyNumber: '3001/1928374/02',
      insuranceValidUpto: '08 Sep 2027',
      ncbPercent: 45,
      pucValidUpto: '12 Apr 2027',
      blacklistStatus: 'Clean — No Theft / NCRB Flags',
    },
    challans: [
      {
        id: 'ch-city-1',
        date: '04 Mar 2025',
        violation: 'Parking Beyond Designated Bay',
        location: 'Indiranagar 100ft Rd, Bengaluru',
        amountInr: 500,
        status: 'Paid',
      },
    ],
    serviceHistory: [
      {
        id: 'srv-c1',
        date: '19 Aug 2026',
        odometerKm: 31900,
        center: 'Dakshin Honda Authorized, Bengaluru',
        workSummary: 'Annual Service, CVT Fluid Check, Throttle Body Cleaning',
        costInr: 7200,
        verified: true,
      },
      {
        id: 'srv-c2',
        date: '14 Aug 2025',
        odometerKm: 23400,
        center: 'Dakshin Honda Authorized, Bengaluru',
        workSummary: 'Periodic Maintenance, Spark Plugs & Cabin Filter',
        costInr: 6800,
        verified: true,
      },
    ],
    checklist: [
      {
        id: 'chk-c1',
        category: 'Exterior',
        label: 'All Body Panels & Factory Paint',
        status: 'pass',
        note: 'Consistent 105–115 micron paint readings across doors and hood.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-c2',
        category: 'Engine',
        label: '1.5L i-VTEC Engine & Mounts',
        status: 'pass',
        note: 'Whisper-quiet idle, zero vibration or oil leaks.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-c3',
        category: 'Engine',
        label: 'CVT Transmission Smoothness',
        status: 'pass',
        note: 'Seamless acceleration and paddle-shifter response.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-c4',
        category: 'Tires & Brakes',
        label: 'Michelin Tires (5.6 mm Tread)',
        status: 'pass',
        note: 'Even wear on all 4 corners; ~22,000 km life remaining.',
        estimatedRepairInr: 0,
      },
      {
        id: 'chk-c5',
        category: 'Interior',
        label: 'LaneWatch Camera & Cabin Trim',
        status: 'attention',
        note: 'Minor wear on driver seat bolster; infotainment crisp.',
        estimatedRepairInr: 2500,
      },
      {
        id: 'chk-c6',
        category: 'Road Test',
        label: 'Suspension & Underbody Shield',
        status: 'pass',
        note: 'Clean underbody with zero speed-breaker scrapes.',
        estimatedRepairInr: 0,
      },
    ],
    photoInspections: [
      {
        id: 'pi-city-1',
        timestamp: 'Yesterday, 4:05 PM',
        imageUrl: SAMPLE_INSPECTION_IMAGES[2].imageUrl,
        inspectionArea: 'Wheel, Tire Tread & Rotor',
        detectedPart: 'Front Alloy Wheel, Tire Tread (5.6 mm) & Disc Rotor',
        overallCondition: 'Pass',
        conditionScore: 91,
        summary:
          'Digital tread gauge confirms 5.6 mm remaining tread with even shoulder wear. Brake rotor surface is smooth without deep scoring.',
        findings: [
          {
            item: 'Tire Tread Depth (5.6 mm)',
            affectedPart: 'Front Tire',
            damageType: 'None',
            damageSeverity: 'None',
            severity: 'Pass',
            detail: 'Healthy tread depth well above 2.0 mm safety threshold.',
            estimatedCostInr: 0,
            estimatedCostMinInr: 0,
            estimatedCostMaxInr: 0,
          },
          {
            item: 'Alloy Rim Lip',
            affectedPart: 'Front Alloy Wheel',
            damageType: 'None',
            damageSeverity: 'None',
            severity: 'Pass',
            detail: 'Minor road dust only; no structural bends or curb cracks.',
            estimatedCostInr: 0,
            estimatedCostMinInr: 0,
            estimatedCostMaxInr: 0,
          },
        ],
        mechanicalLimitationNote:
          'Only one wheel assembly is visible. Remaining three tires, inner brake pads, wheel bearings, and suspension bushes require a physical lift check.',
        buyerAdvice: 'No immediate tire or brake spend expected on this corner.',
      },
    ],
  },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    title: '2 Demo e-Challans Flagged',
    detail: 'MH 12 TR 4829 (Demo Data) shows ₹1,500 in sample traffic challans.',
    timeAgo: '18m ago',
    unread: true,
    targetTab: 'intel',
    vehicleId: 'creta-mh12',
  },
  {
    id: 'notif-2',
    title: 'Fair Value Alert: Creta SX(O)',
    detail: 'Seller asking ₹13.20L is above recommended ₹12.50L ceiling.',
    timeAgo: '1h ago',
    unread: true,
    targetTab: 'price',
    vehicleId: 'creta-mh12',
  },
  {
    id: 'notif-3',
    title: 'Honda City ZX Demo Report Ready',
    detail: 'KA 03 MN 7741 scored 86/100 in sample inspection dataset.',
    timeAgo: 'Yesterday',
    unread: false,
    targetTab: 'report',
    vehicleId: 'city-ka03',
  },
];

function computeIndianAgeRetention(ageYears: number): number {
  if (ageYears <= 0) return 0.92;
  let value = 0.85; // Year 1: -15% off ex-showroom
  for (let yr = 2; yr <= ageYears; yr++) {
    const rate = yr === 2 ? 0.9 : yr === 3 ? 0.91 : 0.92;
    value *= rate;
  }
  return Math.max(0.28, value);
}

export interface VehicleProvenanceMap {
  identity: FieldProvenanceStatus;
  rc: FieldProvenanceStatus;
  ownership: FieldProvenanceStatus;
  hypothecation: FieldProvenanceStatus;
  insurance: FieldProvenanceStatus;
  challans: FieldProvenanceStatus;
  serviceHistory: FieldProvenanceStatus;
  specs: FieldProvenanceStatus;
  valuation: FieldProvenanceStatus;
}

export function getVehicleProvenance(vehicle: VehicleProfile): VehicleProvenanceMap {
  const identity: FieldProvenanceStatus =
    vehicle.dataSource === 'verified' ? 'VERIFIED' : 'USER ENTERED';

  const rc: FieldProvenanceStatus =
    vehicle.documents.rcProvenance ||
    (vehicle.documents.dataStatus === 'verified'
      ? 'VERIFIED'
      : vehicle.documents.rcStatus === 'Unavailable'
        ? 'NOT AVAILABLE'
        : 'VERIFICATION REQUIRED');

  const ownership: FieldProvenanceStatus =
    vehicle.documents.ownershipProvenance ||
    (vehicle.documents.dataStatus === 'verified'
      ? 'VERIFIED'
      : vehicle.dataSource === 'user_entered'
        ? 'USER ENTERED'
        : 'VERIFICATION REQUIRED');

  const hypothecation: FieldProvenanceStatus =
    vehicle.documents.hypothecationProvenance ||
    (vehicle.documents.loanVerifiedIndependently
      ? 'VERIFIED'
      : vehicle.documents.hypothecation.toLowerCase().includes('unavailable')
        ? 'NOT AVAILABLE'
        : 'VERIFICATION REQUIRED');

  const insurance: FieldProvenanceStatus =
    vehicle.documents.insuranceProvenance ||
    (vehicle.documents.insuranceType === 'Unavailable'
      ? 'NOT AVAILABLE'
      : vehicle.documents.dataStatus === 'verified'
        ? 'VERIFIED'
        : 'VERIFICATION REQUIRED');

  const challans: FieldProvenanceStatus =
    vehicle.documents.challanProvenance ||
    (vehicle.documents.challansStatus === 'unavailable'
      ? 'NOT AVAILABLE'
      : vehicle.documents.dataStatus === 'verified'
        ? 'VERIFIED'
        : 'VERIFICATION REQUIRED');

  const serviceHistory: FieldProvenanceStatus =
    vehicle.serviceHistory.length === 0
      ? 'NOT AVAILABLE'
      : vehicle.serviceHistory.some((s) => s.verified)
        ? 'VERIFIED'
        : 'USER ENTERED';

  const specs: FieldProvenanceStatus =
    vehicle.specs?.source === 'gemini_ai'
      ? 'AI ESTIMATED'
      : vehicle.specs?.source === 'dataset'
        ? 'VERIFIED'
        : 'NOT AVAILABLE';

  const valuation: FieldProvenanceStatus =
    (vehicle.comparableListings?.length || 0) >= 2
      ? 'USER ENTERED'
      : 'AI ESTIMATED';

  return {
    identity,
    rc,
    ownership,
    hypothecation,
    insurance,
    challans,
    serviceHistory,
    specs,
    valuation,
  };
}

export function detectDocumentInconsistencies(vehicle: VehicleProfile): string[] {
  const issues: string[] = [];

  if (vehicle.documents.rcStatus === 'Unavailable') {
    issues.push('RC status is unverified — scan RC document or check Vahan Parivahan.');
  }

  if (!vehicle.documents.loanVerifiedIndependently) {
    issues.push(
      'Loan / Finance Status Could Not Be Independently Verified — verify hypothecation & bank Form 35/NOC before token payment.'
    );
  }

  if (vehicle.documents.insuranceType === 'Expired') {
    issues.push('Motor insurance policy appears expired — renewal & inspection required before driving.');
  } else if (vehicle.documents.insuranceType === 'Unavailable') {
    issues.push('Insurance policy details unavailable — upload policy PDF/image or verify on IIB.');
  }

  if (vehicle.documents.challansStatus === 'unavailable') {
    issues.push('Traffic e-Challan record not retrieved — verify pending fines on eChallan Parivahan.');
  }

  if (vehicle.serviceHistory.length > 0) {
    const latestService = [...vehicle.serviceHistory].sort(
      (a, b) => b.odometerKm - a.odometerKm
    )[0];
    if (latestService && latestService.odometerKm > vehicle.odometerKm) {
      issues.push(
        `Odometer discrepancy: service log records ${latestService.odometerKm.toLocaleString('en-IN')} km vs declared ${vehicle.odometerKm.toLocaleString('en-IN')} km.`
      );
    }
  }

  if (vehicle.documents.blacklistStatus === 'Hold Flag') {
    issues.push('Blacklist / NCRB Hold flag reported on record.');
  }

  return issues;
}

export function calculateVehicleMetrics(vehicle: VehicleProfile) {
  const docsAvailable = vehicle.documents.dataStatus !== 'unavailable';
  const challansAvailable = vehicle.documents.challansStatus !== 'unavailable';
  const serviceAvailable = vehicle.documents.serviceHistoryStatus !== 'unavailable';
  const provenance = getVehicleProvenance(vehicle);
  const inconsistencies = detectDocumentInconsistencies(vehicle);

  const pendingChallansInr = vehicle.challans
    .filter((c) => c.status === 'Pending')
    .reduce((sum, c) => sum + c.amountInr, 0);

  const checklistRepairInr = vehicle.checklist.reduce(
    (sum, item) => sum + (item.status === 'pass' ? 0 : item.estimatedRepairInr),
    0
  );

  const manualDamageRepairInr = (vehicle.manualDamageTags || []).reduce(
    (sum, tag) => sum + tag.estimatedCostInr,
    0
  );

  const userQuotesInr = (vehicle.repairQuotes || []).reduce(
    (sum, q) => sum + q.partsInr + q.labourInr,
    0
  );

  const exteriorDamageRepairInr = vehicle.exteriorInspection
    ? vehicle.exteriorInspection.totalEstimatedRepairInr
    : 0;

  const photoInspectionRepairInr = vehicle.photoInspections.reduce((sum, pi) => {
    const findingsSum = (pi.findings || []).reduce(
      (inner, f) => inner + (f.severity === 'Pass' ? 0 : f.estimatedCostInr || 0),
      0
    );
    return sum + findingsSum;
  }, 0);

  // Document score (null when docs are unavailable and no docs were scanned)
  let docScore: number | null = null;
  if (docsAvailable) {
    let rawDoc = 25;
    if (vehicle.documents.rcStatus !== 'Active') rawDoc -= 15;
    if (vehicle.documents.insuranceType === 'Expired') rawDoc -= 8;
    if (vehicle.documents.blacklistStatus !== 'Clean — No Theft / NCRB Flags') rawDoc -= 20;
    if (pendingChallansInr > 0) rawDoc -= Math.min(5, Math.ceil(pendingChallansInr / 500));
    docScore = Math.max(0, Math.round((rawDoc / 25) * 100));
  }

  const totalItems = Math.max(1, vehicle.checklist.length);
  const passedWeight = vehicle.checklist.reduce((acc, item) => {
    if (item.status === 'pass') return acc + 1;
    if (item.status === 'attention') return acc + 0.55;
    return acc + 0.15;
  }, 0);

  const checklistMechScore = Math.round((passedWeight / totalItems) * 100);
  const mechScore = vehicle.exteriorInspection
    ? Math.round(
        checklistMechScore * 0.65 + vehicle.exteriorInspection.overallExteriorScore * 0.35
      )
    : checklistMechScore;

  // Composite Health Score
  let healthScore: number;
  if (docsAvailable && serviceAvailable && docScore !== null) {
    const servicePoints = vehicle.serviceHistory.length >= 2 ? 15 : 10;
    healthScore = Math.max(
      25,
      Math.min(
        98,
        Math.round((docScore / 100) * 25) + Math.round((mechScore / 100) * 60) + servicePoints
      )
    );
  } else {
    healthScore = Math.max(25, Math.min(95, mechScore));
  }

  // Indian Fair Market Valuation Rules + User Comparable Listings Blend
  const age = Math.max(0, 2026 - vehicle.year);
  const ageRetention = computeIndianAgeRetention(age);
  const ownerMultiplier =
    vehicle.ownersCount <= 1 ? 1 : vehicle.ownersCount === 2 ? 0.92 : 0.85;
  const expectedKm = Math.max(5000, age * 10000);
  const kmDelta = vehicle.odometerKm - expectedKm;
  const kmMultiplier =
    kmDelta > 0
      ? Math.max(0.8, 1 - (kmDelta / 10000) * 0.018)
      : Math.min(1.04, 1 + (Math.abs(kmDelta) / 10000) * 0.01);

  const depreciationBase = Math.round(
    vehicle.baseExShowroomInr * ageRetention * ownerMultiplier * kmMultiplier
  );

  const comparables = vehicle.comparableListings || [];
  const comparablesAvgInr =
    comparables.length > 0
      ? Math.round(
          comparables.reduce((s, c) => s + c.priceInr, 0) / comparables.length
        )
      : null;

  const baseMarket =
    comparablesAvgInr !== null
      ? Math.round(comparablesAvgInr * 0.65 + depreciationBase * 0.35)
      : depreciationBase;

  const localSpecHit = lookupLocalIndianCarSpecs(
    vehicle.make,
    vehicle.model,
    vehicle.fuelType
  );
  const insufficientMarketData =
    comparables.length === 0 && !localSpecHit && vehicle.dataSource === 'user_entered';

  const totalRepairAndDamageInr =
    Math.max(
      checklistRepairInr,
      exteriorDamageRepairInr,
      photoInspectionRepairInr,
      manualDamageRepairInr
    ) + userQuotesInr;
  const totalDeductionsInr = totalRepairAndDamageInr + pendingChallansInr;

  const fairMidInr = Math.max(
    180000,
    Math.round((baseMarket - totalDeductionsInr) / 5000) * 5000
  );
  const fairLowInr = Math.max(
    150000,
    Math.round((fairMidInr * 0.94) / 5000) * 5000
  );
  const fairHighInr = Math.round((fairMidInr * 1.05) / 5000) * 5000;
  const recommendedOfferInr = Math.max(
    150000,
    fairMidInr - Math.round(totalDeductionsInr * 0.25)
  );

  const criticalMissingInfo: string[] = [];
  if (provenance.rc === 'NOT AVAILABLE') criticalMissingInfo.push('RC Document');
  if (!vehicle.documents.loanVerifiedIndependently)
    criticalMissingInfo.push('Independent Hypothecation / Loan Check');
  if (provenance.insurance === 'NOT AVAILABLE') criticalMissingInfo.push('Insurance Policy');
  if (provenance.challans === 'NOT AVAILABLE') criticalMissingInfo.push('e-Challan Status');

  const statusLabel: VehicleProfile['statusLabel'] =
    healthScore >= 83 ? 'Verified' : healthScore >= 65 ? 'Needs Attention' : 'High Risk';

  return {
    healthScore,
    statusLabel,
    docScore,
    mechScore,
    docsAvailable,
    challansAvailable,
    serviceAvailable,
    pendingChallansInr,
    checklistRepairInr,
    exteriorDamageRepairInr,
    photoInspectionRepairInr,
    manualDamageRepairInr,
    userQuotesInr,
    totalRepairAndDamageInr,
    totalDeductionsInr,
    fairLowInr,
    fairMidInr,
    fairHighInr,
    recommendedOfferInr,
    comparablesAvgInr,
    insufficientMarketData,
    provenance,
    inconsistencies,
    criticalMissingInfo,
    ownerDeductionPct: vehicle.ownersCount <= 1 ? 0 : vehicle.ownersCount === 2 ? 8 : 15,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatInrRange(min?: number, max?: number, fallbackMid?: number): string {
  if (typeof min === 'number' && typeof max === 'number') {
    if (min === 0 && max === 0) return '₹0';
    if (min === max) return `~${formatInr(min)}`;
    return `${formatInr(min)} – ${formatInr(max)}`;
  }
  if (typeof fallbackMid === 'number') {
    if (fallbackMid === 0) return '₹0';
    const low = Math.max(0, Math.round((fallbackMid * 0.8) / 500) * 500);
    const high = Math.max(low, Math.round((fallbackMid * 1.25) / 500) * 500);
    return `${formatInr(low)} – ${formatInr(high)}`;
  }
  return '₹0';
}

export function formatLakhs(amount: number): string {
  return `₹${(amount / 100000).toFixed(2)} L`;
}

export function createDefaultChecklist(): ChecklistItem[] {
  return [
    {
      id: `chk-${Date.now()}-1`,
      category: 'Exterior',
      label: 'Body Panels & Paint Depth',
      status: 'pass',
      note: 'User-entered baseline — verify panel gaps & repaint signs in daylight.',
      estimatedRepairInr: 0,
    },
    {
      id: `chk-${Date.now()}-2`,
      category: 'Engine',
      label: 'Engine Idle, Cooling & Fluids',
      status: 'pass',
      note: 'Check cold start, oil cap residue, and coolant clarity in person.',
      estimatedRepairInr: 0,
    },
    {
      id: `chk-${Date.now()}-3`,
      category: 'Tires & Brakes',
      label: 'Tire Tread & Brake Wear',
      status: 'attention',
      note: 'Inspect all 4 tires for uneven wear & budget for alignment.',
      estimatedRepairInr: 3500,
    },
    {
      id: `chk-${Date.now()}-4`,
      category: 'Interior',
      label: 'AC Cooling, Cluster & Switches',
      status: 'pass',
      note: 'Confirm no persistent ABS/Check-Engine warning lights on ignition.',
      estimatedRepairInr: 0,
    },
    {
      id: `chk-${Date.now()}-5`,
      category: 'Road Test',
      label: 'Clutch, Gearbox & Suspension',
      status: 'pass',
      note: 'Test over uneven roads for suspension knocks or clutch slip.',
      estimatedRepairInr: 0,
    },
  ];
}

export function createCustomVehicle(input: {
  registrationNumber: string;
  make: string;
  model: string;
  variant: string;
  year: number;
  fuelType: VehicleProfile['fuelType'];
  transmission: VehicleProfile['transmission'];
  odometerKm: number;
  ownersCount: number;
  city: string;
  sellerAskingInr: number;
  baseExShowroomInr?: number;
}): VehicleProfile {
  const regValidation = validateAndNormalizeRegistration(input.registrationNumber);
  const regClean = regValidation.valid
    ? regValidation.normalized
    : input.registrationNumber.trim().toUpperCase();

  const decodedRto =
    regValidation.valid && regValidation.stateName
      ? `${regValidation.stateName} (${regValidation.rtoCode}) — Format Decoded Only`
      : `${input.city || 'Regional'} — Unverified`;

  const localSpecs = lookupLocalIndianCarSpecs(input.make, input.model, input.fuelType);

  return {
    id: `veh-${Date.now()}`,
    dataSource: 'user_entered',
    registrationNumber: regClean,
    title: `${input.year} ${input.make} ${input.model}`.trim(),
    make: input.make,
    model: input.model,
    variant: input.variant || 'Standard',
    year: input.year,
    fuelType: input.fuelType,
    transmission: input.transmission,
    color: 'User-Entered',
    ownersCount: input.ownersCount,
    odometerKm: input.odometerKm,
    city: input.city || 'India',
    imageUrl: '',
    baseExShowroomInr:
      input.baseExShowroomInr ||
      localSpecs?.typicalExShowroomInr ||
      Math.round(input.sellerAskingInr * 1.38),
    sellerAskingInr: input.sellerAskingInr,
    statusLabel: 'Needs Attention',
    lastInspectedAt: 'User-entered just now',
    specs: localSpecs
      ? {
          engineCc: localSpecs.engineCc,
          mileageKmpl: localSpecs.mileageKmpl,
          seating: localSpecs.seating,
          bodyType: localSpecs.bodyType,
          segment: localSpecs.segment,
          source: 'dataset',
        }
      : undefined,
    documents: {
      dataStatus: 'unavailable',
      challansStatus: 'unavailable',
      serviceHistoryStatus: 'unavailable',
      rcStatus: 'Unavailable',
      rtoLocation: decodedRto,
      registrationDate: 'Unavailable (Verify on Parivahan)',
      fitnessValidUpto: 'Unavailable',
      hypothecation: 'Unavailable — Ask seller for Bank NOC / Form 35 if financed',
      insuranceType: 'Unavailable',
      insuranceInsurer: 'Unavailable',
      insuranceValidUpto: 'Unavailable',
      ncbPercent: null,
      pucValidUpto: 'Unavailable',
      blacklistStatus: 'Unavailable (No RTO Provider)',
    },
    challans: [],
    serviceHistory: [],
    checklist: createDefaultChecklist(),
    photoInspections: [],
  };
}
