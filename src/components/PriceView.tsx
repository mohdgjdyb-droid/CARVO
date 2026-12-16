import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  calculateIndianMaintenanceSchedule,
  lookupLocalIndianCarSpecs,
} from '../data/indianCars';
import {
  calculateVehicleMetrics,
  formatInr,
  formatLakhs,
} from '../data/vehicles';
import type {
  AssistantMessage,
  ComparableListing,
  RepairQuotation,
  TabId,
  VehicleProfile,
  VehicleSpecs,
} from '../types/carvo';

interface PriceViewProps {
  activeVehicle: VehicleProfile | null;
  onUpdateVehicleValuationInputs: (
    vehicleId: string,
    patch: Partial<Pick<VehicleProfile, 'odometerKm' | 'ownersCount' | 'sellerAskingInr' | 'city'>>
  ) => void;
  onUpdateVehicleSpecs: (
    vehicleId: string,
    specs: VehicleSpecs,
    typicalExShowroomInr?: number
  ) => void;
  onAddComparableListing: (
    vehicleId: string,
    listing: Omit<ComparableListing, 'id'>
  ) => void;
  onRemoveComparableListing: (vehicleId: string, listingId: string) => void;
  onAddRepairQuote: (
    vehicleId: string,
    quote: Omit<RepairQuotation, 'id'>
  ) => void;
  onRemoveRepairQuote: (vehicleId: string, quoteId: string) => void;
  focusAssistantSignal: number;
  onOpenManualEntry: () => void;
  onNavigate: (tab: TabId) => void;
}

const STARTER_QUESTIONS = [
  'Kya is gaadi par loan chalu hai?',
  'Seller ki keemat sahi hai?',
  'Kharidne ke baad kitna kharch aayega?',
  'Kagaz mein koi dikkat to nahi?',
];

export function PriceView({
  activeVehicle,
  onUpdateVehicleValuationInputs,
  onUpdateVehicleSpecs,
  onAddComparableListing,
  onRemoveComparableListing,
  onAddRepairQuote,
  onRemoveRepairQuote,
  focusAssistantSignal,
  onOpenManualEntry,
  onNavigate,
}: PriceViewProps) {
  const assistantSectionRef = useRef<HTMLElement>(null);
  const metrics = activeVehicle ? calculateVehicleMetrics(activeVehicle) : null;

  const localSpecs = activeVehicle
    ? lookupLocalIndianCarSpecs(
        activeVehicle.make,
        activeVehicle.model,
        activeVehicle.fuelType
      )
    : null;
  const resolvedSpecs: VehicleSpecs = activeVehicle?.specs ??
    localSpecs ?? {
      engineCc: 'Unavailable',
      mileageKmpl: 'Unavailable',
      seating: 5,
      bodyType: 'Car',
      segment: 'Compact SUV',
      source: 'estimated',
    };

  const maintenance =
    activeVehicle && metrics
      ? calculateIndianMaintenanceSchedule(
          resolvedSpecs.segment,
          activeVehicle.fuelType,
          activeVehicle.odometerKm,
          metrics.totalRepairAndDamageInr,
          activeVehicle.repairQuotes || []
        )
      : null;

  const [compTitle, setCompTitle] = useState('');
  const [compPrice, setCompPrice] = useState('');
  const [compSource, setCompSource] = useState('Spinny / Cars24 / Olx');

  const [quoteItem, setQuoteItem] = useState('');
  const [quoteParts, setQuoteParts] = useState('');
  const [quoteLabour, setQuoteLabour] = useState('');
  const [quoteSource, setQuoteSource] = useState('Local FNG / Authorized Quote');

  const [fetchingSpecs, setFetchingSpecs] = useState(false);
  const [specsError, setSpecsError] = useState('');

  const [useVehicleContext, setUseVehicleContext] = useState(Boolean(activeVehicle));
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: `welcome-${activeVehicle?.id ?? 'general'}`,
      role: 'assistant',
      timestamp: 'Ready',
      text:
        activeVehicle && metrics
          ? `Loaded ${activeVehicle.title} ${activeVehicle.variant} (${activeVehicle.registrationNumber}). Seller is asking ${formatLakhs(activeVehicle.sellerAskingInr)} vs CARVO fair midpoint ${formatLakhs(metrics.fairMidInr)}. Ask in Hindi, Hinglish, or English!`
          : 'No vehicle loaded yet — running in General Used-Car Advisor mode. Ask any question about buying a used car in India (RC, NOC, inspection, pricing) in Hindi, Hinglish, or English!',
    },
  ]);
  const [questionInput, setQuestionInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  useEffect(() => {
    if (focusAssistantSignal > 0) {
      assistantSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [focusAssistantSignal]);

  const handleFetchAiSpecs = async () => {
    if (!activeVehicle) return;
    setFetchingSpecs(true);
    setSpecsError('');
    try {
      const res = await fetch('/api/vehicle-specs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          make: activeVehicle.make,
          model: activeVehicle.model,
          fuelType: activeVehicle.fuelType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not fetch specs with AI.');
      }
      onUpdateVehicleSpecs(
        activeVehicle.id,
        {
          engineCc: data.engineCc,
          mileageKmpl: data.mileageKmpl,
          seating: data.seating,
          bodyType: data.bodyType,
          segment: data.segment,
          source: 'gemini_ai',
        },
        typeof data.typicalExShowroomInr === 'number'
          ? data.typicalExShowroomInr
          : undefined
      );
    } catch (err: unknown) {
      setSpecsError(
        err instanceof Error ? err.message : 'Unable to fetch vehicle specs.'
      );
    } finally {
      setFetchingSpecs(false);
    }
  };

  const askPercentageDiff =
    activeVehicle && metrics
      ? Math.round(
          ((activeVehicle.sellerAskingInr - metrics.fairMidInr) / metrics.fairMidInr) * 100
        )
      : 0;

  const dealVerdict =
    askPercentageDiff <= -4
      ? { label: 'Great Deal', tone: 'text-success dark:text-emerald-400' }
      : askPercentageDiff <= 3
        ? { label: 'Fair Market Price', tone: 'text-success dark:text-emerald-400' }
        : askPercentageDiff <= 10
          ? { label: 'Slightly Above Fair Value', tone: 'text-warning dark:text-amber-400' }
          : { label: 'Overpriced — Negotiate Hard', tone: 'text-danger dark:text-red-400' };

  // 3-year projected resale values
  const y0 = metrics?.fairMidInr ?? 0;
  const y1 = Math.round(y0 * 0.88);
  const y2 = Math.round(y1 * 0.89);
  const y3 = Math.round(y2 * 0.9);
  const maxChart = Math.max(
    activeVehicle?.sellerAskingInr ?? 1,
    metrics?.fairHighInr ?? 1,
    y0,
    1
  );

  const sendQuestion = async (textToAsk: string) => {
    const trimmed = textToAsk.trim();
    if (!trimmed || sending) return;

    const userMsg: AssistantMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: 'Just now',
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setQuestionInput('');
    setSending(true);
    setChatError('');

    const dataOriginLabel = !activeVehicle
      ? 'General Mode'
      : activeVehicle.dataSource === 'verified'
        ? 'Verified Provider Data'
        : activeVehicle.dataSource === 'user_entered'
          ? 'User-Entered / Scanned Specs'
          : 'Demo Showcase Data';

    const summaryContext =
      useVehicleContext && activeVehicle && metrics && maintenance
        ? [
            `Data Origin: ${dataOriginLabel}`,
            `Vehicle: ${activeVehicle.title} ${activeVehicle.variant} (${activeVehicle.registrationNumber})`,
            `Specs: ${activeVehicle.year}, ${activeVehicle.fuelType}, ${activeVehicle.transmission}, Engine: ${resolvedSpecs.engineCc}, Mileage: ${resolvedSpecs.mileageKmpl}, ${resolvedSpecs.seating}-seater ${resolvedSpecs.bodyType}, Odometer: ${activeVehicle.odometerKm.toLocaleString('en-IN')} km, ${activeVehicle.ownersCount} owner(s) (-${metrics.ownerDeductionPct}% owner adjustment), City: ${activeVehicle.city}`,
            metrics.docsAvailable
              ? `Docs (${activeVehicle.documents.dataStatus}): RC ${activeVehicle.documents.rcStatus}, Owner: ${activeVehicle.documents.ownerName || 'Not specified'}, Hypothecation/Loan: ${activeVehicle.documents.hypothecation}, Chassis Last 5: ${activeVehicle.documents.chassisLast5 || 'Not scanned'}, Engine Last 5: ${activeVehicle.documents.engineLast5 || 'Not scanned'}, Insurance: ${activeVehicle.documents.insuranceType} (${activeVehicle.documents.insuranceInsurer}, Valid till ${activeVehicle.documents.insuranceValidUpto}), Pending e-Challans: ${formatInr(metrics.pendingChallansInr)}`
              : `Docs: UNAVAILABLE (No RTO provider connected and no RC/Insurance scanned yet; RC, loan hypothecation, insurance, and e-challan status are unknown and must be verified on Parivahan / scanned by buyer)`,
            metrics.serviceAvailable
              ? `Service History (${activeVehicle.serviceHistory.length} records): latest ${activeVehicle.serviceHistory[0]?.odometerKm.toLocaleString('en-IN') ?? 'N/A'} km`
              : `Service History: UNAVAILABLE (Ask seller for stamped OEM invoices)`,
            `Inspection Score: ${metrics.healthScore}/100 (${metrics.statusLabel}), Checklist Repair Estimate: ${formatInr(metrics.checklistRepairInr)}`,
            activeVehicle.exteriorInspection
              ? `AI 4-Angle Exterior Scan: Score ${activeVehicle.exteriorInspection.overallExteriorScore}/100, Exterior Repair Estimate: ${formatInr(activeVehicle.exteriorInspection.totalEstimatedRepairInr)} (${activeVehicle.exteriorInspection.findings.map((f) => `${f.angle} ${f.affectedPart}: ${f.damageType} [${f.severity}]`).join('; ')})`
              : 'AI 4-Angle Exterior Scan: Not run yet',
            `Maintenance Estimate (upcoming): Authorized ${formatInr(maintenance.totalAuthorizedInr)} vs Local Workshop ${formatInr(maintenance.totalLocalInr)}`,
            `Pricing: Seller Asking ${formatLakhs(activeVehicle.sellerAskingInr)}, Fair Range ${formatLakhs(metrics.fairLowInr)}–${formatLakhs(metrics.fairHighInr)}, Recommended Offer ${formatLakhs(metrics.recommendedOfferInr)}`,
          ].join('\n')
        : undefined;

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          vehicleSummary: summaryContext,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI Expert request failed.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          timestamp: 'Just now',
        },
      ]);
    } catch (err: unknown) {
      setChatError(
        err instanceof Error ? err.message : 'Unable to reach CARVO AI Expert.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendQuestion(questionInput);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-[22px] sm:text-[28px] leading-[34px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Price Estimator & AI Expert
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activeVehicle
              ? `${activeVehicle.title} · Specs, Indian resale rules, service cost & AI advisor.`
              : 'Add a vehicle for model-specific valuation & service costs, or chat with CARVO AI Expert.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => (activeVehicle ? onNavigate('report') : onOpenManualEntry())}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {activeVehicle ? 'assignment_turned_in' : 'edit_note'}
          </span>
          <span>{activeVehicle ? 'Open Final Report' : 'Enter Vehicle Details'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Fair Price Estimator, Specs & Maintenance */}
        <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-5">
          {!activeVehicle || !metrics || !maintenance ? (
            <div className="flex flex-col gap-4">
              <div>
                <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Indian Used Car Valuation & Service Estimator
                </h2>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                  Add a vehicle to compute fair price range with owner deductions (−8% 2nd owner / −15% 3rd+), pending challan deductions, Parts + Labour service schedules, and 3-year resale projections.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenManualEntry}
                className="self-start min-h-[44px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold cursor-pointer"
              >
                Enter Vehicle Details
              </button>
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
                  Benchmark Portals:
                </span>
                <a
                  href="https://orangebookvalue.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1"
                >
                  <span>OrangeBookValue</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
                <a
                  href="https://www.cardekho.com/used-car-valuation"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1"
                >
                  <span>CarDekho Valuation</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
              </div>
            </div>
          ) : (
            <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Indicative Market Valuation ({metrics.provenance.valuation})
              </span>
              <div className="font-headline text-[26px] sm:text-[32px] leading-[38px] font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
                {formatLakhs(metrics.fairLowInr)} – {formatLakhs(metrics.fairHighInr)}
              </div>
              <p className={`text-sm font-semibold mt-1 ${dealVerdict.tone}`}>
                {dealVerdict.label} ({askPercentageDiff >= 0 ? `+${askPercentageDiff}%` : `${askPercentageDiff}%`} vs fair midpoint)
              </p>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Target Offer
              </span>
              <div className="font-mono text-lg font-bold tabular-nums text-light-primary dark:text-dark-primary">
                {formatLakhs(metrics.recommendedOfferInr)}
              </div>
            </div>
          </div>

          {metrics.insufficientMarketData && (
            <div className="p-3 rounded-xl bg-warning-container/60 dark:bg-amber-950/40 text-on-warning-container dark:text-amber-200 text-xs">
              <strong className="font-semibold">Insufficient Comparable Market Data:</strong>{' '}
              Add 2+ live city listings below (OrangeBookValue, CarDekho, Cars24, Spinny) so the fair market valuation reflects real local market prices instead of rule-based depreciation alone.
            </div>
          )}

          {/* Indian Vehicle Specs Strip */}
          <div className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                  directions_car
                </span>
                Indian Model Specifications ({resolvedSpecs.source === 'gemini_ai' ? 'AI Verified' : resolvedSpecs.source === 'dataset' ? 'Indian Dataset' : 'Estimated'})
              </span>
              {resolvedSpecs.source === 'estimated' && (
                <button
                  type="button"
                  onClick={handleFetchAiSpecs}
                  disabled={fetchingSpecs}
                  className="text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer disabled:opacity-50"
                >
                  {fetchingSpecs ? 'Fetching...' : 'Fetch Specs With AI'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div>
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  Engine CC
                </span>
                <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {resolvedSpecs.engineCc}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  Mileage
                </span>
                <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {resolvedSpecs.mileageKmpl}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  Seating
                </span>
                <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {resolvedSpecs.seating} Seats
                </span>
              </div>
              <div>
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant block">
                  Body Type
                </span>
                <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {resolvedSpecs.bodyType}
                </span>
              </div>
            </div>
            {specsError && (
              <p className="text-xs text-danger dark:text-red-400">{specsError}</p>
            )}
          </div>

          {/* Interactive Sliders & Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex justify-between">
                <span>Seller Asking Price</span>
                <span className="font-mono tabular-nums text-light-primary dark:text-dark-primary">
                  {formatLakhs(activeVehicle.sellerAskingInr)}
                </span>
              </span>
              <input
                type="range"
                min={200000}
                max={3000000}
                step={10000}
                value={activeVehicle.sellerAskingInr}
                onChange={(e) =>
                  onUpdateVehicleValuationInputs(activeVehicle.id, {
                    sellerAskingInr: Number(e.target.value),
                  })
                }
                className="w-full accent-electric-blue cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface flex justify-between">
                <span>Odometer Reading</span>
                <span className="font-mono tabular-nums">
                  {activeVehicle.odometerKm.toLocaleString('en-IN')} km
                </span>
              </span>
              <input
                type="range"
                min={5000}
                max={180000}
                step={1000}
                value={activeVehicle.odometerKm}
                onChange={(e) =>
                  onUpdateVehicleValuationInputs(activeVehicle.id, {
                    odometerKm: Number(e.target.value),
                  })
                }
                className="w-full accent-electric-blue cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Owner Serial
              </span>
              <select
                value={activeVehicle.ownersCount}
                onChange={(e) =>
                  onUpdateVehicleValuationInputs(activeVehicle.id, {
                    ownersCount: Number(e.target.value),
                  })
                }
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
              >
                <option value={1}>1st Owner (0% deduction)</option>
                <option value={2}>2nd Owner (−8% deduction)</option>
                <option value={3}>3rd+ Owner (−15% deduction)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Registration City
              </span>
              <input
                type="text"
                value={activeVehicle.city}
                onChange={(e) =>
                  onUpdateVehicleValuationInputs(activeVehicle.id, {
                    city: e.target.value,
                  })
                }
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
          </div>

          {/* Valuation Breakdown Table */}
          <dl className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Owner Serial Adjustment
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {metrics.ownerDeductionPct === 0
                  ? '0% (1st Owner)'
                  : `−${metrics.ownerDeductionPct}% (${activeVehicle.ownersCount === 2 ? '2nd' : '3rd+'} Owner)`}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Pending e-Challan Deduction
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-warning dark:text-amber-400">
                {metrics.challansAvailable
                  ? `− ${formatInr(metrics.pendingChallansInr)}`
                  : 'Unavailable'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                AI Scratch & Inspection Repair
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-warning dark:text-amber-400">
                − {formatInr(metrics.totalRepairAndDamageInr)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <dt className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                Recommended Counter-Offer
              </dt>
              <dd className="font-mono font-bold tabular-nums text-light-primary dark:text-dark-primary">
                {formatInr(metrics.recommendedOfferInr)}
              </dd>
            </div>
          </dl>

          {/* Reference Valuation Portals + User Comparable Listings */}
          <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mr-1">
                Cross-check benchmarks:
              </span>
              <a
                href="https://orangebookvalue.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1"
              >
                <span>OrangeBookValue</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  open_in_new
                </span>
              </a>
              <a
                href="https://www.cardekho.com/used-car-valuation"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1"
              >
                <span>CarDekho Valuation</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  open_in_new
                </span>
              </a>
            </div>

            <div className="p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Comparable City Listings ({(activeVehicle.comparableListings || []).length})
                </span>
                {metrics.comparablesAvgInr !== null && (
                  <span className="font-mono text-[11px] font-semibold text-light-primary dark:text-dark-primary">
                    Avg: {formatLakhs(metrics.comparablesAvgInr)}
                  </span>
                )}
              </div>

              {(activeVehicle.comparableListings || []).length > 0 && (
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {(activeVehicle.comparableListings || []).map((c) => (
                    <div key={c.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {c.title}
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {c.source} · {c.date}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {formatLakhs(c.priceInr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveComparableListing(activeVehicle.id, c.id)}
                          aria-label="Remove comparable listing"
                          className="text-light-on-surface-variant hover:text-danger cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={compTitle}
                  onChange={(e) => setCompTitle(e.target.value)}
                  placeholder="Listing title (e.g. 2021 SX 45k km)"
                  className="sm:col-span-4 min-h-[36px] px-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="number"
                  min={50000}
                  step={5000}
                  value={compPrice}
                  onChange={(e) => setCompPrice(e.target.value)}
                  placeholder="Price ₹"
                  className="sm:col-span-3 min-h-[36px] px-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="text"
                  value={compSource}
                  onChange={(e) => setCompSource(e.target.value)}
                  placeholder="Source"
                  className="sm:col-span-3 min-h-[36px] px-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="button"
                  onClick={() => {
                    const priceVal = Number(compPrice);
                    if (!compTitle.trim() || !Number.isFinite(priceVal) || priceVal < 50000) return;
                    onAddComparableListing(activeVehicle.id, {
                      title: compTitle.trim(),
                      priceInr: Math.round(priceVal),
                      source: compSource.trim() || 'User Entered',
                      date: new Date().toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      }),
                    });
                    setCompTitle('');
                    setCompPrice('');
                  }}
                  className="sm:col-span-2 min-h-[36px] px-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface dark:hover:bg-dark-surface cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          </div>

          {/* Maintenance & Service Cost Estimator */}
          <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                  build
                </span>
                Maintenance & Service Estimator
              </h3>
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {resolvedSpecs.segment} · {activeVehicle.fuelType}
              </span>
            </div>

            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-3">
              {maintenance.items.map((m) => (
                <div key={m.item} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {m.item}{' '}
                      <span className="text-[11px] font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        ({m.confidence})
                      </span>
                    </p>
                    <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {m.dueNote} · Parts {formatInr(m.partsInr)} + Labour {formatInr(m.labourInr)}
                    </p>
                    <p className="text-[11px] text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85">
                      {m.assumption}
                    </p>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <p className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Auth {formatInr(m.authorizedInr)}
                    </p>
                    <p className="text-[11px] text-success dark:text-emerald-400">
                      Local {formatInr(m.localWorkshopInr)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
              <span className="font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Parts {formatInr(maintenance.totalPartsInr)} + Labour{' '}
                {formatInr(maintenance.totalLabourInr)}
              </span>
              <span className="font-mono font-bold text-light-on-surface dark:text-dark-on-surface">
                Authorized {formatInr(maintenance.totalAuthorizedInr)} · Local{' '}
                {formatInr(maintenance.totalLocalInr)}
              </span>
            </div>

            {/* User Workshop Repair Quote Entry */}
            <div className="p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Add Garage / Workshop Repair Quote
              </span>
              {(activeVehicle.repairQuotes || []).length > 0 && (
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {(activeVehicle.repairQuotes || []).map((q) => (
                    <div key={q.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-light-on-surface dark:text-dark-on-surface truncate">
                        {q.item} ({q.source})
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-semibold text-warning dark:text-amber-400">
                          {formatInr(q.partsInr + q.labourInr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveRepairQuote(activeVehicle.id, q.id)}
                          aria-label="Remove repair quote"
                          className="text-light-on-surface-variant hover:text-danger cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={quoteItem}
                  onChange={(e) => setQuoteItem(e.target.value)}
                  placeholder="Repair item (e.g. Clutch kit)"
                  className="sm:col-span-4 min-h-[36px] px-2.5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={quoteParts}
                  onChange={(e) => setQuoteParts(e.target.value)}
                  placeholder="Parts ₹"
                  className="sm:col-span-2 min-h-[36px] px-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="number"
                  min={0}
                  step={250}
                  value={quoteLabour}
                  onChange={(e) => setQuoteLabour(e.target.value)}
                  placeholder="Labour ₹"
                  className="sm:col-span-2 min-h-[36px] px-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <input
                  type="text"
                  value={quoteSource}
                  onChange={(e) => setQuoteSource(e.target.value)}
                  placeholder="Garage / Source"
                  className="sm:col-span-2 min-h-[36px] px-2 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!quoteItem.trim()) return;
                    onAddRepairQuote(activeVehicle.id, {
                      item: quoteItem.trim(),
                      partsInr: Math.max(0, Number(quoteParts) || 0),
                      labourInr: Math.max(0, Number(quoteLabour) || 0),
                      source: quoteSource.trim() || 'Workshop Quote',
                      date: 'Today',
                    });
                    setQuoteItem('');
                    setQuoteParts('');
                    setQuoteLabour('');
                  }}
                  className="sm:col-span-2 min-h-[36px] px-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface dark:hover:bg-dark-surface cursor-pointer"
                >
                  + Quote
                </button>
              </div>
            </div>
          </div>

          {/* 3-Year Resale Projection Bar Visual */}
          <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <h3 className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">
              3-Year Projected Resale Value
            </h3>
            <div className="grid grid-cols-4 gap-3 items-end h-28">
              {[
                { label: 'Today', value: y0 },
                { label: '2027', value: y1 },
                { label: '2028', value: y2 },
                { label: '2029', value: y3 },
              ].map((bar, idx) => {
                const heightPct = Math.max(24, Math.round((bar.value / maxChart) * 100));
                return (
                  <div key={bar.label} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {formatLakhs(bar.value)}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-lg transition-all duration-200 ${
                        idx === 0
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                      }`}
                    />
                    <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
            </>
          )}
        </section>

        {/* Right: Ask AI Expert (#assistant — Gaadi Ke Baare Mein Sawal Puchein) */}
        <section
          id="assistant"
          ref={assistantSectionRef}
          className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  smart_toy
                </span>
              </div>
              <div>
                <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Ask AI Expert · Gaadi Ke Baare Mein Sawal Puchein
                </h2>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {useVehicleContext && activeVehicle
                    ? `Grounded in ${activeVehicle.title} full report (Hindi / Hinglish / English).`
                    : 'General Indian used-car advisor (no vehicle attached).'}
                </p>
              </div>
            </div>

            {activeVehicle && (
              <button
                type="button"
                onClick={() => setUseVehicleContext((v) => !v)}
                className="min-h-[36px] px-3 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer whitespace-nowrap"
              >
                {useVehicleContext ? 'Using Active Car' : 'General Mode'}
              </button>
            )}
          </div>

          {/* Hinglish Quick-Question Chips */}
          <div className="flex flex-wrap gap-2">
            {STARTER_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendQuestion(q)}
                disabled={sending}
                className="px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs font-medium text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary transition-colors text-left cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Message Feed */}
          <div className="min-h-[260px] max-h-[420px] overflow-y-auto flex flex-col gap-3 p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-1 max-w-[90%] ${
                  msg.role === 'user' ? 'self-end items-end' : 'self-start items-start'
                }`}
              >
                <div
                  className={`px-3.5 py-2.5 rounded-xl text-sm whitespace-pre-wrap leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
                  {msg.role === 'user' ? 'You' : 'CARVO Expert'} · {msg.timestamp}
                </span>
              </div>
            ))}
            {sending && (
              <div className="self-start px-3.5 py-2.5 rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Analyzing with AI...
              </div>
            )}
          </div>

          {chatError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger-container text-on-danger-container text-xs font-medium"
            >
              {chatError} — Valuation rules, maintenance breakdown, OCR document checks, and buyer report export continue working offline without AI.
            </div>
          )}

          {/* Input Bar */}
          <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Hindi, Hinglish ya English mein sawal puchein..."
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
            <button
              type="submit"
              disabled={sending || !questionInput.trim()}
              aria-label="Send question"
              className="min-h-[46px] px-4 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold text-sm inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
