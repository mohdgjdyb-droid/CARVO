import { useRef, useState, type ChangeEvent } from 'react';
import {
  SAMPLE_INSPECTION_IMAGES,
  calculateVehicleMetrics,
  formatInr,
  formatInrRange,
} from '../data/vehicles';
import type {
  ChecklistItem,
  ExteriorInspectionResult,
  InspectionStatus,
  ManualDamageTag,
  PhotoInspectionResult,
  TabId,
  VehicleProfile,
} from '../types/carvo';
import { SafeImage } from './CarvoLogo';

interface InspectViewProps {
  activeVehicle: VehicleProfile | null;
  onUpdateChecklistStatus: (
    vehicleId: string,
    itemId: string,
    status: InspectionStatus
  ) => void;
  onAddChecklistItem: (
    vehicleId: string,
    item: Omit<ChecklistItem, 'id'>
  ) => void;
  onSavePhotoInspection: (
    vehicleId: string,
    result: PhotoInspectionResult
  ) => void;
  onSaveExteriorInspection: (
    vehicleId: string,
    result: ExteriorInspectionResult
  ) => void;
  onAddManualDamageTag: (
    vehicleId: string,
    tag: Omit<ManualDamageTag, 'id'>
  ) => void;
  onRemoveManualDamageTag: (vehicleId: string, tagId: string) => void;
  onOpenManualEntry: () => void;
  onNavigate: (tab: TabId) => void;
}

type ExteriorAngle = 'Front' | 'Back' | 'Left' | 'Right';

interface AngleSlot {
  angle: ExteriorAngle;
  previewUrl: string;
  base64: string;
  mimeType: string;
}

const ANGLES: ExteriorAngle[] = ['Front', 'Back', 'Left', 'Right'];

const PHOTO_INSPECTION_ZONES = [
  'Front view',
  'Rear view',
  'Left side',
  'Right side',
  'Interior',
  'Dashboard',
  'Engine bay',
  'Tyres',
  'Close-up damage photo',
] as const;

const CATEGORIES: Array<'All' | ChecklistItem['category']> = [
  'All',
  'Exterior',
  'Engine',
  'Tires & Brakes',
  'Interior',
  'Road Test',
];

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(blob);
  });
}

export function InspectView({
  activeVehicle,
  onUpdateChecklistStatus,
  onAddChecklistItem,
  onSavePhotoInspection,
  onSaveExteriorInspection,
  onAddManualDamageTag,
  onRemoveManualDamageTag,
  onOpenManualEntry,
  onNavigate,
}: InspectViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const angleInputRef = useRef<HTMLInputElement>(null);

  const [inspectMode, setInspectMode] = useState<'single' | 'exterior4'>('exterior4');
  const [activeAngleTarget, setActiveAngleTarget] = useState<ExteriorAngle>('Front');
  const [angleSlots, setAngleSlots] = useState<Partial<Record<ExteriorAngle, AngleSlot>>>({});
  const [analyzingExterior, setAnalyzingExterior] = useState(false);
  const [exteriorError, setExteriorError] = useState('');
  const [exteriorToast, setExteriorToast] = useState('');
  const [localExteriorReport, setLocalExteriorReport] = useState<ExteriorInspectionResult | null>(
    activeVehicle?.exteriorInspection ?? null
  );

  const [selectedSampleId, setSelectedSampleId] = useState(
    SAMPLE_INSPECTION_IMAGES[0].id
  );
  const [previewUrl, setPreviewUrl] = useState(
    SAMPLE_INSPECTION_IMAGES[0].imageUrl
  );
  const [inspectionArea, setInspectionArea] = useState<string>('Front view');
  const [uploadedMime, setUploadedMime] = useState('image/jpeg');
  const [uploadedBase64, setUploadedBase64] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [latestResult, setLatestResult] = useState<PhotoInspectionResult | null>(
    activeVehicle?.photoInspections[0] ?? null
  );
  const [savedToast, setSavedToast] = useState('');

  const [manualZone, setManualZone] = useState<string>('Front view');
  const [manualType, setManualType] = useState('Scratch / Dent');
  const [manualSeverity, setManualSeverity] = useState<ManualDamageTag['severity']>('Minor');
  const [manualDetail, setManualDetail] = useState('');
  const [manualCost, setManualCost] = useState('2500');

  const [activeCategory, setActiveCategory] =
    useState<(typeof CATEGORIES)[number]>('All');
  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] =
    useState<ChecklistItem['category']>('Exterior');
  const [newCost, setNewCost] = useState('0');

  const metrics = activeVehicle ? calculateVehicleMetrics(activeVehicle) : null;

  const filteredChecklist = !activeVehicle
    ? []
    : activeCategory === 'All'
      ? activeVehicle.checklist
      : activeVehicle.checklist.filter((c) => c.category === activeCategory);

  const handleSelectSample = (sample: (typeof SAMPLE_INSPECTION_IMAGES)[number]) => {
    setSelectedSampleId(sample.id);
    setPreviewUrl(sample.imageUrl);
    setInspectionArea(
      sample.id === 'engine' ? 'Engine bay' : sample.id === 'tire' ? 'Tyres' : 'Front view'
    );
    setUploadedBase64(null);
    setUploadedMime('image/jpeg');
    setAnalysisError('');
    setSavedToast('');
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAnalysisError('Please choose a valid JPEG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setAnalysisError('Photo exceeds the 8 MB limit. Please upload a smaller image.');
      return;
    }
    try {
      const dataUrl = await blobToBase64(file);
      setSelectedSampleId('custom');
      setPreviewUrl(dataUrl);
      setUploadedBase64(dataUrl);
      setUploadedMime(file.type || 'image/jpeg');
      setAnalysisError('');
      setSavedToast('');
    } catch {
      setAnalysisError('Could not read the selected image file.');
    }
  };

  const handleAngleUploadClick = (angle: ExteriorAngle) => {
    setActiveAngleTarget(angle);
    angleInputRef.current?.click();
  };

  const handleAngleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setExteriorError('Upload a valid JPEG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setExteriorError(`${activeAngleTarget} photo exceeds 8 MB limit.`);
      return;
    }
    try {
      const dataUrl = await blobToBase64(file);
      setAngleSlots((prev) => ({
        ...prev,
        [activeAngleTarget]: {
          angle: activeAngleTarget,
          previewUrl: dataUrl,
          base64: dataUrl,
          mimeType: file.type,
        },
      }));
      setExteriorError('');
      setExteriorToast('');
    } catch {
      setExteriorError('Could not read selected angle image.');
    }
  };

  const handleAnalyzeExteriorAngles = async () => {
    const uploadedList = ANGLES.map((a) => angleSlots[a]).filter(
      (slot): slot is AngleSlot => Boolean(slot)
    );
    if (uploadedList.length === 0) {
      setExteriorError('Upload at least one angle photo (Front, Back, Left, or Right) to inspect.');
      return;
    }

    setAnalyzingExterior(true);
    setExteriorError('');
    setExteriorToast('');

    try {
      const res = await fetch('/api/inspect-exterior', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          angles: uploadedList.map((s) => ({
            angle: s.angle,
            imageBase64: s.base64,
            mimeType: s.mimeType,
          })),
          vehicleContext: activeVehicle
            ? `${activeVehicle.title} ${activeVehicle.variant} (${activeVehicle.registrationNumber})`
            : 'Standalone Used Car Photo Inspection (India)',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Exterior AI inspection failed.');
      }

      const result: ExteriorInspectionResult = {
        timestamp: 'Just now',
        overallExteriorScore: data.overallExteriorScore,
        totalEstimatedRepairInr: data.totalEstimatedRepairInr,
        anglesAnalyzed: data.anglesAnalyzed || uploadedList.map((u) => u.angle),
        summary: data.summary,
        findings: data.findings || [],
        mechanicalLimitationNote: data.mechanicalLimitationNote,
        buyerAdvice: data.buyerAdvice,
      };

      setLocalExteriorReport(result);
      if (activeVehicle) {
        onSaveExteriorInspection(activeVehicle.id, result);
        setExteriorToast('Exterior damage report saved and linked to valuation & maintenance.');
      } else {
        setExteriorToast('Exterior AI scan complete! Add vehicle details to save this to a buyer dossier.');
      }
    } catch (err: unknown) {
      setExteriorError(
        err instanceof Error ? err.message : 'Unable to analyze exterior photos.'
      );
    } finally {
      setAnalyzingExterior(false);
    }
  };

  const handleAnalyzePhoto = async () => {
    setAnalyzing(true);
    setAnalysisError('');
    setSavedToast('');

    try {
      let base64Payload = uploadedBase64;
      let mimePayload = uploadedMime;

      if (!base64Payload) {
        const res = await fetch(previewUrl);
        if (!res.ok) {
          throw new Error('Could not load sample inspection photo.');
        }
        const blob = await res.blob();
        mimePayload = blob.type || 'image/jpeg';
        base64Payload = await blobToBase64(blob);
      }

      const apiRes = await fetch('/api/inspect-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64Payload,
          mimeType: mimePayload,
          inspectionArea,
          vehicleContext: activeVehicle
            ? `${activeVehicle.title} ${activeVehicle.variant} (${activeVehicle.registrationNumber}, ${activeVehicle.odometerKm.toLocaleString('en-IN')} km, source: ${activeVehicle.dataSource})`
            : `Standalone ${inspectionArea} inspection (India)`,
        }),
      });

      const data = await apiRes.json();
      if (!apiRes.ok) {
        throw new Error(data.error || 'AI photo inspection failed.');
      }

      const result: PhotoInspectionResult = {
        id: `pi-${Date.now()}`,
        timestamp: 'Just now',
        imageUrl: previewUrl,
        inspectionArea,
        detectedPart: data.detectedPart,
        overallCondition: data.overallCondition,
        conditionScore: data.conditionScore,
        summary: data.summary,
        findings: data.findings || [],
        mechanicalLimitationNote: data.mechanicalLimitationNote,
        buyerAdvice: data.buyerAdvice,
        source: 'gemini_vision',
      };

      setLatestResult(result);
      if (activeVehicle) {
        onSavePhotoInspection(activeVehicle.id, result);
        setSavedToast('AI visual diagnosis saved to your inspection report.');
      } else {
        setSavedToast('AI photo diagnosis ready. Add vehicle details to attach it to a saved report.');
      }
    } catch (err: unknown) {
      setAnalysisError(
        `${err instanceof Error ? err.message : 'Unable to analyze photo right now.'} You can still record visible defects manually below without AI.`
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddManualTag = () => {
    if (!activeVehicle) return;
    const note = manualDetail.trim();
    if (!note) return;
    onAddManualDamageTag(activeVehicle.id, {
      zone: manualZone,
      damageType: manualType,
      severity: manualSeverity,
      detail: note,
      estimatedCostInr: Math.max(0, Number(manualCost) || 0),
      timestamp: 'Logged just now',
    });
    setManualDetail('');
  };

  const handleAddChecklist = () => {
    if (!activeVehicle) return;
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const costNum = Math.max(0, Number(newCost) || 0);
    onAddChecklistItem(activeVehicle.id, {
      category: newCategory,
      label: trimmed,
      status: costNum > 0 ? 'attention' : 'pass',
      note:
        costNum > 0
          ? 'Added during buyer walkaround inspection.'
          : 'Verified clean during walkaround.',
      estimatedRepairInr: costNum,
    });
    setNewLabel('');
    setNewCost('0');
  };

  const exteriorReport = activeVehicle?.exteriorInspection ?? localExteriorReport;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-[22px] sm:text-[28px] leading-[34px] font-bold text-light-on-surface dark:text-dark-on-surface">
            AI Car Inspection Studio
          </h1>
          <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {activeVehicle && metrics ? (
              <>
                {activeVehicle.title} · {activeVehicle.registrationNumber} · Live Score:{' '}
                <span className="font-mono font-bold tabular-nums text-light-primary dark:text-dark-primary">
                  {metrics.healthScore}/100
                </span>
              </>
            ) : (
              'Upload car photos for instant AI exterior inspection, or add a vehicle to save checklist findings.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => (activeVehicle ? onNavigate('report') : onOpenManualEntry())}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {activeVehicle ? 'assignment_turned_in' : 'edit_note'}
          </span>
          <span>{activeVehicle ? 'View Final Report' : 'Enter Vehicle Details'}</span>
        </button>
      </div>

      {/* Main 12-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: AI Visual Photo & Multi-Angle Exterior Damage Check */}
        <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                AI Exterior & Damage Inspection
              </h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Detect scratches, dents, broken glass/lights, and rust via Gemini Vision.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-light-surface-container dark:bg-dark-surface-container rounded-lg">
              <button
                type="button"
                onClick={() => setInspectMode('exterior4')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  inspectMode === 'exterior4'
                    ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                4-Angle Body
              </button>
              <button
                type="button"
                onClick={() => setInspectMode('single')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  inspectMode === 'single'
                    ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Single / Sample
              </button>
            </div>
          </div>

          {inspectMode === 'exterior4' ? (
            <div className="flex flex-col gap-4">
              <input
                ref={angleInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAngleFileChange}
                className="hidden"
              />

              <div className="grid grid-cols-2 gap-3">
                {ANGLES.map((angle) => {
                  const slot = angleSlots[angle];
                  return (
                    <div
                      key={angle}
                      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden flex flex-col"
                    >
                      {slot ? (
                        <div className="relative h-28">
                          <img
                            src={slot.previewUrl}
                            alt={`${angle} exterior angle`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAngleSlots((prev) => {
                                const copy = { ...prev };
                                delete copy[angle];
                                return copy;
                              })
                            }
                            aria-label={`Remove ${angle} photo`}
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              close
                            </span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAngleUploadClick(angle)}
                          className="h-28 flex flex-col items-center justify-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                            add_a_photo
                          </span>
                          <span className="text-xs font-semibold">{angle} View</span>
                        </button>
                      )}
                      <div className="px-3 py-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-xs">
                        <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {angle}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAngleUploadClick(angle)}
                          className="text-light-primary dark:text-dark-primary font-semibold hover:underline cursor-pointer"
                        >
                          {slot ? 'Replace' : 'Upload'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAnalyzeExteriorAngles}
                disabled={analyzingExterior}
                className="w-full min-h-[46px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  document_scanner
                </span>
                <span>
                  {analyzingExterior
                    ? 'Analyzing with AI...'
                    : 'Inspect Exterior Angles With AI'}
                </span>
              </button>

              {exteriorError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-danger-container text-on-danger-container text-xs font-medium"
                >
                  {exteriorError}
                </div>
              )}

              {exteriorToast && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-success-container text-on-success-container text-xs font-medium"
                >
                  {exteriorToast}
                </div>
              )}

              {exteriorReport && (
                <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Exterior Condition Score ({exteriorReport.anglesAnalyzed.join(', ')})
                      </p>
                      <h3 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {exteriorReport.overallExteriorScore}/100 · Est. Repair{' '}
                        <span className="font-mono text-warning dark:text-amber-400">
                          {formatInr(exteriorReport.totalEstimatedRepairInr)}
                        </span>
                      </h3>
                    </div>
                  </div>

                  <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {exteriorReport.summary}
                  </p>

                  <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {exteriorReport.findings.map((f, idx) => (
                      <div key={`${f.affectedPart}-${idx}`} className="py-2.5 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {f.angle}: {f.affectedPart} · {f.damageType}
                            <span
                              className={`ml-1.5 text-xs ${
                                f.severity === 'None'
                                  ? 'text-success dark:text-emerald-400'
                                  : f.severity === 'Severe'
                                    ? 'text-danger dark:text-red-400'
                                    : 'text-warning dark:text-amber-400'
                              }`}
                            >
                              ({f.severity})
                            </span>
                          </p>
                          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {f.detail}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                          {formatInrRange(
                            f.estimatedCostMinInr,
                            f.estimatedCostMaxInr,
                            f.estimatedCostInr
                          )}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs bg-warning-container/60 dark:bg-amber-950/40 p-3 rounded-xl text-on-warning-container dark:text-amber-200 leading-relaxed">
                    <strong className="font-semibold">Inspection Limitation:</strong>{' '}
                    {exteriorReport.mechanicalLimitationNote}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    upload
                  </span>
                  <span>Upload Photo</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {/* Sample Presets */}
              <div className="grid grid-cols-3 gap-2">
                {SAMPLE_INSPECTION_IMAGES.map((sample) => {
                  const active = selectedSampleId === sample.id;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleSelectSample(sample)}
                      className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/30 dark:bg-dark-primary-container/30'
                          : 'border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                      }`}
                    >
                      <SafeImage
                        src={sample.imageUrl}
                        alt={sample.label}
                        className="w-full h-14 rounded-lg object-cover mb-1.5"
                        fallbackLabel={sample.label}
                      />
                      <span className="block text-xs font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {sample.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 9 Inspection Area Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Inspection Photo Area (9 Supported Views)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PHOTO_INSPECTION_ZONES.map((zone) => {
                    const active = inspectionArea === zone;
                    return (
                      <button
                        key={zone}
                        type="button"
                        onClick={() => setInspectionArea(zone)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
                        }`}
                      >
                        {zone}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Photo Preview */}
              <div className="relative rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                <SafeImage
                  src={previewUrl}
                  alt={inspectionArea}
                  className="w-full h-56 sm:h-64 object-cover"
                  fallbackLabel={inspectionArea}
                />
                <div className="p-3 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Selected Zone
                    </p>
                    <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {inspectionArea}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAnalyzePhoto}
                    disabled={analyzing}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      document_scanner
                    </span>
                    <span>{analyzing ? 'Analyzing with AI...' : 'Analyze With AI'}</span>
                  </button>
                </div>
              </div>

              {analysisError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-danger-container text-on-danger-container text-xs sm:text-sm font-medium"
                >
                  {analysisError}
                </div>
              )}

              {savedToast && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-success-container text-on-success-container text-xs sm:text-sm font-medium flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    check_circle
                  </span>
                  <span>{savedToast}</span>
                </div>
              )}

              {/* Diagnosis Result */}
              {latestResult && (
                <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Visual Diagnosis · {latestResult.timestamp}
                      </p>
                      <h3 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {latestResult.detectedPart}
                      </h3>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-base font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {latestResult.conditionScore}/100
                      </span>
                      <div
                        className={`text-xs font-semibold ${
                          latestResult.overallCondition === 'Pass'
                            ? 'text-success dark:text-emerald-400'
                            : latestResult.overallCondition === 'Critical'
                              ? 'text-danger dark:text-red-400'
                              : 'text-warning dark:text-amber-400'
                        }`}
                      >
                        {latestResult.overallCondition}
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {latestResult.summary}
                  </p>

                  <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                    {latestResult.findings.map((f, idx) => (
                      <div key={`${f.item}-${idx}`} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {f.affectedPart || f.item}{' '}
                            <span
                              className={`ml-1.5 text-xs ${
                                f.severity === 'Pass'
                                  ? 'text-success dark:text-emerald-400'
                                  : f.severity === 'Critical'
                                    ? 'text-danger dark:text-red-400'
                                    : 'text-warning dark:text-amber-400'
                              }`}
                            >
                              · {f.damageSeverity || f.severity}
                            </span>
                            {f.confidence && (
                              <span className="ml-1.5 text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                ({f.confidence} confidence)
                              </span>
                            )}
                          </p>
                          {f.location && (
                            <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Location: {f.location}
                            </p>
                          )}
                          <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {f.detail}
                          </p>
                          {f.visualEvidence && (
                            <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Visual evidence: {f.visualEvidence}
                            </p>
                          )}
                          {f.suggestedInspection && (
                            <p className="text-[11px] text-light-primary dark:text-dark-primary font-medium">
                              Suggested check: {f.suggestedInspection}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface shrink-0">
                          {formatInrRange(
                            f.estimatedCostMinInr,
                            f.estimatedCostMaxInr,
                            f.estimatedCostInr
                          )}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded-xl text-light-on-surface dark:text-dark-on-surface">
                    <strong className="font-semibold">Buyer Advice:</strong>{' '}
                    {latestResult.buyerAdvice}
                  </p>

                  <p className="text-xs bg-warning-container/60 dark:bg-amber-950/40 p-3 rounded-xl text-on-warning-container dark:text-amber-200 leading-relaxed">
                    <strong className="font-semibold">Inspection Limitation:</strong>{' '}
                    {latestResult.mechanicalLimitationNote ||
                      'Photo analysis covers visible surfaces only and cannot verify internal engine wear, transmission behavior, suspension play, or hidden structural damage. Always complete an in-person physical mechanic check before purchase.'}
                  </p>
                </div>
              )}
            </>
          )}

          {/* Manual Photo / Visible Damage Tagging Fallback */}
          {activeVehicle && metrics && (
            <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Manual Visible Damage Tagging (Offline Fallback)
                  </h3>
                  <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Record scratches, dents, glass chips, or tyre wear manually if AI vision is unavailable.
                  </p>
                </div>
                {metrics.manualDamageRepairInr > 0 && (
                  <span className="font-mono text-xs font-semibold text-warning dark:text-amber-400">
                    {formatInr(metrics.manualDamageRepairInr)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={manualZone}
                  onChange={(e) => setManualZone(e.target.value)}
                  aria-label="Damage zone"
                  className="sm:col-span-4 min-h-[38px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                >
                  {PHOTO_INSPECTION_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={manualType}
                  onChange={(e) => setManualType(e.target.value)}
                  placeholder="Type (e.g. Deep Scratch)"
                  className="sm:col-span-3 min-h-[38px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <select
                  value={manualSeverity}
                  onChange={(e) =>
                    setManualSeverity(e.target.value as ManualDamageTag['severity'])
                  }
                  aria-label="Damage severity"
                  className="sm:col-span-2 min-h-[38px] px-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                >
                  <option value="Minor">Minor</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Severe">Severe</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={manualCost}
                  onChange={(e) => setManualCost(e.target.value)}
                  aria-label="Manual repair estimate in INR"
                  placeholder="₹ Est."
                  className="sm:col-span-3 min-h-[38px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualDetail}
                  onChange={(e) => setManualDetail(e.target.value)}
                  placeholder="Describe visible issue (e.g. 6cm key scratch on left rear door)"
                  className="flex-1 min-h-[38px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs text-light-on-surface dark:text-dark-on-surface"
                />
                <button
                  type="button"
                  onClick={handleAddManualTag}
                  className="min-h-[38px] px-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer shrink-0"
                >
                  + Tag Issue
                </button>
              </div>

              {(activeVehicle.manualDamageTags || []).length > 0 && (
                <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant rounded-xl border border-light-outline-variant dark:border-dark-outline-variant px-3">
                  {(activeVehicle.manualDamageTags || []).map((tag) => (
                    <div key={tag.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {tag.zone} · {tag.damageType} ({tag.severity})
                        </p>
                        <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {tag.detail}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-semibold text-warning dark:text-amber-400">
                          {formatInr(tag.estimatedCostInr)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveManualDamageTag(activeVehicle.id, tag.id)}
                          aria-label="Remove damage tag"
                          className="text-light-on-surface-variant hover:text-danger cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: 360 Guided Physical Checklist */}
        <section className="lg:col-span-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          {!activeVehicle || !metrics ? (
            <div className="flex flex-col gap-3 py-4">
              <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                360° Walkaround Checklist
              </h2>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Select or add a vehicle to save walkaround inspection checkpoints, manual damage tags, and repair deductions into your final report.
              </p>
              <button
                type="button"
                onClick={onOpenManualEntry}
                className="self-start min-h-[42px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold cursor-pointer"
              >
                Enter Vehicle Details
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    360° Walkaround Checklist
                  </h2>
                  <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Approx. repair allowance:{' '}
                    <span className="font-mono font-semibold tabular-nums text-warning dark:text-amber-400">
                      {formatInr(metrics.checklistRepairInr)}
                    </span>
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {activeVehicle.checklist.filter((i) => i.status === 'pass').length}/
                  {activeVehicle.checklist.length} Passed
                </span>
              </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-deep-navy dark:bg-dark-primary text-white dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {filteredChecklist.map((item) => (
              <div key={item.id} className="py-3.5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span>{item.category}</span>
                      {item.status !== 'pass' && item.estimatedRepairInr > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold tabular-nums text-warning dark:text-amber-400">
                            Est. {formatInr(item.estimatedRepairInr)}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {item.label}
                    </p>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      {item.note}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'pass', label: 'Pass' },
                      { id: 'attention', label: 'Attention' },
                      { id: 'issue', label: 'Issue' },
                    ] as const
                  ).map((opt) => {
                    const selected = item.status === opt.id;
                    let selectedClasses =
                      'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant';

                    if (selected && opt.id === 'pass') {
                      selectedClasses =
                        'bg-success-container text-on-success-container border-success/40';
                    } else if (selected && opt.id === 'attention') {
                      selectedClasses =
                        'bg-warning-container text-on-warning-container border-warning/40';
                    } else if (selected && opt.id === 'issue') {
                      selectedClasses =
                        'bg-danger-container text-on-danger-container border-danger/40';
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateChecklistStatus(activeVehicle.id, item.id, opt.id)
                        }
                        className={`min-h-[36px] px-2 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${selectedClasses}`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Add Walkaround Observation
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. Rear wiper blade worn"
                className="sm:col-span-6 min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
              />
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as ChecklistItem['category'])
                }
                aria-label="Checklist category"
                className="sm:col-span-3 min-h-[42px] px-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-xs font-medium text-light-on-surface dark:text-dark-on-surface"
              >
                <option value="Exterior">Exterior</option>
                <option value="Engine">Engine</option>
                <option value="Tires & Brakes">Tires & Brakes</option>
                <option value="Interior">Interior</option>
                <option value="Road Test">Road Test</option>
              </select>
              <input
                type="number"
                min={0}
                step={500}
                value={newCost}
                onChange={(e) => setNewCost(e.target.value)}
                aria-label="Estimated repair cost in INR"
                placeholder="₹ Cost"
                className="sm:col-span-3 min-h-[42px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
              />
            </div>
            <button
              type="button"
              onClick={handleAddChecklist}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors self-start cursor-pointer"
            >
              + Add Checklist Point
            </button>
          </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
