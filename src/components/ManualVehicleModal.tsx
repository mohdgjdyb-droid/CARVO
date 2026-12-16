import { useEffect, useState, type FormEvent } from 'react';
import { validateAndNormalizeRegistration } from '../../shared/registration';
import { createCustomVehicle } from '../data/vehicles';
import type { VehicleProfile } from '../types/carvo';

interface ManualVehicleModalProps {
  open: boolean;
  initialRegistrationNumber?: string;
  onClose: () => void;
  onAddVehicle: (vehicle: VehicleProfile) => void;
}

export function ManualVehicleModal({
  open,
  initialRegistrationNumber,
  onClose,
  onAddVehicle,
}: ManualVehicleModalProps) {
  const [registrationNumber, setRegistrationNumber] = useState(
    initialRegistrationNumber || ''
  );
  const [regError, setRegError] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [variant, setVariant] = useState('');
  const [year, setYear] = useState('2021');
  const [fuelType, setFuelType] = useState<VehicleProfile['fuelType']>('Petrol');
  const [transmission, setTransmission] =
    useState<VehicleProfile['transmission']>('Manual');
  const [odometerKm, setOdometerKm] = useState('35000');
  const [ownersCount, setOwnersCount] = useState('1');
  const [city, setCity] = useState('');
  const [sellerAskingInr, setSellerAskingInr] = useState('850000');

  useEffect(() => {
    if (open) {
      setRegistrationNumber(initialRegistrationNumber || '');
      setRegError('');
    }
  }, [open, initialRegistrationNumber]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateAndNormalizeRegistration(registrationNumber);
    if (!validation.valid) {
      setRegError(validation.error || 'Enter a valid Indian registration number.');
      return;
    }

    const vehicle = createCustomVehicle({
      registrationNumber: validation.normalized,
      make: make.trim() || 'Unknown Make',
      model: model.trim() || 'Model',
      variant: variant.trim() || 'Standard',
      year: Math.min(2026, Math.max(2005, Number(year) || 2021)),
      fuelType,
      transmission,
      odometerKm: Math.max(500, Number(odometerKm) || 35000),
      ownersCount: Math.max(1, Number(ownersCount) || 1),
      city: city.trim() || validation.stateName || 'India',
      sellerAskingInr: Math.max(100000, Number(sellerAskingInr) || 850000),
    });
    onAddVehicle(vehicle);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-entry-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <h2
              id="manual-entry-title"
              className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface"
            >
              Enter Vehicle Details Manually
            </h2>
            <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Saved as user-entered specs for valuation, AI photo inspection & walkaround. RTO records remain marked unavailable until verified.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Registration Number
            </span>
            <input
              type="text"
              required
              placeholder="MH 12 TR 4829"
              value={registrationNumber}
              onChange={(e) => {
                setRegistrationNumber(e.target.value.toUpperCase());
                if (regError) setRegError('');
              }}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm uppercase text-light-on-surface dark:text-dark-on-surface"
            />
            {regError && (
              <span role="alert" className="text-xs font-medium text-danger dark:text-red-400">
                {regError}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Make
            </span>
            <input
              type="text"
              required
              placeholder="e.g. Tata, Hyundai, Maruti"
              value={make}
              onChange={(e) => setMake(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Model
            </span>
            <input
              type="text"
              required
              placeholder="e.g. Nexon, Creta, Swift"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Variant
            </span>
            <input
              type="text"
              placeholder="e.g. XZ+, SX(O), VXi"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Manufacturing Year
            </span>
            <input
              type="number"
              min={2005}
              max={2026}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Fuel Type
            </span>
            <select
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value as VehicleProfile['fuelType'])}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="Petrol">Petrol</option>
              <option value="Diesel">Diesel</option>
              <option value="CNG">CNG</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Electric">Electric</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Transmission
            </span>
            <select
              value={transmission}
              onChange={(e) =>
                setTransmission(e.target.value as VehicleProfile['transmission'])
              }
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="Manual">Manual</option>
              <option value="Automatic">Automatic</option>
              <option value="CVT">CVT</option>
              <option value="DCT">DCT</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Odometer (km)
            </span>
            <input
              type="number"
              min={100}
              step={500}
              value={odometerKm}
              onChange={(e) => setOdometerKm(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Owners
            </span>
            <select
              value={ownersCount}
              onChange={(e) => setOwnersCount(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="1">1st Owner</option>
              <option value="2">2nd Owner</option>
              <option value="3">3rd Owner</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              City
            </span>
            <input
              type="text"
              placeholder="e.g. Pune, Bengaluru"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              Seller Asking Price (INR)
            </span>
            <input
              type="number"
              min={100000}
              step={5000}
              value={sellerAskingInr}
              onChange={(e) => setSellerAskingInr(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-mono text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </label>

          <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-sm font-semibold text-light-on-surface dark:text-dark-on-surface cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-sm font-semibold cursor-pointer"
            >
              Save & Inspect Vehicle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
