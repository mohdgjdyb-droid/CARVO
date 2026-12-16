import type { CarSegment, VehicleSpecs } from '../types/carvo';

interface IndianCarEntry {
  keywords: string[];
  make: string;
  model: string;
  engineCc: string;
  mileageKmpl: string;
  seating: number;
  bodyType: string;
  segment: CarSegment;
  exShowroomInr: number;
}

const INDIAN_CAR_DATASET: IndianCarEntry[] = [
  {
    keywords: ['creta'],
    make: 'Hyundai',
    model: 'Creta',
    engineCc: '1497 cc / 1353 cc Turbo',
    mileageKmpl: '16.8 – 18.4 km/l',
    seating: 5,
    bodyType: 'Compact SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1765000,
  },
  {
    keywords: ['city'],
    make: 'Honda',
    model: 'City',
    engineCc: '1498 cc i-VTEC',
    mileageKmpl: '17.8 – 18.4 km/l',
    seating: 5,
    bodyType: 'Mid-size Sedan',
    segment: 'Mid-size Sedan',
    exShowroomInr: 1495000,
  },
  {
    keywords: ['nexon'],
    make: 'Tata',
    model: 'Nexon',
    engineCc: '1199 cc Revotron / 1497 cc',
    mileageKmpl: '17.4 – 23.2 km/l',
    seating: 5,
    bodyType: 'Compact SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1280000,
  },
  {
    keywords: ['swift'],
    make: 'Maruti Suzuki',
    model: 'Swift',
    engineCc: '1197 cc K-Series',
    mileageKmpl: '22.4 – 24.8 km/l',
    seating: 5,
    bodyType: 'Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 840000,
  },
  {
    keywords: ['baleno'],
    make: 'Maruti Suzuki',
    model: 'Baleno',
    engineCc: '1197 cc DualJet',
    mileageKmpl: '22.3 – 22.9 km/l',
    seating: 5,
    bodyType: 'Premium Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 920000,
  },
  {
    keywords: ['wagonr', 'wagon r'],
    make: 'Maruti Suzuki',
    model: 'WagonR',
    engineCc: '998 cc / 1197 cc',
    mileageKmpl: '23.5 – 25.1 km/l',
    seating: 5,
    bodyType: 'Tallboy Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 680000,
  },
  {
    keywords: ['brezza', 'vitara brezza'],
    make: 'Maruti Suzuki',
    model: 'Brezza',
    engineCc: '1462 cc K15C',
    mileageKmpl: '17.4 – 19.8 km/l',
    seating: 5,
    bodyType: 'Compact SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1260000,
  },
  {
    keywords: ['grand vitara', 'hyryder'],
    make: 'Maruti Suzuki',
    model: 'Grand Vitara',
    engineCc: '1462 cc / 1490 cc Hybrid',
    mileageKmpl: '19.3 – 27.9 km/l',
    seating: 5,
    bodyType: 'Mid-size SUV',
    segment: 'Mid-size SUV',
    exShowroomInr: 1690000,
  },
  {
    keywords: ['seltos'],
    make: 'Kia',
    model: 'Seltos',
    engineCc: '1497 cc / 1482 cc Turbo',
    mileageKmpl: '17.0 – 20.7 km/l',
    seating: 5,
    bodyType: 'Compact SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1680000,
  },
  {
    keywords: ['sonet'],
    make: 'Kia',
    model: 'Sonet',
    engineCc: '1197 cc / 998 cc Turbo',
    mileageKmpl: '18.2 – 24.1 km/l',
    seating: 5,
    bodyType: 'Sub-4m SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1190000,
  },
  {
    keywords: ['venue'],
    make: 'Hyundai',
    model: 'Venue',
    engineCc: '1197 cc / 998 cc Turbo',
    mileageKmpl: '17.5 – 23.4 km/l',
    seating: 5,
    bodyType: 'Sub-4m SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1180000,
  },
  {
    keywords: ['i20'],
    make: 'Hyundai',
    model: 'i20',
    engineCc: '1197 cc Kappa',
    mileageKmpl: '19.6 – 20.3 km/l',
    seating: 5,
    bodyType: 'Premium Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 980000,
  },
  {
    keywords: ['harrier', 'safari'],
    make: 'Tata',
    model: 'Harrier',
    engineCc: '1956 cc Kryotec Diesel',
    mileageKmpl: '14.6 – 16.8 km/l',
    seating: 5,
    bodyType: 'Mid-size SUV',
    segment: 'Mid-size SUV',
    exShowroomInr: 2150000,
  },
  {
    keywords: ['xuv700', 'xuv 700'],
    make: 'Mahindra',
    model: 'XUV700',
    engineCc: '1997 cc mStallion / 2184 cc',
    mileageKmpl: '13.0 – 16.5 km/l',
    seating: 7,
    bodyType: 'Mid-size SUV',
    segment: 'Mid-size SUV',
    exShowroomInr: 2290000,
  },
  {
    keywords: ['innova', 'crysta', 'hycross'],
    make: 'Toyota',
    model: 'Innova Crysta',
    engineCc: '2393 cc GD Diesel',
    mileageKmpl: '12.5 – 15.1 km/l',
    seating: 7,
    bodyType: 'MPV',
    segment: 'MPV / Full-size',
    exShowroomInr: 2350000,
  },
  {
    keywords: ['ertiga'],
    make: 'Maruti Suzuki',
    model: 'Ertiga',
    engineCc: '1462 cc K15C',
    mileageKmpl: '20.3 – 26.1 km/kg',
    seating: 7,
    bodyType: 'MPV',
    segment: 'MPV / Full-size',
    exShowroomInr: 1180000,
  },
  {
    keywords: ['virtus', 'slavia'],
    make: 'Volkswagen',
    model: 'Virtus',
    engineCc: '999 cc / 1498 cc TSI',
    mileageKmpl: '18.1 – 19.4 km/l',
    seating: 5,
    bodyType: 'Mid-size Sedan',
    segment: 'Mid-size Sedan',
    exShowroomInr: 1580000,
  },
  {
    keywords: ['verna'],
    make: 'Hyundai',
    model: 'Verna',
    engineCc: '1497 cc MPi / 1482 cc Turbo',
    mileageKmpl: '18.6 – 20.6 km/l',
    seating: 5,
    bodyType: 'Mid-size Sedan',
    segment: 'Mid-size Sedan',
    exShowroomInr: 1540000,
  },
  {
    keywords: ['punch'],
    make: 'Tata',
    model: 'Punch',
    engineCc: '1199 cc Revotron',
    mileageKmpl: '18.8 – 20.1 km/l',
    seating: 5,
    bodyType: 'Micro SUV',
    segment: 'Hatchback',
    exShowroomInr: 860000,
  },
  {
    keywords: ['tiago'],
    make: 'Tata',
    model: 'Tiago',
    engineCc: '1199 cc Revotron',
    mileageKmpl: '19.0 – 26.5 km/l',
    seating: 5,
    bodyType: 'Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 720000,
  },
  {
    keywords: ['altroz'],
    make: 'Tata',
    model: 'Altroz',
    engineCc: '1199 cc / 1497 cc',
    mileageKmpl: '19.3 – 23.6 km/l',
    seating: 5,
    bodyType: 'Premium Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 950000,
  },
  {
    keywords: ['dzire'],
    make: 'Maruti Suzuki',
    model: 'Dzire',
    engineCc: '1197 cc K-Series / Z12E',
    mileageKmpl: '22.4 – 31.1 km/l',
    seating: 5,
    bodyType: 'Compact Sedan',
    segment: 'Hatchback',
    exShowroomInr: 890000,
  },
  {
    keywords: ['fronx', 'taisor'],
    make: 'Maruti Suzuki',
    model: 'Fronx',
    engineCc: '1197 cc / 998 cc Boosterjet',
    mileageKmpl: '20.0 – 22.8 km/l',
    seating: 5,
    bodyType: 'Compact Crossover',
    segment: 'Compact SUV',
    exShowroomInr: 1120000,
  },
  {
    keywords: ['xuv300', 'xuv 300', 'xuv 3xo', '3xo'],
    make: 'Mahindra',
    model: 'XUV 3XO',
    engineCc: '1197 cc mStallion / 1497 cc Diesel',
    mileageKmpl: '18.2 – 21.2 km/l',
    seating: 5,
    bodyType: 'Compact SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1290000,
  },
  {
    keywords: ['scorpio'],
    make: 'Mahindra',
    model: 'Scorpio-N',
    engineCc: '1997 cc / 2184 cc mHawk',
    mileageKmpl: '12.1 – 15.9 km/l',
    seating: 7,
    bodyType: 'Full-size SUV',
    segment: 'Mid-size SUV',
    exShowroomInr: 2050000,
  },
  {
    keywords: ['thar'],
    make: 'Mahindra',
    model: 'Thar',
    engineCc: '1497 cc / 2184 cc / 1997 cc',
    mileageKmpl: '12.5 – 15.2 km/l',
    seating: 4,
    bodyType: 'Lifestyle Off-Road SUV',
    segment: 'Mid-size SUV',
    exShowroomInr: 1620000,
  },
  {
    keywords: ['carens'],
    make: 'Kia',
    model: 'Carens',
    engineCc: '1497 cc / 1482 cc / 1493 cc',
    mileageKmpl: '15.7 – 21.0 km/l',
    seating: 7,
    bodyType: 'MPV',
    segment: 'MPV / Full-size',
    exShowroomInr: 1590000,
  },
  {
    keywords: ['fortuner'],
    make: 'Toyota',
    model: 'Fortuner',
    engineCc: '2755 cc Diesel / 2694 cc',
    mileageKmpl: '10.0 – 14.2 km/l',
    seating: 7,
    bodyType: 'Full-size SUV',
    segment: 'MPV / Full-size',
    exShowroomInr: 4100000,
  },
  {
    keywords: ['glanza'],
    make: 'Toyota',
    model: 'Glanza',
    engineCc: '1197 cc K-Series',
    mileageKmpl: '22.3 – 30.6 km/l',
    seating: 5,
    bodyType: 'Premium Hatchback',
    segment: 'Hatchback',
    exShowroomInr: 920000,
  },
  {
    keywords: ['amaze'],
    make: 'Honda',
    model: 'Amaze',
    engineCc: '1199 cc i-VTEC',
    mileageKmpl: '18.3 – 19.5 km/l',
    seating: 5,
    bodyType: 'Compact Sedan',
    segment: 'Hatchback',
    exShowroomInr: 940000,
  },
  {
    keywords: ['elevate'],
    make: 'Honda',
    model: 'Elevate',
    engineCc: '1498 cc i-VTEC',
    mileageKmpl: '15.3 – 16.9 km/l',
    seating: 5,
    bodyType: 'Mid-size SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1520000,
  },
  {
    keywords: ['kushaq', 'taigun'],
    make: 'Skoda / VW',
    model: 'Kushaq / Taigun',
    engineCc: '999 cc / 1498 cc TSI',
    mileageKmpl: '17.8 – 19.7 km/l',
    seating: 5,
    bodyType: 'Compact SUV',
    segment: 'Compact SUV',
    exShowroomInr: 1640000,
  },
  {
    keywords: ['hector'],
    make: 'MG',
    model: 'Hector',
    engineCc: '1451 cc Turbo / 1956 cc',
    mileageKmpl: '12.3 – 15.6 km/l',
    seating: 5,
    bodyType: 'Mid-size SUV',
    segment: 'Mid-size SUV',
    exShowroomInr: 1950000,
  },
];

export function lookupLocalIndianCarSpecs(
  make: string,
  model: string,
  fuelType: string
): (VehicleSpecs & { typicalExShowroomInr: number }) | null {
  const combined = `${make} ${model}`.toLowerCase();
  const hit = INDIAN_CAR_DATASET.find((entry) =>
    entry.keywords.some((kw) => combined.includes(kw))
  );

  if (!hit) return null;

  return {
    engineCc: fuelType === 'Electric' ? 'Electric Motor' : hit.engineCc,
    mileageKmpl: fuelType === 'Electric' ? '350 – 450 km range' : hit.mileageKmpl,
    seating: hit.seating,
    bodyType: hit.bodyType,
    segment: hit.segment,
    source: 'dataset',
    typicalExShowroomInr: hit.exShowroomInr,
  };
}

export interface MaintenanceItem {
  item: string;
  dueNote: string;
  partsInr: number;
  labourInr: number;
  authorizedInr: number;
  localWorkshopInr: number;
  confidence: 'High' | 'Medium' | 'User Quote';
  assumption: string;
}

export function calculateIndianMaintenanceSchedule(
  segment: CarSegment,
  fuelType: string,
  odometerKm: number,
  exteriorRepairInr: number,
  userQuotes: Array<{
    item: string;
    partsInr: number;
    labourInr: number;
    source: string;
    date: string;
  }> = []
) {
  const segmentMultiplier: Record<CarSegment, number> = {
    Hatchback: 1,
    'Compact SUV': 1.25,
    'Mid-size Sedan': 1.35,
    'Mid-size SUV': 1.55,
    'MPV / Full-size': 1.65,
  };

  const fuelMultiplier =
    fuelType === 'Diesel' ? 1.22 : fuelType === 'Electric' ? 0.55 : 1;
  const mult = (segmentMultiplier[segment] || 1.2) * fuelMultiplier;

  const round500 = (n: number) => Math.round(n / 500) * 500;

  const makeItem = (
    item: string,
    dueNote: string,
    baseParts: number,
    baseLabour: number,
    assumption: string,
    confidence: MaintenanceItem['confidence'] = 'Medium'
  ): MaintenanceItem => {
    const partsInr = round500(baseParts * mult);
    const labourInr = round500(baseLabour * (segmentMultiplier[segment] || 1.2));
    const localWorkshopInr = partsInr + labourInr;
    const authorizedInr = round500(partsInr * 1.2 + labourInr * 1.9);
    return {
      item,
      dueNote,
      partsInr,
      labourInr,
      authorizedInr,
      localWorkshopInr,
      confidence,
      assumption,
    };
  };

  const items: MaintenanceItem[] = [
    makeItem(
      fuelType === 'Electric'
        ? 'Annual EV Check, Cabin Filter & Brake Fluid'
        : 'Periodic Engine Oil, Oil Filter & Air Filter',
      'Every 10,000 km or 12 months',
      2400,
      900,
      `Assumes ${segment} ${fuelType} synthetic oil & OEM filter kit.`
    ),
  ];

  if (odometerKm >= 25000) {
    items.push(
      makeItem(
        'Front Brake Pads & Rotor Skimming',
        `Typical due window: 30,000–45,000 km (Current: ${odometerKm.toLocaleString('en-IN')} km)`,
        2600,
        1200,
        'Assumes pads only; full rotor replacement adds ₹4,000–₹7,000.'
      )
    );
  }

  if (odometerKm >= 35000) {
    items.push({
      item: 'Set of 4 Tires Replacement Allowance',
      dueNote: 'Typical tire life in India: 40,000–50,000 km',
      partsInr: round500(20800 * segmentMultiplier[segment]),
      labourInr: round500(1200 * segmentMultiplier[segment]),
      authorizedInr: round500(26000 * segmentMultiplier[segment]),
      localWorkshopInr: round500(22000 * segmentMultiplier[segment]),
      confidence: 'Medium',
      assumption: 'Assumes mid-range tubeless tires + balancing & alignment.',
    });
  }

  if (odometerKm >= 40000 && fuelType !== 'Electric') {
    items.push(
      makeItem(
        'Major Service (Spark Plugs / Coolant / Transmission Fluid)',
        'Recommended at 40k / 60k / 80k km intervals',
        4800,
        2000,
        'Assumes periodic fluid flush without major clutch/DCT overhaul.'
      )
    );
  }

  if (exteriorRepairInr > 0) {
    const parts = round500(exteriorRepairInr * 0.45);
    const labour = Math.max(500, round500(exteriorRepairInr * 0.55));
    items.push({
      item: 'Detected Bodywork / Walkaround Repairs',
      dueNote: 'Linked from Exterior, Photo & Checklist Findings',
      partsInr: parts,
      labourInr: labour,
      authorizedInr: round500(exteriorRepairInr * 1.25),
      localWorkshopInr: parts + labour,
      confidence: 'Medium',
      assumption: 'Approximate Indian bodyshop paint/dent range; get a physical quote.',
    });
  }

  for (const quote of userQuotes) {
    const total = Math.max(0, Math.round(quote.partsInr + quote.labourInr));
    items.push({
      item: `${quote.item} (User Quote)`,
      dueNote: `Source: ${quote.source} · ${quote.date}`,
      partsInr: Math.max(0, Math.round(quote.partsInr)),
      labourInr: Math.max(0, Math.round(quote.labourInr)),
      authorizedInr: total,
      localWorkshopInr: total,
      confidence: 'User Quote',
      assumption: `Workshop quotation entered by buyer (${quote.source}).`,
    });
  }

  const totalPartsInr = items.reduce((s, i) => s + i.partsInr, 0);
  const totalLabourInr = items.reduce((s, i) => s + i.labourInr, 0);
  const totalAuthorizedInr = items.reduce((s, i) => s + i.authorizedInr, 0);
  const totalLocalInr = items.reduce((s, i) => s + i.localWorkshopInr, 0);

  return {
    items,
    totalPartsInr,
    totalLabourInr,
    totalAuthorizedInr,
    totalLocalInr,
  };
}
