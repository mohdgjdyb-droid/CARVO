import { useState } from 'react';
import { jsPDF } from 'jspdf';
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
  ReportExplanation,
  TabId,
  VehicleProfile,
} from '../types/carvo';
import { SafeImage } from './CarvoLogo';

interface ReportViewProps {
  vehicles: VehicleProfile[];
  activeVehicle: VehicleProfile | null;
  onSelectVehicle: (id: string) => void;
  onOpenManualEntry: () => void;
  onLoadDemoVehicles: () => void;
  onNavigate: (tab: TabId, focusAssistant?: boolean) => void;
}

function pdfInr(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-IN')}`;
}

export function ReportView({
  vehicles,
  activeVehicle,
  onSelectVehicle,
  onOpenManualEntry,
  onLoadDemoVehicles,
  onNavigate,
}: ReportViewProps) {
  const [copied, setCopied] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [explainLang, setExplainLang] = useState<'hinglish' | 'english'>('hinglish');
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState('');
  const [explanation, setExplanation] = useState<ReportExplanation | null>(null);

  if (!activeVehicle) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-headline text-[22px] sm:text-[28px] leading-[34px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Final Health Report
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            14-section used-car intelligence dossier & PDF export.
          </p>
        </div>

        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              No Saved Vehicle Reports Yet
            </h2>
            <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed max-w-2xl">
              Add a vehicle manually, scan an RC card in Check Docs, or inspect car photos to generate your complete 14-section buyer dossier, Hinglish AI summary, and downloadable PDF report.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onOpenManualEntry}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Enter Vehicle Details
            </button>
            <button
              type="button"
              onClick={() => onNavigate('intel')}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              Scan RC / Insurance Docs
            </button>
            <button
              type="button"
              onClick={onLoadDemoVehicles}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              Load Sample Showcase (DEMO)
            </button>
          </div>
        </section>
      </div>
    );
  }

  const metrics = calculateVehicleMetrics(activeVehicle);

  const resolvedSpecs =
    activeVehicle.specs ??
    lookupLocalIndianCarSpecs(
      activeVehicle.make,
      activeVehicle.model,
      activeVehicle.fuelType
    );
  const maintenance = calculateIndianMaintenanceSchedule(
    resolvedSpecs?.segment || 'Compact SUV',
    activeVehicle.fuelType,
    activeVehicle.odometerKm,
    metrics.totalRepairAndDamageInr,
    activeVehicle.repairQuotes || []
  );

  // Guarded Buyer Verdict: refuse definitive BUY / AVOID when critical documents/checks are missing
  const hasCriticalMissing = metrics.criticalMissingInfo.length > 0;
  const verdict = hasCriticalMissing
    ? {
        title: 'Verification Required',
        detail: `Do not make a final buy/avoid decision yet. ${metrics.criticalMissingInfo.length} critical item(s) still require verification: ${metrics.criticalMissingInfo.join(', ')}.`,
        tone: 'text-warning dark:text-amber-400',
      }
    : metrics.healthScore >= 83
      ? {
          title: 'Recommended Buy',
          detail: 'Strong inspection results and verified document profile with low immediate maintenance risk.',
          tone: 'text-success dark:text-emerald-400',
        }
      : metrics.healthScore >= 65
        ? {
            title: 'Buy With Negotiation',
            detail:
              'Structurally sound candidate with minor wear or repairs to factor into your offer.',
            tone: 'text-warning dark:text-amber-400',
          }
        : {
            title: 'Proceed With Caution',
            detail: 'Multiple red flags require an in-person workshop lift inspection first.',
            tone: 'text-danger dark:text-red-400',
          };

  const attentionItems = activeVehicle.checklist.filter((c) => c.status !== 'pass');
  const pendingChallans = metrics.challansAvailable
    ? activeVehicle.challans.filter((c) => c.status === 'Pending')
    : [];

  // SVG Radial Score Ring math
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - metrics.healthScore / 100);

  const provenanceLabel =
    activeVehicle.dataSource === 'verified'
      ? 'Verified Provider Data'
      : activeVehicle.dataSource === 'user_entered'
        ? 'User-Entered Specs · Scanned/Manual Docs'
        : 'DEMO — Sample Showcase Dataset';

  const handleExplainFullReport = async (targetLang = explainLang) => {
    setExplaining(true);
    setExplainError('');

    const dossier = [
      `Vehicle: ${activeVehicle.title} ${activeVehicle.variant} (${activeVehicle.registrationNumber})`,
      `Data Origin: ${provenanceLabel}`,
      `Year/Fuel/Trans/Km/Owners: ${activeVehicle.year}, ${activeVehicle.fuelType}, ${activeVehicle.transmission}, ${activeVehicle.odometerKm.toLocaleString('en-IN')} km, ${activeVehicle.ownersCount} owner(s) (-${metrics.ownerDeductionPct}% deduction), City: ${activeVehicle.city}`,
      resolvedSpecs
        ? `Specs: ${resolvedSpecs.engineCc}, ${resolvedSpecs.mileageKmpl}, ${resolvedSpecs.seating}-seater ${resolvedSpecs.bodyType}`
        : 'Specs: Not specified',
      metrics.docsAvailable
        ? `Documents (${activeVehicle.documents.dataStatus}): RC ${activeVehicle.documents.rcStatus}, Hypothecation/Loan: ${activeVehicle.documents.hypothecation}, Insurance: ${activeVehicle.documents.insuranceType} (${activeVehicle.documents.insuranceInsurer}, Expiry: ${activeVehicle.documents.insuranceValidUpto}), Pending Challans: ${formatInr(metrics.pendingChallansInr)}`
        : 'Documents: UNAVAILABLE (Buyer must scan RC/Insurance or check Parivahan portal)',
      `Health Score: ${metrics.healthScore}/100 (Mech: ${metrics.mechScore}/100, Docs: ${metrics.docScore ?? 'Unavailable'})`,
      attentionItems.length > 0
        ? `Checklist Flags: ${attentionItems.map((a) => `${a.label} (${formatInr(a.estimatedRepairInr)})`).join('; ')}`
        : 'Checklist Flags: None',
      activeVehicle.exteriorInspection
        ? `Exterior AI Inspection: ${activeVehicle.exteriorInspection.overallExteriorScore}/100, Total Repair ${formatInr(activeVehicle.exteriorInspection.totalEstimatedRepairInr)}, Findings: ${activeVehicle.exteriorInspection.findings.map((f) => `${f.angle} ${f.affectedPart} (${f.damageType}, ${f.severity}, ₹${f.estimatedCostInr})`).join('; ')}`
        : 'Exterior AI Inspection: Not scanned yet',
      `Maintenance Upcoming Estimate: Authorized ${formatInr(maintenance.totalAuthorizedInr)} vs Local ${formatInr(maintenance.totalLocalInr)}`,
      `Seller Asking Price: ${formatInr(activeVehicle.sellerAskingInr)} (${formatLakhs(activeVehicle.sellerAskingInr)})`,
      `CARVO Fair Market Range: ${formatInr(metrics.fairLowInr)} – ${formatInr(metrics.fairHighInr)}`,
      `CARVO Target Offer: ${formatInr(metrics.recommendedOfferInr)}`,
    ].join('\n');

    try {
      const res = await fetch('/api/explain-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleSummary: dossier,
          language: targetLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI report explanation.');
      }
      setExplanation({
        language: targetLang,
        verdictBadge: data.verdictBadge,
        verdictTone: data.verdictTone,
        headlineSummary: data.headlineSummary,
        hiddenRisks: Array.isArray(data.hiddenRisks) ? data.hiddenRisks : [],
        recommendedOfferInr: data.recommendedOfferInr,
        negotiationScript: data.negotiationScript,
      });
    } catch (err: unknown) {
      setExplainError(
        err instanceof Error ? err.message : 'Unable to reach AI report explainer.'
      );
    } finally {
      setExplaining(false);
    }
  };

  const handleCopySummary = async () => {
    const summaryText = [
      `CARVO Health Report — ${activeVehicle.title} ${activeVehicle.variant}`,
      `Data Source: ${provenanceLabel}`,
      `Registration: ${activeVehicle.registrationNumber} (${activeVehicle.city})`,
      `Health Score: ${metrics.healthScore}/100 (${verdict.title})`,
      `Seller Asking: ${formatLakhs(activeVehicle.sellerAskingInr)}`,
      `Fair Market Range: ${formatLakhs(metrics.fairLowInr)} – ${formatLakhs(metrics.fairHighInr)}`,
      `Recommended Offer: ${formatLakhs(metrics.recommendedOfferInr)}`,
      `Pending e-Challans: ${
        metrics.challansAvailable ? formatInr(metrics.pendingChallansInr) : 'Unavailable'
      }`,
      `Estimated Repairs & Bodywork: ${formatInr(metrics.totalRepairAndDamageInr)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - 80;
    let y = 48;

    const addLine = (text: string, bold = false, size = 10) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, maxWidth) as string[];
      for (const line of lines) {
        if (y > 780) {
          doc.addPage();
          y = 48;
        }
        doc.text(line, 40, y);
        y += size + 5;
      }
    };

    const addSection = (title: string, lines: string[]) => {
      y += 6;
      addLine(title, true, 11);
      for (const l of lines) {
        addLine(`• ${l}`, false, 9.5);
      }
    };

    addLine(`CARVO Used Car Buyer Intelligence Report`, true, 16);
    addLine(
      `${activeVehicle.title} ${activeVehicle.variant} | Reg: ${activeVehicle.registrationNumber} | City: ${activeVehicle.city}`,
      false,
      10
    );
    addLine(`Generated: ${new Date().toLocaleString('en-IN')} | Verdict: ${verdict.title}`, true, 10);

    addSection('1. Vehicle Overview', [
      `Provenance: ${metrics.provenance.identity} | Specs: ${metrics.provenance.specs}`,
      `Year/Fuel/Transmission: ${activeVehicle.year} / ${activeVehicle.fuelType} / ${activeVehicle.transmission}`,
      `Odometer: ${activeVehicle.odometerKm.toLocaleString('en-IN')} km`,
    ]);
    addSection('2. Registration & RC Status', [
      `Provenance: ${metrics.provenance.rc} | RC Status: ${activeVehicle.documents.rcStatus}`,
      `RTO: ${activeVehicle.documents.rtoLocation} | Reg Date: ${activeVehicle.documents.registrationDate}`,
      `Chassis Last 5: ${activeVehicle.documents.chassisLast5 || 'Not verified'} | Engine Last 5: ${activeVehicle.documents.engineLast5 || 'Not verified'}`,
    ]);
    addSection('3. Ownership Info', [
      `Provenance: ${metrics.provenance.ownership} | Owner Serial: ${activeVehicle.ownersCount} owner(s)`,
      `Owner Name: ${activeVehicle.documents.ownerName || 'Not provided / Masked for privacy'}`,
    ]);
    addSection('4. Loan / Hypothecation Status', [
      `Provenance: ${metrics.provenance.hypothecation}`,
      `Status: ${activeVehicle.documents.hypothecation}`,
      activeVehicle.documents.loanVerifiedIndependently
        ? 'Independently checked against Parivahan Vahan / Form 35.'
        : 'Loan / Finance Status Could Not Be Independently Verified.',
    ]);
    addSection('5. Insurance Summary', [
      `Provenance: ${metrics.provenance.insurance}`,
      `Policy: ${activeVehicle.documents.insuranceType} (${activeVehicle.documents.insuranceInsurer}) | Expiry: ${activeVehicle.documents.insuranceValidUpto}`,
    ]);
    addSection('6. Traffic e-Challan Status', [
      `Provenance: ${metrics.provenance.challans}`,
      metrics.challansAvailable
        ? `Pending Fines: ${pdfInr(metrics.pendingChallansInr)} across ${pendingChallans.length} challan(s).`
        : 'Challans Not Verified — Check Official eChallan Parivahan Portal.',
    ]);
    addSection(
      '7. Vehicle History & Document Inconsistencies',
      metrics.inconsistencies.length > 0
        ? metrics.inconsistencies
        : ['No document inconsistencies flagged across available records.']
    );
    addSection('8. Photo Inspection & Manual Damage Findings', [
      `Photo Audits Saved: ${activeVehicle.photoInspections.length} | Manual Tags: ${(activeVehicle.manualDamageTags || []).length}`,
      activeVehicle.exteriorInspection
        ? `4-Angle Scan Score: ${activeVehicle.exteriorInspection.overallExteriorScore}/100 | Repair Est: ${pdfInr(activeVehicle.exteriorInspection.totalEstimatedRepairInr)}`
        : 'Multi-angle AI scan not run.',
      'Limitation: Photo inspection covers visible surfaces only and never replaces an in-person mechanical inspection.',
    ]);
    addSection('9. Market Price Estimate', [
      `Provenance: ${metrics.provenance.valuation}${metrics.insufficientMarketData ? ' (Insufficient Comparable Market Data)' : ''}`,
      `Seller Asking: ${pdfInr(activeVehicle.sellerAskingInr)} | Indicative Fair Range: ${pdfInr(metrics.fairLowInr)} - ${pdfInr(metrics.fairHighInr)}`,
      `Recommended Counter-Offer: ${pdfInr(metrics.recommendedOfferInr)}`,
    ]);
    addSection('10. Repair & Maintenance Estimate', [
      `Immediate Damage / Checklist Allowance: ${pdfInr(metrics.totalRepairAndDamageInr)}`,
      `Upcoming Service: Parts ${pdfInr(maintenance.totalPartsInr)} + Labour ${pdfInr(maintenance.totalLabourInr)} = Local ${pdfInr(maintenance.totalLocalInr)} / Auth ${pdfInr(maintenance.totalAuthorizedInr)}`,
    ]);
    addSection(
      '11. Missing Information',
      metrics.criticalMissingInfo.length > 0
        ? metrics.criticalMissingInfo
        : ['All critical document categories populated; verify originals before transfer.']
    );
    addSection('12. Risk Assessment', [
      `Composite Health Score: ${metrics.healthScore}/100 (${metrics.statusLabel})`,
      `Mechanical Score: ${metrics.mechScore}/100 | RC & Legal Score: ${metrics.docScore !== null ? `${metrics.docScore}/100` : 'Unavailable'}`,
    ]);
    addSection('13. Recommended Professional Checks', [
      'Physical underbody lift & suspension bush inspection at an independent FNG or OEM service bay.',
      'OBD-II diagnostic fault scan & paint thickness gauge check across pillars and aprons.',
      'Seller live login on Parivahan Vahan / mParivahan + Bank Form 35 / NOC check before Form 29/30.',
    ]);
    addSection('14. Final Buying Considerations', [
      `Verdict: ${verdict.title}`,
      verdict.detail,
    ]);

    doc.save(`CARVO_Report_${activeVehicle.registrationNumber.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Bar + Saved Report Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-[22px] sm:text-[28px] leading-[34px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Final Health Report
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {provenanceLabel} · 14-section used-car intelligence dossier before you make an offer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {vehicles.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowCompare((s) => !s)}
              className="min-h-[42px] px-3.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                compare_arrows
              </span>
              <span>{showCompare ? 'Hide Compare' : `Compare (${vehicles.length})`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[42px] px-3.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {copied ? 'check' : 'content_copy'}
            </span>
            <span>{copied ? 'Copied Summary' : 'Copy Summary'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>Download PDF Report</span>
          </button>
        </div>
      </div>

      {/* Saved Reports Picker */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print">
        {vehicles.map((v) => {
          const m = calculateVehicleMetrics(v);
          const active = v.id === activeVehicle.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setExplanation(null);
                setExplainError('');
                onSelectVehicle(v.id);
              }}
              className={`px-3.5 py-2 rounded-xl border text-left whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/30 dark:bg-dark-primary-container/30'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
              }`}
            >
              <span className="block text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                {v.title}
              </span>
              <span className="block font-mono text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {v.registrationNumber} · {m.healthScore}/100
              </span>
            </button>
          );
        })}
      </div>

      {/* Multi-Vehicle Comparison Table */}
      {showCompare && vehicles.length >= 2 && (
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-3 overflow-x-auto">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Saved Vehicles Side-by-Side Comparison
            </h3>
            <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Click any vehicle above to inspect full details
            </span>
          </div>
          <table className="w-full text-left text-xs border-collapse min-w-[620px]">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <th className="py-2 pr-3 font-semibold">Metric</th>
                {vehicles.map((v) => (
                  <th key={v.id} className="py-2 px-3 font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {v.title} ({v.registrationNumber})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Health Score</td>
                {vehicles.map((v) => {
                  const m = calculateVehicleMetrics(v);
                  return (
                    <td key={v.id} className="py-2 px-3 font-mono font-bold">
                      {m.healthScore}/100 ({m.statusLabel})
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Seller Asking</td>
                {vehicles.map((v) => (
                  <td key={v.id} className="py-2 px-3 font-mono font-semibold">
                    {formatLakhs(v.sellerAskingInr)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Fair Valuation Range</td>
                {vehicles.map((v) => {
                  const m = calculateVehicleMetrics(v);
                  return (
                    <td key={v.id} className="py-2 px-3 font-mono">
                      {formatLakhs(m.fairLowInr)} – {formatLakhs(m.fairHighInr)}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Target Offer</td>
                {vehicles.map((v) => {
                  const m = calculateVehicleMetrics(v);
                  return (
                    <td key={v.id} className="py-2 px-3 font-mono font-semibold text-light-primary dark:text-dark-primary">
                      {formatLakhs(m.recommendedOfferInr)}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Odometer / Owners</td>
                {vehicles.map((v) => (
                  <td key={v.id} className="py-2 px-3 font-mono">
                    {v.odometerKm.toLocaleString('en-IN')} km · {v.ownersCount} Owner
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Loan & Insurance</td>
                {vehicles.map((v) => {
                  const m = calculateVehicleMetrics(v);
                  return (
                    <td key={v.id} className="py-2 px-3">
                      {m.provenance.hypothecation} / {v.documents.insuranceType}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2 pr-3 text-light-on-surface-variant dark:text-dark-on-surface-variant">Pending Challans</td>
                {vehicles.map((v) => {
                  const m = calculateVehicleMetrics(v);
                  return (
                    <td key={v.id} className="py-2 px-3 font-mono">
                      {m.challansAvailable ? formatInr(m.pendingChallansInr) : 'Not Verified'}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {/* Hero Verdict Card */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-5">
          {/* Score Gauge */}
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="8"
                className="stroke-light-surface-container dark:stroke-dark-surface-container"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className={
                  metrics.healthScore >= 83
                    ? 'stroke-success'
                    : metrics.healthScore >= 65
                      ? 'stroke-warning'
                      : 'stroke-danger'
                }
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {metrics.healthScore}
              </span>
              <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                / 100
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <span className={`text-xs font-bold uppercase tracking-wide ${verdict.tone}`}>
              {verdict.title}
            </span>
            <h2 className="font-headline text-[20px] sm:text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface mt-0.5">
              {activeVehicle.title} {activeVehicle.variant}
            </h2>
            <p className="font-mono text-xs font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {activeVehicle.registrationNumber} · {activeVehicle.odometerKm.toLocaleString('en-IN')}{' '}
              km · {activeVehicle.city}
            </p>
            <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2 leading-relaxed">
              {verdict.detail}
            </p>
          </div>
        </div>

        {/* Key Offer Box */}
        <div className="lg:col-span-5 bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-xl p-4 border border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-2 gap-4">
          <div>
            <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Seller Asking
            </span>
            <p className="font-mono text-lg font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
              {formatLakhs(activeVehicle.sellerAskingInr)}
            </p>
          </div>
          <div>
            <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Recommended Offer
            </span>
            <p className="font-mono text-lg font-bold tabular-nums text-light-primary dark:text-dark-primary mt-0.5">
              {formatLakhs(metrics.recommendedOfferInr)}
            </p>
          </div>
          <div>
            <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              RC & Legal Score
            </span>
            <p className="font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
              {metrics.docScore !== null ? `${metrics.docScore}/100` : 'Unavailable'}
            </p>
          </div>
          <div>
            <span className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Mechanical Score
            </span>
            <p className="font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface mt-0.5">
              {metrics.mechScore}/100
            </p>
          </div>
        </div>
      </section>

      {/* "Puri Report Samjhein" — AI Buyer Verdict & Simple Explanation */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                auto_awesome
              </span>
              Puri Report Samjhein (AI Buyer Verdict)
            </h3>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Get a clear non-technical Hinglish or English summary of hidden risks and target offer price.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-0.5 bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <button
                type="button"
                onClick={() => {
                  setExplainLang('hinglish');
                  if (explanation) handleExplainFullReport('hinglish');
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  explainLang === 'hinglish'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Hinglish / Hindi
              </button>
              <button
                type="button"
                onClick={() => {
                  setExplainLang('english');
                  if (explanation) handleExplainFullReport('english');
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  explainLang === 'english'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleExplainFullReport(explainLang)}
              disabled={explaining}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {explaining ? 'progress_activity' : 'psychology'}
              </span>
              <span>{explaining ? 'Analyzing with AI...' : 'Explain Full Report'}</span>
            </button>
          </div>
        </div>

        {explainError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-danger-container text-on-danger-container text-xs font-medium"
          >
            {explainError}
          </div>
        )}

        {explanation && (
          <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span
                className={`px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wide ${
                  explanation.verdictTone === 'green'
                    ? 'bg-success-container text-on-success-container'
                    : explanation.verdictTone === 'red'
                      ? 'bg-danger-container text-on-danger-container'
                      : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {explanation.verdictBadge}
              </span>
              <span className="font-mono text-sm font-bold text-light-primary dark:text-dark-primary">
                Target Offer: {formatInr(explanation.recommendedOfferInr)}
              </span>
            </div>

            <p className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface leading-relaxed">
              {explanation.headlineSummary}
            </p>

            {explanation.hiddenRisks.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
                  Key Things to Watch Out For:
                </p>
                <ul className="flex flex-col gap-1.5 text-sm text-light-on-surface dark:text-dark-on-surface">
                  {explanation.hiddenRisks.map((risk, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span
                        className="material-symbols-outlined text-[16px] text-warning dark:text-amber-400 mt-0.5 shrink-0"
                        aria-hidden="true"
                      >
                        warning
                      </span>
                      <span>{risk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="p-3 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface">
              <span className="font-semibold text-light-primary dark:text-dark-primary block mb-1">
                Negotiation Script:
              </span>
              {explanation.negotiationScript}
            </div>
          </div>
        )}
      </section>

      {/* Deductions + Playbook Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Pending Costs & Issues */}
        <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Items Factored Into Offer
            </h3>
            <span className="font-mono text-sm font-bold tabular-nums text-warning dark:text-amber-400">
              Total {formatInr(metrics.totalDeductionsInr)}
            </span>
          </div>

          {!metrics.docsAvailable && (
            <p className="text-xs bg-warning-container/60 dark:bg-amber-950/40 p-3 rounded-xl text-on-warning-container dark:text-amber-200">
              RTO RC, insurance, e-challan, and OEM service records are unavailable for this vehicle. Verify original documents and Parivahan status before paying a booking deposit.
            </p>
          )}

          {attentionItems.length === 0 &&
          pendingChallans.length === 0 &&
          !activeVehicle.exteriorInspection ? (
            <p className="text-sm text-success dark:text-emerald-400 font-medium py-3">
              Zero pending challans or repair deductions flagged on available checks.
            </p>
          ) : (
            <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {pendingChallans.map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                      Pending e-Challan · {c.violation}
                    </p>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {c.date} · {c.location}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-warning dark:text-amber-400 shrink-0">
                    {formatInr(c.amountInr)}
                  </span>
                </div>
              ))}

              {activeVehicle.exteriorInspection &&
                activeVehicle.exteriorInspection.totalEstimatedRepairInr > 0 && (
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        AI 4-Angle Exterior Scan ({activeVehicle.exteriorInspection.overallExteriorScore}/100)
                      </p>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {activeVehicle.exteriorInspection.summary}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-warning dark:text-amber-400 shrink-0">
                      {formatInr(activeVehicle.exteriorInspection.totalEstimatedRepairInr)}
                    </span>
                  </div>
                )}

              {attentionItems.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {item.category} · {item.label}
                    </p>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.note}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-warning dark:text-amber-400 shrink-0">
                    {formatInr(item.estimatedRepairInr)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeVehicle.photoInspections.length > 0 && (
            <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <h4 className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3">
                Saved Visual Photo Audits ({activeVehicle.photoInspections.length})
              </h4>
              <div className="flex flex-col gap-3">
                {activeVehicle.photoInspections.map((pi) => (
                  <div
                    key={pi.id}
                    className="flex items-start gap-3 p-3 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low"
                  >
                    <SafeImage
                      src={pi.imageUrl}
                      alt={pi.detectedPart}
                      className="w-16 h-14 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                          {pi.detectedPart}
                        </p>
                        <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                          {pi.conditionScore}/100
                        </span>
                      </div>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        {pi.summary}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Negotiation Playbook */}
        <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            Buyer Negotiation Playbook
          </h3>

          <ol className="flex flex-col gap-3 text-sm text-light-on-surface dark:text-dark-on-surface">
            <li className="flex gap-2.5">
              <span className="font-mono font-bold text-light-primary dark:text-dark-primary">
                01.
              </span>
              <span>
                Open at{' '}
                <strong className="font-mono tabular-nums">
                  {formatLakhs(metrics.recommendedOfferInr)}
                </strong>{' '}
                citing estimated fair value ({formatLakhs(metrics.fairLowInr)}–
                {formatLakhs(metrics.fairHighInr)}).
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono font-bold text-light-primary dark:text-dark-primary">
                02.
              </span>
              <span>
                {metrics.challansAvailable
                  ? `Request seller to clear ${formatInr(metrics.pendingChallansInr)} in pending traffic e-challans prior to RC transfer Form 29/30 signing.`
                  : 'Ask seller to open the live mParivahan app to confirm zero pending e-challans and active insurance before Form 29/30 signing.'}
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono font-bold text-light-primary dark:text-dark-primary">
                03.
              </span>
              <span>
                Factor{' '}
                <strong className="font-mono tabular-nums">
                  {formatInr(metrics.totalRepairAndDamageInr)}
                </strong>{' '}
                for visible wear & bodywork, plus ~{formatInr(maintenance.totalLocalInr)} upcoming local-workshop service, and confirm engine health with a physical mechanic.
              </span>
            </li>
          </ol>

          <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2 no-print">
            <button
              type="button"
              onClick={() => onNavigate('price', true)}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                smart_toy
              </span>
              <span>Draft Offer With AI Expert</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inspect')}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              Update Checklist Items
            </button>
          </div>
        </section>
      </div>

      {/* 14-Section Complete Buyer Intelligence Dossier */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              14-Section Buyer Intelligence Dossier
            </h3>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Field-level provenance, missing-item guardrails & independent inspection checks.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hasCriticalMissing ? 'Status: Verification Required' : 'Status: Core Docs Populated'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            {
              num: '01',
              title: 'Vehicle Overview',
              status: metrics.provenance.identity,
              body: `${activeVehicle.title} ${activeVehicle.variant} · ${activeVehicle.fuelType} · ${activeVehicle.transmission} · ${activeVehicle.odometerKm.toLocaleString('en-IN')} km · ${activeVehicle.city}. Specs (${metrics.provenance.specs}): ${resolvedSpecs?.engineCc || 'Unavailable'}, ${resolvedSpecs?.mileageKmpl || 'Unavailable'}.`,
            },
            {
              num: '02',
              title: 'Registration & RC',
              status: metrics.provenance.rc,
              body: `RC: ${activeVehicle.documents.rcStatus} · RTO: ${activeVehicle.documents.rtoLocation} · Reg Date: ${activeVehicle.documents.registrationDate} · Chassis/Engine Last 5: ${activeVehicle.documents.chassisLast5 || 'N/A'} / ${activeVehicle.documents.engineLast5 || 'N/A'}.`,
            },
            {
              num: '03',
              title: 'Ownership Information',
              status: metrics.provenance.ownership,
              body: `Owner Serial: ${activeVehicle.ownersCount} owner(s) (−${metrics.ownerDeductionPct}% resale adjustment) · Recorded Owner: ${activeVehicle.documents.ownerName || 'Protected / Not supplied'}.`,
            },
            {
              num: '04',
              title: 'Loan / Hypothecation',
              status: metrics.provenance.hypothecation,
              body: activeVehicle.documents.loanVerifiedIndependently
                ? `Hypothecation: ${activeVehicle.documents.hypothecation} (Marked verified via Parivahan / Bank Form 35).`
                : `Hypothecation: ${activeVehicle.documents.hypothecation}. Loan / Finance Status Could Not Be Independently Verified.`,
            },
            {
              num: '05',
              title: 'Insurance Policy',
              status: metrics.provenance.insurance,
              body: `Type: ${activeVehicle.documents.insuranceType} · Insurer: ${activeVehicle.documents.insuranceInsurer} · Valid Upto: ${activeVehicle.documents.insuranceValidUpto}.`,
            },
            {
              num: '06',
              title: 'Traffic e-Challans',
              status: metrics.provenance.challans,
              body: metrics.challansAvailable
                ? `${pendingChallans.length} pending challan(s) totaling ${formatInr(metrics.pendingChallansInr)}.`
                : 'Challans Not Verified — Check official eChallan Parivahan portal before transfer.',
            },
            {
              num: '07',
              title: 'History & Inconsistencies',
              status: metrics.provenance.serviceHistory,
              body:
                metrics.inconsistencies.length > 0
                  ? metrics.inconsistencies.join(' ')
                  : `${activeVehicle.serviceHistory.length} service record(s) logged with no document conflicts detected.`,
            },
            {
              num: '08',
              title: 'Photo & Manual Inspection',
              status: (activeVehicle.photoInspections.length > 0 || activeVehicle.exteriorInspection
                ? 'AI ESTIMATED'
                : (activeVehicle.manualDamageTags || []).length > 0
                  ? 'USER ENTERED'
                  : 'NOT AVAILABLE'),
              body: `${activeVehicle.photoInspections.length} photo audit(s), ${(activeVehicle.manualDamageTags || []).length} manual damage tag(s), 4-angle scan ${activeVehicle.exteriorInspection ? `${activeVehicle.exteriorInspection.overallExteriorScore}/100` : 'not run'}. Visible surfaces only.`,
            },
            {
              num: '09',
              title: 'Market Price Estimate',
              status: metrics.provenance.valuation,
              body: `Asking ${formatLakhs(activeVehicle.sellerAskingInr)} vs indicative fair range ${formatLakhs(metrics.fairLowInr)}–${formatLakhs(metrics.fairHighInr)} (Target offer ${formatLakhs(metrics.recommendedOfferInr)}).${metrics.insufficientMarketData ? ' Insufficient Comparable Market Data — add 2+ city listings.' : ''}`,
            },
            {
              num: '10',
              title: 'Repair & Maintenance Estimate',
              status: (activeVehicle.repairQuotes || []).length > 0 ? 'USER ENTERED' : 'AI ESTIMATED',
              body: `Immediate repair allowance ${formatInr(metrics.totalRepairAndDamageInr)}. Upcoming service: Parts ${formatInr(maintenance.totalPartsInr)} + Labour ${formatInr(maintenance.totalLabourInr)} (Local ${formatInr(maintenance.totalLocalInr)} / Auth ${formatInr(maintenance.totalAuthorizedInr)}).`,
            },
            {
              num: '11',
              title: 'Missing Information',
              status: hasCriticalMissing ? 'VERIFICATION REQUIRED' : 'VERIFIED',
              body:
                metrics.criticalMissingInfo.length > 0
                  ? `Missing or unverified: ${metrics.criticalMissingInfo.join(', ')}.`
                  : 'No missing critical document categories.',
            },
            {
              num: '12',
              title: 'Risk Assessment',
              status: hasCriticalMissing ? 'VERIFICATION REQUIRED' : 'AI ESTIMATED',
              body: `Composite Score ${metrics.healthScore}/100 (${metrics.statusLabel}) · Mechanical ${metrics.mechScore}/100 · RC & Legal ${metrics.docScore !== null ? `${metrics.docScore}/100` : 'Unavailable'}.`,
            },
            {
              num: '13',
              title: 'Recommended Professional Checks',
              status: 'VERIFICATION REQUIRED',
              body: 'Physical underbody lift check, OBD-II fault scan, paint-thickness reading on A/B/C pillars, cold-start smoke test, and live seller Parivahan/NOC verification.',
            },
            {
              num: '14',
              title: 'Final Buying Considerations',
              status: hasCriticalMissing ? 'VERIFICATION REQUIRED' : metrics.provenance.valuation,
              body: `${verdict.title}: ${verdict.detail}`,
            },
          ].map((sec) => (
            <div
              key={sec.num}
              className="p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {sec.num}. {sec.title}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  {sec.status}
                </span>
              </div>
              <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                {sec.body}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
