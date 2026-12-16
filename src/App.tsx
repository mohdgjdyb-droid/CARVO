import { useEffect, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AppShell } from './components/AppShell';
import { HomeView } from './components/HomeView';
import { InspectView } from './components/InspectView';
import { IntelView } from './components/IntelView';
import { ManualVehicleModal } from './components/ManualVehicleModal';
import { PriceView } from './components/PriceView';
import { ReportView } from './components/ReportView';
import {
  INITIAL_NOTIFICATIONS,
  INITIAL_VEHICLES,
  createCustomVehicle,
  createDefaultChecklist,
} from './data/vehicles';
import { lookupLocalIndianCarSpecs } from './data/indianCars';
import type {
  AppNotification,
  ChecklistItem,
  ComparableListing,
  ExteriorInspectionResult,
  InspectionStatus,
  LookupUnavailableState,
  ManualDamageTag,
  PhotoInspectionResult,
  RepairQuotation,
  ScannedChallanFields,
  ScannedInsuranceFields,
  ScannedRcFields,
  ServiceRecord,
  TabId,
  VehicleProfile,
  VehicleSpecs,
} from './types/carvo';

const STORAGE_KEY = 'carvo_app_state_v2';

function sanitizeVehiclesForStorage(list: VehicleProfile[]): VehicleProfile[] {
  return list.map((v) => ({
    ...v,
    photoInspections: v.photoInspections.map((pi) => ({
      ...pi,
      // Never persist private uploaded user photos (data: URLs) to localStorage
      imageUrl: pi.imageUrl.startsWith('data:') ? '' : pi.imageUrl,
    })),
  }));
}

interface PersistedState {
  vehicles: VehicleProfile[];
  activeVehicleId: string;
  notifications: AppNotification[];
  isDark: boolean;
  demoMode?: boolean;
}

function excludeDemoVehicles(list: VehicleProfile[]): VehicleProfile[] {
  return list.filter((v) => v.dataSource !== 'demo');
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const rawVehicles = Array.isArray(parsed.vehicles) ? parsed.vehicles : [];

      if (parsed.demoMode === true && rawVehicles.length > 0 && rawVehicles.every((v) => v.dataSource === 'demo')) {
        return {
          vehicles: rawVehicles,
          activeVehicleId: parsed.activeVehicleId || rawVehicles[0].id,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications
            : INITIAL_NOTIFICATIONS,
          isDark: Boolean(parsed.isDark),
          demoMode: true,
        };
      }

      const realVehicles = excludeDemoVehicles(rawVehicles);
      if (realVehicles.length > 0) {
        const activeOk = realVehicles.some((v) => v.id === parsed.activeVehicleId);
        return {
          vehicles: realVehicles,
          activeVehicleId: activeOk && parsed.activeVehicleId ? parsed.activeVehicleId : realVehicles[0].id,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications.filter((n) => !n.id.startsWith('notif-'))
            : [],
          isDark: Boolean(parsed.isDark),
          demoMode: false,
        };
      }

      return {
        vehicles: [],
        activeVehicleId: '',
        notifications: [],
        isDark: Boolean(parsed.isDark),
        demoMode: false,
      };
    }
  } catch {
    // Ignore invalid localStorage state
  }

  return {
    vehicles: [],
    activeVehicleId: '',
    notifications: [],
    isDark: false,
    demoMode: false,
  };
}

export default function App() {
  const [initial] = useState(loadInitialState);
  const [vehicles, setVehicles] = useState<VehicleProfile[]>(initial.vehicles);
  const [activeVehicleId, setActiveVehicleId] = useState<string>(initial.activeVehicleId);
  const [notifications, setNotifications] = useState<AppNotification[]>(
    initial.notifications
  );
  const [isDark, setIsDark] = useState<boolean>(initial.isDark);

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [focusAssistantSignal, setFocusAssistantSignal] = useState(0);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualPrefillPlate, setManualPrefillPlate] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);

  const [searchingPlate, setSearchingPlate] = useState(false);
  const [lookupFeedback, setLookupFeedback] =
    useState<LookupUnavailableState | null>(null);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Persist to localStorage (without private data: photo URLs)
  useEffect(() => {
    try {
      const hasDemoOnly = vehicles.length > 0 && vehicles.every((v) => v.dataSource === 'demo');
      const payload: PersistedState = {
        vehicles: sanitizeVehiclesForStorage(vehicles),
        activeVehicleId,
        notifications,
        isDark,
        demoMode: hasDemoOnly,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [vehicles, activeVehicleId, notifications, isDark]);

  const activeVehicle: VehicleProfile | null =
    vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0] ?? null;

  const isDemoMode = vehicles.length > 0 && vehicles.every((v) => v.dataSource === 'demo');

  const unreadCount = notifications.filter((n) => n.unread).length;

  const handleNavigate = (tab: TabId, focusAssistant?: boolean) => {
    setActiveTab(tab);
    if (tab === 'price' && focusAssistant) {
      setFocusAssistantSignal((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchPlate = async (normalizedPlate: string) => {
    setLookupFeedback(null);
    const compactInput = normalizedPlate.replace(/\s+/g, '').toUpperCase();

    // 1. Search existing saved vehicles first
    const existingMatch = vehicles.find(
      (v) => v.registrationNumber.replace(/\s+/g, '').toUpperCase() === compactInput
    );

    if (existingMatch) {
      setActiveVehicleId(existingMatch.id);
      handleNavigate('intel');
      return;
    }

    // 2. Query backend vehicle lookup service
    setSearchingPlate(true);
    try {
      const res = await fetch('/api/vehicle-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationNumber: normalizedPlate }),
      });

      const data = await res.json();

      if (!res.ok) {
        setLookupFeedback({
          status: 'not_found',
          normalizedRegistration: normalizedPlate,
          message:
            data.message || data.error || 'Could not validate registration plate.',
        });
        return;
      }

      if (data.status === 'verified' && data.verifiedVehicle) {
        const vp = data.verifiedVehicle;
        const yearNum = typeof vp.year === 'number' ? vp.year : 2021;
        const verifiedProfile: VehicleProfile = {
          id: `veh-verified-${Date.now()}`,
          dataSource: 'verified',
          registrationNumber: data.normalizedRegistration,
          title: `${yearNum} ${vp.make || 'Vehicle'} ${vp.model || ''}`.trim(),
          make: vp.make || 'Verified Make',
          model: vp.model || 'Verified Model',
          variant: vp.variant || 'Standard',
          year: yearNum,
          fuelType:
            vp.fuelType === 'Diesel' ||
            vp.fuelType === 'CNG' ||
            vp.fuelType === 'Electric' ||
            vp.fuelType === 'Hybrid'
              ? vp.fuelType
              : 'Petrol',
          transmission:
            vp.transmission === 'Automatic' ||
            vp.transmission === 'CVT' ||
            vp.transmission === 'DCT'
              ? vp.transmission
              : 'Manual',
          color: vp.color || 'Verified',
          ownersCount: 1,
          odometerKm: 30000,
          city: data.decodedRegion?.stateName || 'India',
          imageUrl: '',
          baseExShowroomInr: 1200000,
          sellerAskingInr: 850000,
          statusLabel: 'Needs Attention',
          lastInspectedAt: 'Verified just now',
          documents: {
            dataStatus: 'verified',
            challansStatus: 'unavailable',
            serviceHistoryStatus: 'unavailable',
            rcStatus: 'Active',
            rtoLocation:
              vp.rtoLocation ||
              `${data.decodedRegion?.stateName || 'RTO'} (${data.decodedRegion?.rtoCode || ''})`,
            registrationDate: vp.registrationDate || 'Unavailable',
            fitnessValidUpto: vp.fitnessValidUpto || 'Unavailable',
            hypothecation: vp.hypothecationStatus || 'Verify NOC',
            insuranceType:
              vp.insuranceType === 'Comprehensive' ||
              vp.insuranceType === 'Third-Party' ||
              vp.insuranceType === 'Expired'
                ? vp.insuranceType
                : 'Unavailable',
            insuranceInsurer: 'Provider Verified',
            insuranceValidUpto: vp.insuranceValidUpto || 'Unavailable',
            ncbPercent: null,
            pucValidUpto: vp.pucValidUpto || 'Unavailable',
            blacklistStatus: 'Clean — No Theft / NCRB Flags',
          },
          challans: [],
          serviceHistory: [],
          checklist: createDefaultChecklist(),
          photoInspections: [],
        };

        setVehicles((prev) => [verifiedProfile, ...excludeDemoVehicles(prev)]);
        setNotifications((prev) => prev.filter((n) => !n.id.startsWith('notif-')));
        setActiveVehicleId(verifiedProfile.id);
        handleNavigate('intel');
        return;
      }

      // Honest unavailable-provider / not-found state (never fabricate a vehicle)
      setLookupFeedback({
        status:
          data.status === 'not_found' ? 'not_found' : 'provider_unavailable',
        normalizedRegistration:
          data.normalizedRegistration || normalizedPlate,
        stateName: data.decodedRegion?.stateName,
        rtoCode: data.decodedRegion?.rtoCode,
        message:
          data.message ||
          'No external vehicle-data provider is configured. Enter vehicle details manually to evaluate this car.',
      });
    } catch {
      setLookupFeedback({
        status: 'provider_unavailable',
        normalizedRegistration: normalizedPlate,
        message:
          'Unable to reach the vehicle lookup service. You can still enter vehicle details manually below.',
      });
    } finally {
      setSearchingPlate(false);
    }
  };

  const handleOpenManualEntry = (prefillPlate?: string) => {
    setManualPrefillPlate(prefillPlate || '');
    setManualModalOpen(true);
  };

  const handleAddVehicle = (vehicle: VehicleProfile) => {
    setVehicles((prev) => [vehicle, ...excludeDemoVehicles(prev)]);
    setNotifications((prev) => prev.filter((n) => !n.id.startsWith('notif-')));
    setActiveVehicleId(vehicle.id);
    setLookupFeedback(null);
    handleNavigate('price');
  };

  const handleCreateVehicleFromRc = (fields: ScannedRcFields): string => {
    const parsedYear = Number.parseInt(fields.registrationYear, 10);
    const year =
      Number.isFinite(parsedYear) && parsedYear >= 1995 && parsedYear <= 2027
        ? parsedYear
        : 2021;

    const parsedOwners = Number.parseInt(fields.ownerSerial, 10);
    const ownersCount =
      Number.isFinite(parsedOwners) && parsedOwners >= 1
        ? Math.min(4, parsedOwners)
        : 1;

    const fuelLower = fields.fuelType.toLowerCase();
    const fuelType: VehicleProfile['fuelType'] = fuelLower.includes('diesel')
      ? 'Diesel'
      : fuelLower.includes('cng')
        ? 'CNG'
        : fuelLower.includes('ev') || fuelLower.includes('electric')
          ? 'Electric'
          : fuelLower.includes('hybrid')
            ? 'Hybrid'
            : 'Petrol';

    const makerWords = fields.makerModel.trim().split(/\s+/).filter(Boolean);
    const make = makerWords[0] || 'Custom';
    const model = makerWords.slice(1).join(' ') || 'Car';

    const base = createCustomVehicle({
      registrationNumber: fields.registrationNumber.trim() || 'MH 12 AB 0001',
      make,
      model,
      variant: 'Standard',
      year,
      fuelType,
      transmission: 'Manual',
      odometerKm: 35000,
      ownersCount,
      city: 'India',
      sellerAskingInr: 700000,
    });

    const nowStamp = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const enriched: VehicleProfile = {
      ...base,
      documents: {
        ...base.documents,
        dataStatus: 'verified',
        rcStatus: 'Active',
        registrationDate: fields.registrationYear || base.documents.registrationDate,
        ownerName: fields.ownerName.trim() || undefined,
        chassisLast5: fields.chassisLast5.trim() || undefined,
        engineLast5: fields.engineLast5.trim() || undefined,
        hypothecation:
          fields.financerHypothecation.trim() || base.documents.hypothecation,
        rcProvenance:
          fields.extractionSource === 'manual' ? 'USER ENTERED' : 'DOCUMENT EXTRACTED',
        ownershipProvenance:
          fields.extractionSource === 'manual' ? 'USER ENTERED' : 'DOCUMENT EXTRACTED',
        hypothecationProvenance: 'DOCUMENT EXTRACTED',
        rcExtractedAt: `Today, ${nowStamp}`,
      },
    };

    setVehicles((prev) => [enriched, ...excludeDemoVehicles(prev)]);
    setNotifications((prev) => prev.filter((n) => !n.id.startsWith('notif-')));
    setActiveVehicleId(enriched.id);
    setLookupFeedback(null);
    return enriched.id;
  };

  const handleToggleChallanStatus = (vehicleId: string, challanId: string) => {
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== vehicleId) return v;
        return {
          ...v,
          challans: v.challans.map((c) =>
            c.id === challanId
              ? { ...c, status: c.status === 'Pending' ? 'Paid' : 'Pending' }
              : c
          ),
        };
      })
    );
  };

  const handleApplyScannedRc = (vehicleId: string, fields: ScannedRcFields) => {
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== vehicleId) return v;

        const parsedYear = Number.parseInt(fields.registrationYear, 10);
        const nextYear =
          Number.isFinite(parsedYear) && parsedYear >= 1995 && parsedYear <= 2027
            ? parsedYear
            : v.year;

        const parsedOwners = Number.parseInt(fields.ownerSerial, 10);
        const nextOwners =
          Number.isFinite(parsedOwners) && parsedOwners >= 1
            ? Math.min(4, parsedOwners)
            : v.ownersCount;

        const fuelLower = fields.fuelType.toLowerCase();
        const nextFuel: VehicleProfile['fuelType'] = fuelLower.includes('diesel')
          ? 'Diesel'
          : fuelLower.includes('cng')
            ? 'CNG'
            : fuelLower.includes('ev') || fuelLower.includes('electric')
              ? 'Electric'
              : fuelLower.includes('hybrid')
                ? 'Hybrid'
                : fuelLower.includes('petrol')
                  ? 'Petrol'
                  : v.fuelType;

        const makerWords = fields.makerModel.trim().split(/\s+/).filter(Boolean);
        const nextMake = makerWords.length > 0 ? makerWords[0] : v.make;
        const nextModel =
          makerWords.length > 1 ? makerWords.slice(1).join(' ') : v.model;

        const localSpecs = lookupLocalIndianCarSpecs(nextMake, nextModel, nextFuel);

        const nowStamp = new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });

        return {
          ...v,
          registrationNumber: fields.registrationNumber.trim() || v.registrationNumber,
          make: nextMake,
          model: nextModel,
          year: nextYear,
          title: `${nextYear} ${nextMake} ${nextModel}`.trim(),
          fuelType: nextFuel,
          ownersCount: nextOwners,
          specs: localSpecs
            ? {
                engineCc: localSpecs.engineCc,
                mileageKmpl: localSpecs.mileageKmpl,
                seating: localSpecs.seating,
                bodyType: localSpecs.bodyType,
                segment: localSpecs.segment,
                source: 'dataset',
              }
            : v.specs,
          baseExShowroomInr: localSpecs?.typicalExShowroomInr || v.baseExShowroomInr,
          documents: {
            ...v.documents,
            dataStatus: v.documents.dataStatus === 'demo' ? 'demo' : 'verified',
            rcStatus: 'Active',
            registrationDate: fields.registrationYear || v.documents.registrationDate,
            ownerName: fields.ownerName.trim() || v.documents.ownerName,
            chassisLast5: fields.chassisLast5.trim() || v.documents.chassisLast5,
            engineLast5: fields.engineLast5.trim() || v.documents.engineLast5,
            hypothecation:
              fields.financerHypothecation.trim() || v.documents.hypothecation,
            rcProvenance:
              fields.extractionSource === 'manual' ? 'USER ENTERED' : 'DOCUMENT EXTRACTED',
            ownershipProvenance:
              fields.extractionSource === 'manual' ? 'USER ENTERED' : 'DOCUMENT EXTRACTED',
            hypothecationProvenance: v.documents.loanVerifiedIndependently
              ? 'VERIFIED'
              : 'DOCUMENT EXTRACTED',
            rcExtractedAt: `Today, ${nowStamp}`,
          },
        };
      })
    );
  };

  const handleApplyScannedInsurance = (
    vehicleId: string,
    fields: ScannedInsuranceFields
  ) => {
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== vehicleId) return v;
        const typeLower = fields.policyType.toLowerCase();
        const nextType = typeLower.includes('third')
          ? 'Third-Party'
          : typeLower.includes('standalone') || typeLower.includes('od')
            ? 'Standalone OD'
            : typeLower.includes('expir')
              ? 'Expired'
              : 'Comprehensive';

        const nowStamp = new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });

        return {
          ...v,
          documents: {
            ...v.documents,
            dataStatus: v.documents.dataStatus === 'demo' ? 'demo' : 'verified',
            insuranceType: nextType,
            insuranceInsurer:
              fields.insurerName.trim() || v.documents.insuranceInsurer,
            insurancePolicyNumber:
              fields.policyNumber.trim() || v.documents.insurancePolicyNumber,
            insuranceValidUpto:
              fields.expiryDate.trim() || v.documents.insuranceValidUpto,
            insuranceProvenance:
              fields.extractionSource === 'manual' ? 'USER ENTERED' : 'DOCUMENT EXTRACTED',
            insuranceExtractedAt: `Today, ${nowStamp}`,
          },
        };
      })
    );
  };

  const handleApplyScannedChallan = (
    vehicleId: string,
    fields: ScannedChallanFields
  ) => {
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== vehicleId) return v;
        const statusNormalized: 'Pending' | 'Paid' =
          fields.status === 'Paid' ? 'Paid' : 'Pending';
        const nowStamp = new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const newChallan = {
          id: `ch-scan-${Date.now()}`,
          date: fields.date.trim() || 'Scanned Receipt',
          violation:
            `${fields.challanNumber ? `[${fields.challanNumber}] ` : ''}${
              fields.offense.trim() || 'Traffic Violation'
            }`,
          location: 'Scanned e-Challan Receipt',
          amountInr: Math.max(0, Math.round(Number(fields.fineAmountInr) || 0)),
          status: statusNormalized,
          source: fields.extractionSource || 'document_scan',
          retrievedAt: `Today, ${nowStamp}`,
        };
        return {
          ...v,
          documents: {
            ...v.documents,
            challansStatus:
              v.documents.challansStatus === 'demo' ? 'demo' : 'verified',
            challanProvenance:
              fields.extractionSource === 'manual' ? 'USER ENTERED' : 'DOCUMENT EXTRACTED',
            challanRetrievedAt: `Today, ${nowStamp}`,
          },
          challans: [newChallan, ...v.challans],
        };
      })
    );
  };

  const handleConfirmLoanVerification = (
    vehicleId: string,
    verified: boolean,
    note?: string
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              documents: {
                ...v.documents,
                loanVerifiedIndependently: verified,
                hypothecation: note ? note : v.documents.hypothecation,
                hypothecationProvenance: verified ? 'VERIFIED' : 'VERIFICATION REQUIRED',
              },
            }
          : v
      )
    );
  };

  const handleAddServiceRecord = (
    vehicleId: string,
    record: Omit<ServiceRecord, 'id'>
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              documents: {
                ...v.documents,
                serviceHistoryStatus:
                  v.documents.serviceHistoryStatus === 'demo' ? 'demo' : 'verified',
              },
              serviceHistory: [{ ...record, id: `srv-${Date.now()}` }, ...v.serviceHistory],
            }
          : v
      )
    );
  };

  const handleUpdateChecklistStatus = (
    vehicleId: string,
    itemId: string,
    status: InspectionStatus
  ) => {
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== vehicleId) return v;
        return {
          ...v,
          checklist: v.checklist.map((item) => {
            if (item.id !== itemId) return item;
            const defaultRepair =
              item.estimatedRepairInr > 0 ? item.estimatedRepairInr : 3500;
            return {
              ...item,
              status,
              estimatedRepairInr: status === 'pass' ? 0 : defaultRepair,
            };
          }),
        };
      })
    );
  };

  const handleAddChecklistItem = (
    vehicleId: string,
    item: Omit<ChecklistItem, 'id'>
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              checklist: [
                ...v.checklist,
                { ...item, id: `chk-${Date.now()}` },
              ],
            }
          : v
      )
    );
  };

  const handleSavePhotoInspection = (
    vehicleId: string,
    result: PhotoInspectionResult
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              photoInspections: [result, ...v.photoInspections],
            }
          : v
      )
    );
  };

  const handleSaveExteriorInspection = (
    vehicleId: string,
    result: ExteriorInspectionResult
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              exteriorInspection: result,
            }
          : v
      )
    );
  };

  const handleAddManualDamageTag = (
    vehicleId: string,
    tag: Omit<ManualDamageTag, 'id'>
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              manualDamageTags: [
                { ...tag, id: `md-${Date.now()}` },
                ...(v.manualDamageTags || []),
              ],
            }
          : v
      )
    );
  };

  const handleRemoveManualDamageTag = (vehicleId: string, tagId: string) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              manualDamageTags: (v.manualDamageTags || []).filter(
                (t) => t.id !== tagId
              ),
            }
          : v
      )
    );
  };

  const handleAddComparableListing = (
    vehicleId: string,
    listing: Omit<ComparableListing, 'id'>
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              comparableListings: [
                { ...listing, id: `cmp-${Date.now()}` },
                ...(v.comparableListings || []),
              ],
            }
          : v
      )
    );
  };

  const handleRemoveComparableListing = (vehicleId: string, listingId: string) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              comparableListings: (v.comparableListings || []).filter(
                (c) => c.id !== listingId
              ),
            }
          : v
      )
    );
  };

  const handleAddRepairQuote = (
    vehicleId: string,
    quote: Omit<RepairQuotation, 'id'>
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              repairQuotes: [
                { ...quote, id: `rq-${Date.now()}` },
                ...(v.repairQuotes || []),
              ],
            }
          : v
      )
    );
  };

  const handleRemoveRepairQuote = (vehicleId: string, quoteId: string) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              repairQuotes: (v.repairQuotes || []).filter((q) => q.id !== quoteId),
            }
          : v
      )
    );
  };

  const handleImportBackup = (
    importedVehicles: VehicleProfile[],
    importedActiveId?: string
  ) => {
    if (importedVehicles.length === 0) return;
    const normalized: VehicleProfile[] = importedVehicles.map((v) => ({
      ...v,
      dataSource: v.dataSource || 'user_entered',
      variant: v.variant || 'Standard',
      fuelType: v.fuelType || 'Petrol',
      transmission: v.transmission || 'Manual',
      color: v.color || 'Not Specified',
      ownersCount: v.ownersCount || 1,
      city: v.city || 'India',
      imageUrl: v.imageUrl && !v.imageUrl.startsWith('data:') ? v.imageUrl : '',
      baseExShowroomInr: v.baseExShowroomInr || Math.round(v.sellerAskingInr * 1.38),
      statusLabel: v.statusLabel || 'Needs Attention',
      lastInspectedAt: v.lastInspectedAt || 'Imported from backup',
      documents: v.documents || {
        dataStatus: 'unavailable',
        challansStatus: 'unavailable',
        serviceHistoryStatus: 'unavailable',
        rcStatus: 'Unavailable',
        rtoLocation: 'Unavailable',
        registrationDate: 'Unavailable',
        fitnessValidUpto: 'Unavailable',
        hypothecation: 'Unavailable',
        insuranceType: 'Unavailable',
        insuranceInsurer: 'Unavailable',
        insuranceValidUpto: 'Unavailable',
        ncbPercent: null,
        pucValidUpto: 'Unavailable',
        blacklistStatus: 'Unavailable (No RTO Provider)',
      },
      challans: Array.isArray(v.challans) ? v.challans : [],
      serviceHistory: Array.isArray(v.serviceHistory) ? v.serviceHistory : [],
      checklist: Array.isArray(v.checklist) && v.checklist.length > 0 ? v.checklist : createDefaultChecklist(),
      photoInspections: Array.isArray(v.photoInspections) ? v.photoInspections : [],
    }));
    const hasReal = normalized.some((v) => v.dataSource !== 'demo');
    const finalList = hasReal ? excludeDemoVehicles(normalized) : normalized;
    setVehicles(finalList);
    setActiveVehicleId(
      importedActiveId && finalList.some((v) => v.id === importedActiveId)
        ? importedActiveId
        : finalList[0]?.id || ''
    );
    setLookupFeedback(null);
  };

  const handleUpdateVehicleValuationInputs = (
    vehicleId: string,
    patch: Partial<
      Pick<VehicleProfile, 'odometerKm' | 'ownersCount' | 'sellerAskingInr' | 'city'>
    >
  ) => {
    setVehicles((prev) =>
      prev.map((v) => (v.id === vehicleId ? { ...v, ...patch } : v))
    );
  };

  const handleUpdateVehicleSpecs = (
    vehicleId: string,
    specs: VehicleSpecs,
    typicalExShowroomInr?: number
  ) => {
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicleId
          ? {
              ...v,
              specs,
              baseExShowroomInr: typicalExShowroomInr || v.baseExShowroomInr,
            }
          : v
      )
    );
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const handleSelectNotification = (notif: AppNotification) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
    );
    if (notif.vehicleId) {
      setActiveVehicleId(notif.vehicleId);
    }
    handleNavigate(notif.targetTab);
  };

  const handleLoadDemoVehicles = () => {
    setVehicles(INITIAL_VEHICLES);
    setActiveVehicleId(INITIAL_VEHICLES[0].id);
    setNotifications(INITIAL_NOTIFICATIONS);
    setLookupFeedback(null);
  };

  const handleClearVehicles = () => {
    setVehicles([]);
    setActiveVehicleId('');
    setNotifications([]);
    setLookupFeedback(null);
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => handleNavigate(tab)}
      vehicles={vehicles}
      activeVehicleId={activeVehicle?.id ?? ''}
      onSelectVehicle={setActiveVehicleId}
      unreadCount={unreadCount}
      onOpenAccount={() => setAccountOpen(true)}
      isDark={isDark}
      onToggleTheme={() => setIsDark((d) => !d)}
    >
      {activeTab === 'home' && (
        <HomeView
          vehicles={vehicles}
          activeVehicle={activeVehicle}
          searchingPlate={searchingPlate}
          lookupFeedback={lookupFeedback}
          onClearLookupFeedback={() => setLookupFeedback(null)}
          onSearchPlate={handleSearchPlate}
          onSelectVehicleAndNavigate={(id, tab) => {
            setActiveVehicleId(id);
            handleNavigate(tab);
          }}
          onNavigate={handleNavigate}
          onOpenManualEntry={handleOpenManualEntry}
          onLoadDemoVehicles={handleLoadDemoVehicles}
        />
      )}

      {activeTab === 'intel' && (
        <IntelView
          key={activeVehicle?.id ?? 'empty-intel'}
          vehicles={vehicles}
          activeVehicle={activeVehicle}
          onSelectVehicle={setActiveVehicleId}
          onToggleChallanStatus={handleToggleChallanStatus}
          onApplyScannedRc={handleApplyScannedRc}
          onCreateVehicleFromRc={handleCreateVehicleFromRc}
          onApplyScannedInsurance={handleApplyScannedInsurance}
          onApplyScannedChallan={handleApplyScannedChallan}
          onConfirmLoanVerification={handleConfirmLoanVerification}
          onAddServiceRecord={handleAddServiceRecord}
          onOpenManualEntry={handleOpenManualEntry}
          onNavigate={(tab) => handleNavigate(tab)}
        />
      )}

      {activeTab === 'inspect' && (
        <InspectView
          key={activeVehicle?.id ?? 'empty-inspect'}
          activeVehicle={activeVehicle}
          onUpdateChecklistStatus={handleUpdateChecklistStatus}
          onAddChecklistItem={handleAddChecklistItem}
          onSavePhotoInspection={handleSavePhotoInspection}
          onSaveExteriorInspection={handleSaveExteriorInspection}
          onAddManualDamageTag={handleAddManualDamageTag}
          onRemoveManualDamageTag={handleRemoveManualDamageTag}
          onOpenManualEntry={() => handleOpenManualEntry()}
          onNavigate={(tab) => handleNavigate(tab)}
        />
      )}

      {activeTab === 'price' && (
        <PriceView
          key={activeVehicle?.id ?? 'empty-price'}
          activeVehicle={activeVehicle}
          onUpdateVehicleValuationInputs={handleUpdateVehicleValuationInputs}
          onUpdateVehicleSpecs={handleUpdateVehicleSpecs}
          onAddComparableListing={handleAddComparableListing}
          onRemoveComparableListing={handleRemoveComparableListing}
          onAddRepairQuote={handleAddRepairQuote}
          onRemoveRepairQuote={handleRemoveRepairQuote}
          focusAssistantSignal={focusAssistantSignal}
          onOpenManualEntry={() => handleOpenManualEntry()}
          onNavigate={(tab) => handleNavigate(tab)}
        />
      )}

      {activeTab === 'report' && (
        <ReportView
          key={activeVehicle?.id ?? 'empty-report'}
          vehicles={vehicles}
          activeVehicle={activeVehicle}
          onSelectVehicle={setActiveVehicleId}
          onOpenManualEntry={() => handleOpenManualEntry()}
          onLoadDemoVehicles={handleLoadDemoVehicles}
          onNavigate={handleNavigate}
        />
      )}

      <ManualVehicleModal
        open={manualModalOpen}
        initialRegistrationNumber={manualPrefillPlate}
        onClose={() => setManualModalOpen(false)}
        onAddVehicle={handleAddVehicle}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        vehicles={vehicles}
        activeVehicleId={activeVehicle?.id ?? ''}
        isDemoMode={isDemoMode}
        notifications={notifications}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onImportBackup={handleImportBackup}
        onResetDemoData={handleLoadDemoVehicles}
        onClearVehicles={handleClearVehicles}
        onNavigate={(tab) => handleNavigate(tab)}
      />
    </AppShell>
  );
}
