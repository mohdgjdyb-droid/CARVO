import { useRef, useState, type ChangeEvent } from 'react';
import { USER_PROFILE } from '../data/vehicles';
import type { AppNotification, TabId, VehicleProfile } from '../types/carvo';
import { BackupStateSchema } from '../utils/documentSchemas';
import { SafeImage } from './CarvoLogo';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  vehicles: VehicleProfile[];
  activeVehicleId: string;
  isDemoMode: boolean;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onSelectNotification: (notif: AppNotification) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onImportBackup: (vehicles: VehicleProfile[], activeVehicleId?: string) => void;
  onResetDemoData: () => void;
  onClearVehicles: () => void;
  onNavigate: (tab: TabId) => void;
}

export function AccountModal({
  open,
  onClose,
  vehicles,
  activeVehicleId,
  isDemoMode,
  notifications,
  onMarkAllRead,
  onSelectNotification,
  isDark,
  onToggleTheme,
  onImportBackup,
  onResetDemoData,
  onClearVehicles,
}: AccountModalProps) {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [backupMessage, setBackupMessage] = useState('');
  const [backupError, setBackupError] = useState('');

  if (!open) return null;

  const handleExportJson = () => {
    setBackupError('');
    if (vehicles.length === 0) {
      setBackupError('No saved vehicles to export yet.');
      return;
    }
    const sanitized = vehicles.map((v) => ({
      ...v,
      photoInspections: v.photoInspections.map((pi) => ({
        ...pi,
        imageUrl: pi.imageUrl.startsWith('data:') ? '' : pi.imageUrl,
      })),
    }));
    const payload = {
      exportedAt: new Date().toISOString(),
      activeVehicleId,
      isDark,
      vehicles: sanitized,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CARVO_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('JSON backup downloaded.');
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError('');
    setBackupMessage('');

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validation = BackupStateSchema.safeParse(parsed);
      if (!validation.success) {
        setBackupError('Invalid CARVO JSON backup structure.');
        return;
      }
      onImportBackup(
        validation.data.vehicles as unknown as VehicleProfile[],
        validation.data.activeVehicleId
      );
      setBackupMessage(`Imported ${validation.data.vehicles.length} vehicle dossier(s).`);
    } catch {
      setBackupError('Could not read JSON backup file.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border-l border-light-outline-variant dark:border-dark-outline-variant h-full flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
          <h2
            id="account-drawer-title"
            className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface"
          >
            Account & Alerts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-6">
          {/* Buyer Profile */}
          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
            <SafeImage
              src={USER_PROFILE.avatarUrl}
              alt={USER_PROFILE.name}
              className="w-12 h-12 rounded-full object-cover shrink-0"
              fallbackIcon="person"
            />
            <div className="min-w-0">
              <p className="font-title text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {USER_PROFILE.name}
              </p>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {USER_PROFILE.role} · {USER_PROFILE.city}
              </p>
            </div>
          </div>

          {/* Notifications */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                Inspection & RTO Alerts
              </h3>
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
              >
                Mark all read
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {notifications.length === 0 ? (
                <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant p-3.5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  No alerts right now. Save a vehicle or upload an inspection to see reminders here.
                </p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(n);
                      onClose();
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      n.unread
                        ? 'border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container/20 dark:bg-dark-primary-container/20'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {n.title}
                      </span>
                      <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                        {n.timeAgo}
                      </span>
                    </div>
                    <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                      {n.detail}
                    </p>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* Preferences & Local Backup */}
          <section className="flex flex-col gap-3 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <h3 className="font-headline text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
              Preferences & Backup
            </h3>

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full min-h-[46px] px-4 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-sm font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              <span>Appearance</span>
              <span className="font-semibold text-light-primary dark:text-dark-primary">
                {isDark ? 'Dark Mode' : 'Light Mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="w-full min-h-[46px] px-4 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-sm font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              <span>Export Saved Vehicles (JSON)</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                download
              </span>
            </button>

            <input
              ref={backupInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="w-full min-h-[46px] px-4 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-sm font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              <span>Import Saved Vehicles (JSON)</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                upload_file
              </span>
            </button>

            {backupMessage && (
              <p className="text-xs text-success dark:text-emerald-400 font-medium">
                {backupMessage}
              </p>
            )}
            {backupError && (
              <p className="text-xs text-danger dark:text-red-400 font-medium">
                {backupError}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                onResetDemoData();
                onClose();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-sm font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
            >
              <span>Load Sample Showcase (DEMO)</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                restart_alt
              </span>
            </button>

            {vehicles.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearVehicles();
                  onClose();
                }}
                className="w-full min-h-[46px] px-4 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between text-sm font-medium text-danger dark:text-red-400 hover:bg-danger-container/20 cursor-pointer"
              >
                <span>{isDemoMode ? 'Exit Demo Mode' : 'Clear Saved Vehicles'}</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  delete_sweep
                </span>
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
