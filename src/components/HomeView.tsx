import { useState, type FormEvent } from 'react';
import { validateAndNormalizeRegistration } from '../../shared/registration';
import { calculateVehicleMetrics, formatLakhs } from '../data/vehicles';
import type {
  LookupUnavailableState,
  TabId,
  VehicleProfile,
} from '../types/carvo';
import { SafeImage } from './CarvoLogo';

interface HomeViewProps {
  vehicles: VehicleProfile[];
  activeVehicle: VehicleProfile | null;
  searchingPlate: boolean;
  lookupFeedback: LookupUnavailableState | null;
  onClearLookupFeedback: () => void;
  onSearchPlate: (normalizedPlate: string) => void;
  onSelectVehicleAndNavigate: (vehicleId: string, tab: TabId) => void;
  onNavigate: (tab: TabId, focusAssistant?: boolean) => void;
  onOpenManualEntry: (prefillPlate?: string) => void;
  onLoadDemoVehicles: () => void;
}

export function HomeView({
  vehicles,
  activeVehicle,
  searchingPlate,
  lookupFeedback,
  onClearLookupFeedback,
  onSearchPlate,
  onSelectVehicleAndNavigate,
  onNavigate,
  onOpenManualEntry,
  onLoadDemoVehicles,
}: HomeViewProps) {
  const [plateInput, setPlateInput] = useState(
    activeVehicle?.registrationNumber ?? ''
  );
  const [plateError, setPlateError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateAndNormalizeRegistration(plateInput);
    if (!validation.valid) {
      setPlateError(
        validation.error ||
          'Enter a valid Indian registration plate (e.g. MH 12 TR 4829).'
      );
      return;
    }
    setPlateError('');
    setPlateInput(validation.normalized);
    onSearchPlate(validation.normalized);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left Column: Hero & Search Card (faithful to Stitch CARVO___Home_Mobile) */}
      <section className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold tracking-wide ${
                activeVehicle?.dataSource === 'demo'
                  ? 'text-on-warning-container dark:text-amber-300'
                  : 'text-light-primary dark:text-dark-primary'
              }`}
            >
              {activeVehicle?.dataSource === 'demo'
                ? 'DEMO DATA · SAMPLE SHOWCASE'
                : 'INDIA RTO LOOKUP · LIVE CHECK'}
            </span>
            <span className="text-xs font-mono tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {vehicles.length} Saved {vehicles.length === 1 ? 'Car' : 'Cars'}
            </span>
          </div>
          <h1 className="font-headline text-[28px] leading-[36px] lg:text-[34px] lg:leading-[42px] font-bold tracking-[-0.25px] text-light-on-surface dark:text-dark-on-surface text-balance">
            Buy Your Next Car With Confidence
          </h1>
          <p className="font-body text-[14px] leading-[20px] sm:text-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Understand the car before you buy it.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[12px] leading-[16px] font-semibold tracking-[0.2px] text-light-on-surface dark:text-dark-on-surface">
              Registration Number
            </span>
            <input
              type="text"
              value={plateInput}
              onChange={(e) => {
                setPlateInput(e.target.value.toUpperCase());
                if (plateError) setPlateError('');
                if (lookupFeedback) onClearLookupFeedback();
              }}
              placeholder="MH 12 TR 4829"
              className="w-full min-h-[48px] px-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[14px] leading-[20px] font-semibold tracking-[0.4px] uppercase text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </label>

          {plateError && (
            <p role="alert" className="text-xs font-medium text-danger dark:text-red-400">
              {plateError}
            </p>
          )}

          {/* Quick plate picks when vehicles exist */}
          {vehicles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Saved plates:
              </span>
              {vehicles.slice(0, 3).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setPlateInput(v.registrationNumber);
                    setPlateError('');
                    if (lookupFeedback) onClearLookupFeedback();
                  }}
                  className="font-mono font-semibold text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap cursor-pointer"
                >
                  {v.registrationNumber}
                </button>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={searchingPlate}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[14px] leading-[20px] font-semibold hover:opacity-95 disabled:opacity-60 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              search
            </span>
            <span>{searchingPlate ? 'Checking Registry...' : 'Search Vehicle'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenManualEntry(plateInput)}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant font-label text-[14px] leading-[20px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              edit_note
            </span>
            <span>Enter Details Manually</span>
          </button>
        </form>

        {/* Honest Unavailable Provider State for valid unknown Indian plates */}
        {lookupFeedback && (
          <div
            role="status"
            className="p-4 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
                  {lookupFeedback.normalizedRegistration}
                  {lookupFeedback.rtoCode ? ` · ${lookupFeedback.rtoCode}` : ''}
                </p>
                <p className="text-xs font-semibold text-warning dark:text-amber-400 mt-0.5">
                  Live RTO Data Unavailable
                </p>
              </div>
              <button
                type="button"
                onClick={onClearLookupFeedback}
                aria-label="Dismiss notice"
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {lookupFeedback.stateName && (
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Decoded registration state (format only):{' '}
                <strong className="text-light-on-surface dark:text-dark-on-surface">
                  {lookupFeedback.stateName}
                </strong>
              </p>
            )}

            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {lookupFeedback.message}
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onOpenManualEntry(lookupFeedback.normalizedRegistration)
                }
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold cursor-pointer"
              >
                Enter Specs for {lookupFeedback.normalizedRegistration}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('inspect')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                Inspect Photos Only
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right Column: Quick Actions + Recent Inspections */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        {/* 2x2 Quick Actions */}
        <section className="flex flex-col gap-2.5">
          <h2 className="font-headline text-[18px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('inspect')}
              className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col items-start gap-1.5 text-left hover:border-light-primary/50 dark:hover:border-dark-primary/50 transition-colors cursor-pointer min-h-[88px]"
            >
              <span
                className="material-symbols-outlined text-[24px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                photo_camera
              </span>
              <span className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                AI Inspection
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('intel')}
              className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col items-start gap-1.5 text-left hover:border-success/50 transition-colors cursor-pointer min-h-[88px]"
            >
              <span
                className="material-symbols-outlined text-[24px] text-success"
                aria-hidden="true"
              >
                verified_user
              </span>
              <span className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Check Docs
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('price')}
              className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col items-start gap-1.5 text-left hover:border-warning/50 transition-colors cursor-pointer min-h-[88px]"
            >
              <span
                className="material-symbols-outlined text-[24px] text-warning"
                aria-hidden="true"
              >
                payments
              </span>
              <span className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Estimate Price
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('price', true)}
              className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col items-start gap-1.5 text-left hover:border-light-primary/50 dark:hover:border-dark-primary/50 transition-colors cursor-pointer min-h-[88px]"
            >
              <span
                className="material-symbols-outlined text-[24px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                smart_toy
              </span>
              <span className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Ask AI Expert
              </span>
            </button>
          </div>
        </section>

        {/* Recent Inspections */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] leading-[26px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Recent Inspections
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="font-label text-[12px] leading-[16px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer min-h-[44px] inline-flex items-center"
            >
              All Reports
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            {vehicles.length === 0 ? (
              <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-5 flex flex-col gap-3">
                <div>
                  <h3 className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    No Saved Vehicles Yet
                  </h3>
                  <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                    Search an Indian registration number, enter vehicle details manually, or scan an RC document in Check Docs to start your inspection dossier.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenManualEntry(plateInput)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-xs font-semibold cursor-pointer"
                  >
                    Enter Details Manually
                  </button>
                  <button
                    type="button"
                    onClick={onLoadDemoVehicles}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-xs font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
                  >
                    Load Sample Showcase (DEMO)
                  </button>
                </div>
              </div>
            ) : (
              vehicles.map((vehicle) => {
                const metrics = calculateVehicleMetrics(vehicle);
                const isVerified = metrics.statusLabel === 'Verified';
                const isHighRisk = metrics.statusLabel === 'High Risk';
                const sourceText =
                  vehicle.dataSource === 'verified'
                    ? 'Provider Verified'
                    : vehicle.dataSource === 'user_entered'
                      ? 'User-Entered'
                      : 'DEMO — Sample Dataset';

              return (
                <button
                  key={vehicle.id}
                  type="button"
                  onClick={() => onSelectVehicleAndNavigate(vehicle.id, 'intel')}
                  className="w-full text-left bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-3 flex items-center gap-4 hover:border-light-primary/50 dark:hover:border-dark-primary/50 transition-colors cursor-pointer"
                >
                  <SafeImage
                    src={vehicle.imageUrl}
                    alt={vehicle.title}
                    className="w-20 h-16 sm:w-24 sm:h-18 rounded-lg object-cover shrink-0"
                    fallbackLabel={vehicle.make}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-title text-[16px] leading-[24px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {vehicle.title}
                      </h3>
                      <span className="hidden sm:inline font-mono text-xs font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        Ask {formatLakhs(vehicle.sellerAskingInr)}
                      </span>
                    </div>
                    <p className="font-mono text-[12px] leading-[16px] font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {vehicle.registrationNumber} · {metrics.healthScore}/100 · {sourceText}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[12px] font-semibold">
                      <span
                        className={
                          isVerified
                            ? 'text-success dark:text-emerald-400'
                            : isHighRisk
                              ? 'text-danger dark:text-red-400'
                              : 'text-warning dark:text-amber-400'
                        }
                      >
                        {metrics.statusLabel}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        ·
                      </span>
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">
                        {vehicle.odometerKm.toLocaleString('en-IN')} km · {vehicle.city}
                      </span>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </button>
              );
            })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
