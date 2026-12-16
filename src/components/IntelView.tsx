import { useRef, useState, type ChangeEvent } from 'react';
import { calculateVehicleMetrics, formatInr } from '../data/vehicles';
import type {
  ScannedChallanFields,
  ScannedInsuranceFields,
  ScannedRcFields,
  ServiceRecord,
  TabId,
  VehicleProfile,
} from '../types/carvo';
import { runOfflineOcrFallback } from '../utils/documentOcrFallback';
import {
  ScannedChallanSchema,
  ScannedInsuranceSchema,
  ScannedRcSchema,
  validateExtractedDocument,
} from '../utils/documentSchemas';
import { SafeImage } from './CarvoLogo';

interface IntelViewProps {
  vehicles: VehicleProfile[];
  activeVehicle: VehicleProfile | null;
  onSelectVehicle: (id: string) => void;
  onToggleChallanStatus: (vehicleId: string, challanId: string) => void;
  onApplyScannedRc: (vehicleId: string, fields: ScannedRcFields) => void;
  onCreateVehicleFromRc: (fields: ScannedRcFields) => string;
  onApplyScannedInsurance: (
    vehicleId: string,
    fields: ScannedInsuranceFields
  ) => void;
  onApplyScannedChallan: (
    vehicleId: string,
    fields: ScannedChallanFields
  ) => void;
  onConfirmLoanVerification: (vehicleId: string, verified: boolean, note?: string) => void;
  onAddServiceRecord: (vehicleId: string, record: Omit<ServiceRecord, 'id'>) => void;
  onOpenManualEntry: (prefillPlate?: string) => void;
  onNavigate: (tab: TabId) => void;
}

const GOV_PORTALS = [
  {
    id: 'rc',
    label: 'Live RC & Hypothecation Check',
    url: 'https://vahan.parivahan.gov.in/nrservices/faces/user/citizen/citizenlogin.xhtml',
    icon: 'directions_car',
  },
  {
    id: 'challan',
    label: 'Live Pending e-Challan Check',
    url: 'https://echallan.parivahan.gov.in/index/accused-challan',
    icon: 'receipt_long',
  },
  {
    id: 'insurance',
    label: 'Live Insurance Check',
    url: 'https://vseva.iib.gov.in/',
    icon: 'verified_user',
  },
];

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read file.'));
    };
    reader.onerror = () => reject(new Error('File read error.'));
    reader.readAsDataURL(file);
  });
}

export function IntelView({
  vehicles,
  activeVehicle,
  onSelectVehicle,
  onToggleChallanStatus,
  onApplyScannedRc,
  onCreateVehicleFromRc,
  onApplyScannedInsurance,
  onApplyScannedChallan,
  onConfirmLoanVerification,
  onAddServiceRecord,
  onOpenManualEntry,
  onNavigate,
}: IntelViewProps) {
  const docInputRef = useRef<HTMLInputElement>(null);

  const [challanFilter, setChallanFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [rechecking, setRechecking] = useState(false);
  const [recheckMessage, setRecheckMessage] = useState('');
  const [recheckTone, setRecheckTone] = useState<'info' | 'error'>('info');
  const [portalToast, setPortalToast] = useState('');

  // Document Scanner State (in-memory only)
  const [scanTab, setScanTab] = useState<'rc' | 'insurance' | 'challan'>('rc');
  const [scanningDoc, setScanningDoc] = useState(false);
  const [scanNotice, setScanNotice] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanWarnings, setScanWarnings] = useState<string[]>([]);
  const [rcConfirmed, setRcConfirmed] = useState(false);

  // User service invoice entry state
  const [srvDate, setSrvDate] = useState('');
  const [srvKm, setSrvKm] = useState('');
  const [srvCenter, setSrvCenter] = useState('');
  const [srvWork, setSrvWork] = useState('');
  const [srvCost, setSrvCost] = useState('');

  const [rcDraft, setRcDraft] = useState<ScannedRcFields>({
    registrationNumber: activeVehicle?.registrationNumber ?? '',
    ownerName: activeVehicle?.documents.ownerName || '',
    ownerSerial: activeVehicle ? String(activeVehicle.ownersCount) : '1',
    makerModel: activeVehicle ? `${activeVehicle.make} ${activeVehicle.model}`.trim() : '',
    registrationYear: activeVehicle ? String(activeVehicle.year) : '',
    fuelType: activeVehicle?.fuelType ?? '',
    chassisLast5: activeVehicle?.documents.chassisLast5 || '',
    engineLast5: activeVehicle?.documents.engineLast5 || '',
    financerHypothecation: activeVehicle?.documents.hypothecation ?? '',
  });

  const [insDraft, setInsDraft] = useState<ScannedInsuranceFields>({
    insurerName:
      !activeVehicle || activeVehicle.documents.insuranceInsurer === 'Unavailable'
        ? ''
        : activeVehicle.documents.insuranceInsurer,
    policyNumber: activeVehicle?.documents.insurancePolicyNumber || '',
    policyType:
      !activeVehicle || activeVehicle.documents.insuranceType === 'Unavailable'
        ? ''
        : activeVehicle.documents.insuranceType,
    expiryDate:
      !activeVehicle || activeVehicle.documents.insuranceValidUpto === 'Unavailable'
        ? ''
        : activeVehicle.documents.insuranceValidUpto,
  });

  const [challanDraft, setChallanDraft] = useState<ScannedChallanFields>({
    challanNumber: '',
    date: '',
    offense: '',
    fineAmountInr: 0,
    status: 'Pending',
  });

  // Sync drafts when switching vehicles
  const syncDraftsForVehicle = (v: VehicleProfile) => {
    setRcDraft({
      registrationNumber: v.registrationNumber,
      ownerName: v.documents.ownerName || '',
      ownerSerial: String(v.ownersCount),
      makerModel: `${v.make} ${v.model}`.trim(),
      registrationYear: String(v.year),
      fuelType: v.fuelType,
      chassisLast5: v.documents.chassisLast5 || '',
      engineLast5: v.documents.engineLast5 || '',
      financerHypothecation: v.documents.hypothecation,
    });
    setInsDraft({
      insurerName:
        v.documents.insuranceInsurer === 'Unavailable'
          ? ''
          : v.documents.insuranceInsurer,
      policyNumber: v.documents.insurancePolicyNumber || '',
      policyType:
        v.documents.insuranceType === 'Unavailable'
          ? ''
          : v.documents.insuranceType,
      expiryDate:
        v.documents.insuranceValidUpto === 'Unavailable'
          ? ''
          : v.documents.insuranceValidUpto,
    });
    setChallanDraft({
      challanNumber: '',
      date: '',
      offense: '',
      fineAmountInr: 0,
      status: 'Pending',
    });
    setScanNotice('');
    setScanError('');
  };

  const metrics = activeVehicle ? calculateVehicleMetrics(activeVehicle) : null;

  const filteredChallans = activeVehicle
    ? activeVehicle.challans.filter((c) => {
        if (challanFilter === 'pending') return c.status === 'Pending';
        if (challanFilter === 'paid') return c.status === 'Paid';
        return true;
      })
    : [];

  const copyPlateWithFallback = async (text: string): Promise<boolean> => {
    if (!text) return false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback for restricted iframe permissions
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handlePortalClick = async (portalLabel: string) => {
    const regToCopy =
      rcDraft.registrationNumber.trim() || activeVehicle?.registrationNumber || '';
    if (!regToCopy) {
      setPortalToast(`Opening ${portalLabel} — enter or scan a Registration Number above to auto-copy.`);
      setTimeout(() => setPortalToast(''), 4000);
      return;
    }
    const copiedOk = await copyPlateWithFallback(regToCopy);
    setPortalToast(
      copiedOk
        ? `RC Number copied! (${regToCopy}) — Paste on ${portalLabel}.`
        : `Opening ${portalLabel} for ${regToCopy}.`
    );
    setTimeout(() => setPortalToast(''), 4000);
  };

  const handleDocumentUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setScanError('Please upload a JPEG, PNG, WebP image or a PDF document.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setScanError('File exceeds 10 MB limit. Upload a smaller image or PDF.');
      return;
    }

    setScanningDoc(true);
    setScanError('');
    setScanNotice('');
    setScanWarnings([]);
    setRcConfirmed(false);

    try {
      const base64 = await fileToBase64(file);
      const res = await fetch('/api/scan-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType: scanTab,
          fileBase64: base64,
          mimeType: file.type,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini document scan failed.');
      }

      if (scanTab === 'rc') {
        const extracted: ScannedRcFields = {
          registrationNumber: data.registrationNumber || rcDraft.registrationNumber,
          ownerName: data.ownerName || '',
          ownerSerial: data.ownerSerial || '1',
          makerModel: data.makerModel || '',
          registrationYear: data.registrationYear || '',
          fuelType: data.fuelType || '',
          chassisLast5: data.chassisLast5 || '',
          engineLast5: data.engineLast5 || '',
          financerHypothecation: data.financerHypothecation || '',
          extractionSource: 'gemini_vision',
        };
        const check = validateExtractedDocument(ScannedRcSchema, extracted);
        setScanWarnings(check.warnings);
        setRcDraft(extracted);
        setScanNotice(
          'RC details extracted via Gemini Vision (DOCUMENT EXTRACTED — not government verification). Review, edit, and click "Confirm & Save RC".'
        );
      } else if (scanTab === 'insurance') {
        const extracted: ScannedInsuranceFields = {
          insurerName: data.insurerName || '',
          policyNumber: data.policyNumber || '',
          policyType: data.policyType || '',
          expiryDate: data.expiryDate || '',
          extractionSource: 'gemini_vision',
        };
        const check = validateExtractedDocument(ScannedInsuranceSchema, extracted);
        setScanWarnings(check.warnings);
        setInsDraft(extracted);
        if (activeVehicle) {
          onApplyScannedInsurance(activeVehicle.id, extracted);
          setScanNotice('Insurance policy extracted with Gemini Vision. Review or edit below.');
        } else {
          setScanNotice(
            'Insurance policy extracted! Save an RC or add vehicle details manually to attach this policy.'
          );
        }
      } else {
        const extracted: ScannedChallanFields = {
          challanNumber: data.challanNumber || '',
          date: data.date || '',
          offense: data.offense || '',
          fineAmountInr: Number(data.fineAmountInr) || 0,
          status:
            data.status === 'Paid' || data.status === 'Pending'
              ? data.status
              : 'Pending',
          extractionSource: 'gemini_vision',
        };
        const check = validateExtractedDocument(ScannedChallanSchema, extracted);
        setScanWarnings(check.warnings);
        setChallanDraft(extracted);
        if (activeVehicle) {
          onApplyScannedChallan(activeVehicle.id, extracted);
          setScanNotice('e-Challan details extracted with Gemini Vision and added below.');
        } else {
          setScanNotice(
            'e-Challan extracted! Save an RC or add vehicle details manually to attach it to a vehicle.'
          );
        }
      }
    } catch (apiErr: unknown) {
      // Automatic offline fallback using PDF.js + Tesseract.js
      try {
        setScanNotice(
          file.type === 'application/pdf'
            ? 'AI unavailable — running offline PDF.js + OCR extraction...'
            : 'AI unavailable — running offline Tesseract OCR...'
        );
        const ocr = await runOfflineOcrFallback(file, scanTab);
        if (ocr.docType === 'rc') {
          const check = validateExtractedDocument(ScannedRcSchema, ocr.data);
          setScanWarnings(check.warnings);
          setRcDraft(ocr.data);
          setScanNotice(
            'RC text extracted offline (DOCUMENT EXTRACTED — not government verification). Review, edit any blurred fields, and click "Confirm & Save RC".'
          );
        } else if (ocr.docType === 'insurance') {
          const check = validateExtractedDocument(ScannedInsuranceSchema, ocr.data);
          setScanWarnings(check.warnings);
          setInsDraft(ocr.data);
          if (activeVehicle) {
            onApplyScannedInsurance(activeVehicle.id, ocr.data);
            setScanNotice('Insurance fields extracted offline. Review and confirm below.');
          } else {
            setScanNotice(
              'Insurance fields extracted offline! Save an RC or add vehicle details to attach this policy.'
            );
          }
        } else {
          const check = validateExtractedDocument(ScannedChallanSchema, ocr.data);
          setScanWarnings(check.warnings);
          setChallanDraft(ocr.data);
          if (activeVehicle) {
            onApplyScannedChallan(activeVehicle.id, ocr.data);
            setScanNotice('e-Challan details extracted offline and added to ledger.');
          } else {
            setScanNotice(
              'e-Challan extracted offline! Save an RC or add vehicle details to attach it.'
            );
          }
        }
        setScanError('');
      } catch {
        setScanNotice('');
        setScanError(
          apiErr instanceof Error
            ? `${apiErr.message} (Offline extraction could not parse readable text—enter fields manually below.)`
            : 'Document scan failed in both AI and offline OCR modes. Enter details manually below.'
        );
      }
    } finally {
      setScanningDoc(false);
    }
  };

  const handleRecheckDocs = async () => {
    if (!activeVehicle) return;
    setRechecking(true);
    setRecheckMessage('');
    try {
      const res = await fetch('/api/vehicle-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationNumber: activeVehicle.registrationNumber }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRecheckTone('error');
        setRecheckMessage(data.message || data.error || 'Registration check failed.');
      } else {
        setRecheckTone('info');
        setRecheckMessage(
          activeVehicle.dataSource === 'demo'
            ? `No paid VAHAN gateway configured — use the Official Portal buttons below to verify ${activeVehicle.registrationNumber} on Parivahan & IIB for free.`
            : data.message
        );
      }
    } catch {
      setRecheckTone('error');
      setRecheckMessage('Could not reach the CARVO lookup service.');
    } finally {
      setRechecking(false);
    }
  };

  const provenanceLabel = !activeVehicle
    ? 'Document & Portal Workspace'
    : activeVehicle.dataSource === 'verified'
      ? 'Verified Provider Data'
      : activeVehicle.dataSource === 'user_entered'
        ? 'User-Entered / Scanned Specs'
        : 'DEMO — Sample Showcase Dataset';

  return (
    <div className="flex flex-col gap-6">
      {/* Top Vehicle Switcher & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-[22px] sm:text-[28px] leading-[34px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Vehicle Intelligence & Docs
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {provenanceLabel} · Scan RC/Insurance/Challans with AI or verify free on official portals.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {vehicles.map((v) => {
            const active = v.id === activeVehicle?.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onSelectVehicle(v.id);
                  syncDraftsForVehicle(v);
                  setRecheckMessage('');
                }}
                className={`px-3 py-2 rounded-lg text-xs font-mono font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                    : 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                }`}
              >
                {v.registrationNumber}
              </button>
            );
          })}
          {vehicles.length === 0 && (
            <button
              type="button"
              onClick={() => onOpenManualEntry(rcDraft.registrationNumber)}
              className="px-3.5 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold cursor-pointer shrink-0"
            >
              + Enter Vehicle Details
            </button>
          )}
        </div>
      </div>

      {/* Vehicle Banner */}
      {!activeVehicle ? (
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              No Active Vehicle Selected
            </h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Scan an RC document below and click &quot;Confirm &amp; Save RC&quot; to create a vehicle dossier automatically, or enter details manually.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenManualEntry(rcDraft.registrationNumber)}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer shrink-0"
          >
            Enter Vehicle Details
          </button>
        </section>
      ) : (
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <SafeImage
              src={activeVehicle.imageUrl}
              alt={activeVehicle.title}
              className="w-24 h-20 sm:w-28 sm:h-20 rounded-xl object-cover shrink-0"
              fallbackLabel={activeVehicle.make}
            />
            <div className="min-w-0">
              <h2 className="font-headline text-[18px] sm:text-[22px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {activeVehicle.title} {activeVehicle.variant}
              </h2>
              <p className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {activeVehicle.registrationNumber} · {activeVehicle.fuelType} ·{' '}
                {activeVehicle.transmission} · {activeVehicle.odometerKm.toLocaleString('en-IN')} km
              </p>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                {activeVehicle.ownersCount === 1
                  ? '1st Owner'
                  : activeVehicle.ownersCount === 2
                    ? '2nd Owner'
                    : `${activeVehicle.ownersCount}rd+ Owner`}{' '}
                · {activeVehicle.documents.rtoLocation} · {provenanceLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRecheckDocs}
              disabled={rechecking}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                sync
              </span>
              <span>{rechecking ? 'Checking...' : 'Check RTO Status'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inspect')}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold hover:opacity-95 transition-opacity inline-flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                photo_camera
              </span>
              <span>Run AI Inspection</span>
            </button>
          </div>
        </section>
      )}

      {recheckMessage && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2 ${
            recheckTone === 'error'
              ? 'bg-danger-container text-on-danger-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {recheckTone === 'error' ? 'error' : 'info'}
          </span>
          <span>{recheckMessage}</span>
        </div>
      )}

      {/* Official Government Portal Smart Copy & Open Strip */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Official Government Verification Portals (Free & Legal)
            </h3>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {(rcDraft.registrationNumber || activeVehicle?.registrationNumber)
                ? (
                  <>
                    Clicking any button copies{' '}
                    <span className="font-mono font-semibold">
                      {rcDraft.registrationNumber || activeVehicle?.registrationNumber}
                    </span>{' '}
                    to your clipboard and opens the official Parivahan / IIB portal.
                  </>
                )
                : 'Enter or scan a Registration Number below so it auto-copies when opening an official Parivahan / IIB portal.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {GOV_PORTALS.map((portal) => (
            <a
              key={portal.id}
              href={portal.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handlePortalClick(portal.label)}
              className="min-h-[46px] px-3.5 py-2.5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-light-on-surface dark:text-dark-on-surface transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0"
                  aria-hidden="true"
                >
                  {portal.icon}
                </span>
                <span className="truncate">{portal.label}</span>
              </span>
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                open_in_new
              </span>
            </a>
          ))}
        </div>

        {portalToast && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-xl bg-success-container text-on-success-container text-xs font-semibold flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              content_copy
            </span>
            <span>{portalToast}</span>
          </div>
        )}
      </section>

      {/* AI Document Scanner (RC, Insurance, e-Challan) + Offline Tesseract OCR */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Document Scanner (Gemini Vision + Offline OCR)
            </h3>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Upload RC, Insurance Policy, or e-Challan receipt (photo or PDF). Files stay strictly in memory.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-light-surface-container dark:bg-dark-surface-container rounded-lg">
              {(
                [
                  { id: 'rc', label: 'RC Card' },
                  { id: 'insurance', label: 'Insurance' },
                  { id: 'challan', label: 'e-Challan' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setScanTab(tab.id);
                    setScanError('');
                    setScanNotice('');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    scanTab === tab.id
                      ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => docInputRef.current?.click()}
              disabled={scanningDoc}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                document_scanner
              </span>
              <span>{scanningDoc ? 'Analyzing with AI...' : 'Scan File / Camera'}</span>
            </button>
            <input
              ref={docInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={handleDocumentUpload}
              className="hidden"
            />
          </div>
        </div>

        {scanNotice && (
          <div
            role="status"
            className="px-3.5 py-2.5 rounded-xl bg-success-container text-on-success-container text-xs font-medium"
          >
            {scanNotice}
          </div>
        )}

        {scanError && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-xl bg-danger-container text-on-danger-container text-xs font-medium"
          >
            {scanError}
          </div>
        )}

        {scanWarnings.length > 0 && (
          <div className="px-3.5 py-2.5 rounded-xl bg-warning-container/60 text-on-warning-container text-xs font-medium">
            <span className="font-semibold block mb-1">Validation Checks (Editable Below):</span>
            {scanWarnings.map((w, idx) => (
              <span key={idx} className="block">• {w}</span>
            ))}
          </div>
        )}

        {/* Editable Extracted Forms */}
        {scanTab === 'rc' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Registration Number
              </span>
              <input
                type="text"
                value={rcDraft.registrationNumber}
                onChange={(e) =>
                  setRcDraft({ ...rcDraft, registrationNumber: e.target.value.toUpperCase() })
                }
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs uppercase text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Owner Name (On RC)
              </span>
              <input
                type="text"
                value={rcDraft.ownerName}
                onChange={(e) => setRcDraft({ ...rcDraft, ownerName: e.target.value })}
                placeholder="Extracted from RC"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Owner Serial (1st / 2nd / 3rd)
              </span>
              <input
                type="text"
                value={rcDraft.ownerSerial}
                onChange={(e) => setRcDraft({ ...rcDraft, ownerSerial: e.target.value })}
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Maker / Model
              </span>
              <input
                type="text"
                value={rcDraft.makerModel}
                onChange={(e) => setRcDraft({ ...rcDraft, makerModel: e.target.value })}
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Registration Year
              </span>
              <input
                type="text"
                value={rcDraft.registrationYear}
                onChange={(e) => setRcDraft({ ...rcDraft, registrationYear: e.target.value })}
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Fuel Type
              </span>
              <input
                type="text"
                value={rcDraft.fuelType}
                onChange={(e) => setRcDraft({ ...rcDraft, fuelType: e.target.value })}
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chassis Last 5 Digits
              </span>
              <input
                type="text"
                maxLength={5}
                value={rcDraft.chassisLast5}
                onChange={(e) =>
                  setRcDraft({ ...rcDraft, chassisLast5: e.target.value.toUpperCase() })
                }
                placeholder="e.g. 84921"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs uppercase text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Engine Last 5 Digits
              </span>
              <input
                type="text"
                maxLength={5}
                value={rcDraft.engineLast5}
                onChange={(e) =>
                  setRcDraft({ ...rcDraft, engineLast5: e.target.value.toUpperCase() })
                }
                placeholder="e.g. 19304"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs uppercase text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Financer / Hypothecation
              </span>
              <input
                type="text"
                value={rcDraft.financerHypothecation}
                onChange={(e) =>
                  setRcDraft({ ...rcDraft, financerHypothecation: e.target.value })
                }
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Note: OCR/DigiLocker document extraction is not government verification. Verify live RC on Vahan Parivahan above.
              </span>
              <button
                type="button"
                onClick={() => {
                  const check = validateExtractedDocument(ScannedRcSchema, rcDraft);
                  setScanWarnings(check.warnings);
                  const payload: ScannedRcFields = {
                    ...rcDraft,
                    extractionSource: rcDraft.extractionSource || 'manual',
                  };
                  if (activeVehicle) {
                    onApplyScannedRc(activeVehicle.id, payload);
                    setScanNotice(
                      'Confirmed & saved RC details to active vehicle (Status: DOCUMENT EXTRACTED / USER ENTERED).'
                    );
                  } else {
                    onCreateVehicleFromRc(payload);
                    setScanNotice(
                      'Created new vehicle dossier from RC details (Status: DOCUMENT EXTRACTED / USER ENTERED).'
                    );
                  }
                  setRcConfirmed(true);
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold cursor-pointer"
              >
                {rcConfirmed ? 'Confirmed & Saved' : activeVehicle ? 'Confirm & Save RC' : 'Create Vehicle From RC'}
              </button>
            </div>
          </div>
        )}

        {scanTab === 'insurance' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Insurer Name
              </span>
              <input
                type="text"
                value={insDraft.insurerName}
                onChange={(e) => setInsDraft({ ...insDraft, insurerName: e.target.value })}
                placeholder="e.g. HDFC ERGO"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Policy Number
              </span>
              <input
                type="text"
                value={insDraft.policyNumber}
                onChange={(e) => setInsDraft({ ...insDraft, policyNumber: e.target.value })}
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Policy Type
              </span>
              <input
                type="text"
                value={insDraft.policyType}
                onChange={(e) => setInsDraft({ ...insDraft, policyType: e.target.value })}
                placeholder="Comprehensive / Third-Party"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Expiry Date
              </span>
              <input
                type="text"
                value={insDraft.expiryDate}
                onChange={(e) => setInsDraft({ ...insDraft, expiryDate: e.target.value })}
                placeholder="DD MMM YYYY"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (!activeVehicle) {
                    setScanError('Add a vehicle or save an RC first before saving an insurance policy.');
                    return;
                  }
                  onApplyScannedInsurance(activeVehicle.id, {
                    ...insDraft,
                    extractionSource: insDraft.extractionSource || 'manual',
                  });
                  setScanError('');
                  setScanNotice('Insurance details saved to active vehicle profile.');
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
              >
                Save Insurance Changes
              </button>
            </div>
          </div>
        )}

        {scanTab === 'challan' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Challan Number
              </span>
              <input
                type="text"
                value={challanDraft.challanNumber}
                onChange={(e) =>
                  setChallanDraft({ ...challanDraft, challanNumber: e.target.value })
                }
                placeholder="e.g. MH1226009481"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Date
              </span>
              <input
                type="text"
                value={challanDraft.date}
                onChange={(e) => setChallanDraft({ ...challanDraft, date: e.target.value })}
                placeholder="DD MMM YYYY"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Fine Amount (₹)
              </span>
              <input
                type="number"
                min={0}
                value={challanDraft.fineAmountInr}
                onChange={(e) =>
                  setChallanDraft({
                    ...challanDraft,
                    fineAmountInr: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Offense
              </span>
              <input
                type="text"
                value={challanDraft.offense}
                onChange={(e) =>
                  setChallanDraft({ ...challanDraft, offense: e.target.value })
                }
                placeholder="e.g. Overspeeding / Red light violation"
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Status
              </span>
              <select
                value={challanDraft.status}
                onChange={(e) =>
                  setChallanDraft({
                    ...challanDraft,
                    status: e.target.value as ScannedChallanFields['status'],
                  })
                }
                className="min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              >
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
                <option value="Unknown">Unknown</option>
              </select>
            </label>
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (!activeVehicle) {
                    setScanError('Add a vehicle or save an RC first before logging an e-Challan.');
                    return;
                  }
                  if (!challanDraft.offense.trim() && challanDraft.fineAmountInr === 0) return;
                  onApplyScannedChallan(activeVehicle.id, {
                    ...challanDraft,
                    extractionSource: challanDraft.extractionSource || 'manual',
                  });
                  setScanError('');
                  setScanNotice('e-Challan added to vehicle ledger and valuation.');
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
              >
                Add e-Challan to Ledger
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2-Column Intelligence Grid (shown when an active vehicle exists) */}
      {activeVehicle && metrics && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Legal & RC Verification */}
        <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                RC & Legal Documents
              </h3>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {activeVehicle.documents.dataStatus === 'demo'
                  ? 'Sample Demo Data'
                  : activeVehicle.documents.dataStatus === 'verified'
                    ? 'Verified / Scanned Document'
                    : 'Unavailable — Scan RC or Verify on Parivahan'}
              </p>
            </div>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                metrics.docScore !== null
                  ? 'text-success dark:text-emerald-400'
                  : 'text-warning dark:text-amber-400'
              }`}
            >
              {metrics.docScore !== null ? `${metrics.docScore}/100` : 'Unavailable'}
            </span>
          </div>

          <dl className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant text-sm">
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                RC Status <span className="block text-[10px] font-mono">{metrics.provenance.rc}</span>
              </dt>
              <dd
                className={`font-semibold text-right ${
                  activeVehicle.documents.rcStatus === 'Active'
                    ? 'text-success dark:text-emerald-400'
                    : 'text-warning dark:text-amber-400'
                }`}
              >
                {activeVehicle.documents.rcStatus === 'Unavailable'
                  ? 'NOT AVAILABLE (Verify on Parivahan)'
                  : `${activeVehicle.documents.rcStatus} (Valid till ${activeVehicle.documents.fitnessValidUpto})`}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chassis / Engine (Last 5)
              </dt>
              <dd className="font-mono text-xs font-semibold text-light-on-surface dark:text-dark-on-surface text-right">
                {activeVehicle.documents.chassisLast5 || '—'} /{' '}
                {activeVehicle.documents.engineLast5 || '—'}
              </dd>
            </div>
            <div className="py-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Loan / Hypothecation <span className="block text-[10px] font-mono">{metrics.provenance.hypothecation}</span>
                </dt>
                <dd className="font-semibold text-light-on-surface dark:text-dark-on-surface text-right">
                  {activeVehicle.documents.hypothecation}
                </dd>
              </div>
              {!activeVehicle.documents.loanVerifiedIndependently && (
                <p className="text-[11px] text-warning dark:text-amber-400">
                  Loan / Finance Status Could Not Be Independently Verified. Confirm bank Form 35 & Parivahan HPA before paying.
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onConfirmLoanVerification(
                      activeVehicle.id,
                      !activeVehicle.documents.loanVerifiedIndependently
                    )
                  }
                  className="text-[11px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  {activeVehicle.documents.loanVerifiedIndependently
                    ? 'Mark Loan Verification Required'
                    : 'Mark Bank NOC / Parivahan Verified'}
                </button>
              </div>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Insurance <span className="block text-[10px] font-mono">{metrics.provenance.insurance}</span>
              </dt>
              <dd className="font-semibold text-light-on-surface dark:text-dark-on-surface text-right">
                {activeVehicle.documents.insuranceType === 'Unavailable' ? (
                  <span className="text-warning dark:text-amber-400">
                    NOT AVAILABLE — Scan policy or verify on IIB
                  </span>
                ) : (
                  <>
                    {activeVehicle.documents.insuranceType} ·{' '}
                    {activeVehicle.documents.insuranceInsurer}
                    <div className="text-xs font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Valid till {activeVehicle.documents.insuranceValidUpto}
                      {activeVehicle.documents.insurancePolicyNumber
                        ? ` · #${activeVehicle.documents.insurancePolicyNumber}`
                        : ''}
                    </div>
                  </>
                )}
              </dd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4">
              <dt className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Theft / Blacklist Check
              </dt>
              <dd
                className={`font-semibold text-right ${
                  activeVehicle.documents.blacklistStatus.startsWith('Clean')
                    ? 'text-success dark:text-emerald-400'
                    : 'text-warning dark:text-amber-400'
                }`}
              >
                {activeVehicle.documents.blacklistStatus}
              </dd>
            </div>
          </dl>

          {metrics.inconsistencies.length > 0 && (
            <div className="p-3 rounded-xl bg-warning-container/50 dark:bg-amber-950/40 text-xs text-on-warning-container dark:text-amber-200 flex flex-col gap-1">
              <span className="font-semibold">Document & Risk Checks:</span>
              {metrics.inconsistencies.map((inc, idx) => (
                <span key={idx}>• {inc}</span>
              ))}
            </div>
          )}
        </section>

        {/* e-Challans + Service Timeline */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Traffic e-Challans · <span className="text-xs font-mono">{metrics.provenance.challans}</span>
                </h3>
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {activeVehicle.documents.challansStatus === 'unavailable' ? (
                    <span className="text-warning dark:text-amber-400 font-semibold">
                      Challans Not Verified — Check Official eChallan Portal or scan receipt
                    </span>
                  ) : (
                    <>
                      Pending balance:{' '}
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          metrics.pendingChallansInr > 0
                            ? 'text-warning dark:text-amber-400'
                            : 'text-success dark:text-emerald-400'
                        }`}
                      >
                        {formatInr(metrics.pendingChallansInr)}
                      </span>
                      {activeVehicle.documents.challanRetrievedAt
                        ? ` · Updated ${activeVehicle.documents.challanRetrievedAt}`
                        : ''}
                    </>
                  )}
                </p>
              </div>

              {activeVehicle.challans.length > 0 && (
                <div className="flex items-center gap-1 p-1 bg-light-surface-container dark:bg-dark-surface-container rounded-lg">
                  {(['all', 'pending', 'paid'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setChallanFilter(tab)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        challanFilter === tab
                          ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredChallans.length === 0 ? (
              <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
                No {challanFilter === 'all' ? '' : challanFilter} challans recorded. Use the e-Challan scanner above or click Live Pending e-Challan Check to verify on Parivahan.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {filteredChallans.map((c) => (
                  <div
                    key={c.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {c.violation}
                      </p>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {c.date} · {c.location}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {formatInr(c.amountInr)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleChallanStatus(activeVehicle.id, c.id)}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          c.status === 'Pending'
                            ? 'border-warning/40 text-warning dark:text-amber-400 hover:bg-warning-container/40'
                            : 'border-success/40 text-success dark:text-emerald-400 hover:bg-success-container/40'
                        }`}
                      >
                        {c.status === 'Pending' ? 'Pending · Mark Cleared' : 'Paid'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Service & Odometer Timeline
              </h3>
              <span
                className={`text-xs font-semibold ${
                  activeVehicle.documents.serviceHistoryStatus === 'unavailable'
                    ? 'text-warning dark:text-amber-400'
                    : 'text-success dark:text-emerald-400'
                }`}
              >
                {activeVehicle.documents.serviceHistoryStatus === 'unavailable'
                  ? 'Unavailable'
                  : 'Odometer Consistent'}
              </span>
            </div>

            {activeVehicle.serviceHistory.length === 0 ? (
              <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
                No OEM service history is available without dealer records. Request stamped service invoices from the seller to verify the{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {activeVehicle.odometerKm.toLocaleString('en-IN')} km
                </span>{' '}
                odometer reading.
              </p>
            ) : (
              <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {activeVehicle.serviceHistory.map((srv) => (
                  <div
                    key={srv.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {srv.workSummary}
                      </p>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {srv.date} · {srv.center}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                      <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {srv.odometerKm.toLocaleString('en-IN')} km
                      </span>
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {formatInr(srv.costInr)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={srvDate}
                onChange={(e) => setSrvDate(e.target.value)}
                placeholder="Date (e.g. Oct 2026)"
                className="sm:col-span-3 min-h-[38px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="number"
                min={0}
                value={srvKm}
                onChange={(e) => setSrvKm(e.target.value)}
                placeholder="Odometer km"
                className="sm:col-span-2 min-h-[38px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="text"
                value={srvWork}
                onChange={(e) => setSrvWork(e.target.value)}
                placeholder="Work summary (e.g. 40k service)"
                className="sm:col-span-4 min-h-[38px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
              />
              <input
                type="number"
                min={0}
                value={srvCost}
                onChange={(e) => setSrvCost(e.target.value)}
                placeholder="₹ Cost"
                className="sm:col-span-1 min-h-[38px] px-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
              <button
                type="button"
                onClick={() => {
                  if (!srvWork.trim()) return;
                  onAddServiceRecord(activeVehicle.id, {
                    date: srvDate.trim() || 'Buyer Logged',
                    odometerKm: Math.max(0, Number(srvKm) || activeVehicle.odometerKm),
                    center: srvCenter.trim() || 'User-Logged Service Bill',
                    workSummary: srvWork.trim(),
                    costInr: Math.max(0, Number(srvCost) || 0),
                    verified: false,
                  });
                  setSrvDate('');
                  setSrvKm('');
                  setSrvCenter('');
                  setSrvWork('');
                  setSrvCost('');
                }}
                className="sm:col-span-2 min-h-[38px] px-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
              >
                + Add Service
              </button>
            </div>
          </section>
        </div>
      </div>
      )}
    </div>
  );
}
