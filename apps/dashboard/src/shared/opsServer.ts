// Reference data the Operations dashboard reads from the API: the fleet (vehicles, drivers,
// live positions), the provider directory, the ambulance rate card, the signed-in user's
// profile and their notifications. Nothing here is invented: a value the server does not
// have is shown as 0 or left empty.

import type {
  AmbulanceFleetResource,
  AmbulanceTier,
  CustomerCareNotification,
  PriceConfig,
  ProviderCategory,
  ProviderDirectoryItem,
} from '../features/customer-care/domain/types';
import { authed, apiSignedIn } from './afApiSession';
import { AF_REALTIME_EVENT, readBus } from './afBus';

export interface ApiDirectory {
  providers: { id: string; name: string; group?: string; category?: string; area?: string; city?: string; phone?: string }[];
  drivers?: { id: string; name: string; phone: string; vehicleId?: string | null; availability: string; verification: string; hasLogin?: boolean }[];
  vehicles?: {
    id: string; vehicleNumber: string; name?: string; tier: string; baseLocation?: string; baseCity?: string;
    hasOxygen: boolean; hasVentilator: boolean; hasCardiacMonitor: boolean; availability: string; verification: string;
  }[];
}

export interface ApiLocation {
  driverId: string; driverName: string; availability: string; vehicleId?: string | null; vehicleNumber?: string | null;
  lat: number; lng: number; speedKmh?: number | null; headingDegrees?: number | null; source: string; observedAt: string;
}

export interface ApiNotification {
  id: string; type: string; title: string; message: string; bookingId?: string | null;
  bookingReference?: string | null; read: boolean; createdAt: string;
}

export interface ApiMe { id: string; email: string; name: string; phone?: string | null; role: string; subjectId?: string; preferences?: StaffPreferences }

/** Kept on the server with the account, so they follow the person to any computer. */
export interface StaffPreferences { presence?: 'ONLINE' | 'AWAY' | 'ON_CALL'; dashboardRange?: '7d' | '30d' }

export const PRICING_KEY = 'pricing.ambulance';
const STALE_MS = 10 * 60 * 1000;
/** The Driver app sends a fix every 120 s while on duty; no fix for this long means location is off or the app is closed. */
export const GPS_FRESH_MS = 5 * 60 * 1000;

const cache = {
  directory: { providers: [] } as ApiDirectory,
  locations: [] as ApiLocation[],
  pricing: null as PriceConfig | null,
  pricingUpdatedAt: null as string | null,
  notifications: [] as ApiNotification[],
  me: null as ApiMe | null,
  loadedAt: 0,
  loading: null as Promise<void> | null,
  started: false,
  version: 0,
};

/** A rate card with every amount at 0, used until an admin or supervisor sets the real one. */
export const EMPTY_PRICE_CONFIG: PriceConfig = {
  baseRates: { BASIC: 0, BLS: 0, ALS: 0, ICU: 0, VENTILATOR: 0, NEONATAL: 0 },
  perKmRate: 0,
  baseKmIncluded: 0,
  equipmentRates: { oxygen: 0, ventilator: 0, cardiacMonitor: 0 },
  staffRates: { doctor: 0, paramedic: 0 },
  waitingHourlyRate: 0,
  nightSurchargePercent: 0,
  taxPercent: 0,
  quoteValidityHours: 24,
  agentDiscountLimitPercent: 0,
  standardTerms: '',
};

function warn(error: unknown) {
  console.warn('opsServer:', error instanceof Error ? error.message : String(error));
}

async function get<T>(path: string, fallback: T): Promise<T> {
  try {
    return await authed<T>('GET', path);
  } catch (error) {
    warn(error);
    return fallback;
  }
}

export const opsServerVersion = () => cache.version;

/** Loads (or reloads after `maxAgeMs`) everything above from the server. */
export function loadOpsServer(maxAgeMs = 15000): Promise<void> {
  if (!apiSignedIn()) return Promise.resolve();
  start();
  if (cache.loading) return cache.loading;
  if (Date.now() - cache.loadedAt < maxAgeMs) return Promise.resolve();
  cache.loading = (async () => {
    const [directory, locations, pricing, notifications, me] = await Promise.all([
      get<ApiDirectory>('/api/v1/directory', cache.directory),
      get<{ locations: ApiLocation[] }>('/api/v1/fleet/locations', { locations: cache.locations }),
      get<{ value: PriceConfig | null; updatedAt: string | null }>(`/api/v1/settings/${PRICING_KEY}`, { value: cache.pricing, updatedAt: cache.pricingUpdatedAt }),
      get<{ notifications: ApiNotification[] }>('/api/v1/notifications', { notifications: cache.notifications }),
      get<ApiMe | null>('/api/v1/auth/me', cache.me),
    ]);
    const before = JSON.stringify([cache.directory, cache.locations, cache.pricing, cache.notifications, cache.me]);
    cache.directory = directory;
    cache.locations = locations.locations ?? [];
    cache.pricing = pricing.value ? { ...EMPTY_PRICE_CONFIG, ...pricing.value } : null;
    cache.pricingUpdatedAt = pricing.updatedAt;
    cache.notifications = notifications.notifications ?? [];
    cache.me = me;
    cache.loadedAt = Date.now();
    if (JSON.stringify([cache.directory, cache.locations, cache.pricing, cache.notifications, cache.me]) !== before) cache.version += 1;
    cache.loading = null;
  })();
  return cache.loading;
}

function start() {
  if (cache.started || typeof window === 'undefined') return;
  cache.started = true;
  window.addEventListener(AF_REALTIME_EVENT, (e) => {
    const msg = (e as CustomEvent).detail as { type?: string; driverId?: string };
    if (msg?.type === 'notification' || msg?.type === 'setting.changed' || msg?.type === 'location'
      || msg?.type === 'ops.changed') {
      cache.loadedAt = 0;
    }
  });
}

export function resetOpsServer() {
  cache.directory = { providers: [] };
  cache.locations = [];
  cache.pricing = null;
  cache.notifications = [];
  cache.me = null;
  cache.loadedAt = 0;
  cache.version += 1;
}

export const apiDirectory = () => cache.directory;
export const apiMe = () => cache.me;
/** null until the rate card has been set up in the dashboard. */
export const apiPricing = () => cache.pricing;

export async function savePricing(config: PriceConfig): Promise<void> {
  await authed('PUT', `/api/v1/settings/${PRICING_KEY}`, { value: config });
  cache.pricing = config;
  cache.version += 1;
}

const TIERS: AmbulanceTier[] = ['BASIC', 'BLS', 'ALS', 'ICU', 'VENTILATOR', 'NEONATAL'];
const asTier = (t: string): AmbulanceTier => (TIERS.includes(t?.toUpperCase() as AmbulanceTier) ? (t.toUpperCase() as AmbulanceTier) : 'BLS');

const LIVE_STATUSES = new Set(['ALLOCATED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION']);

const FLEET_KMH = 35; // city ambulance average for the ETA to pickup

const kmBetween = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

/** The driver's latest GPS fix: by driver first (a vehicle without a code is matched by id), then by vehicle. */
export function apiDriverLocation(driverId?: string, vehicleId?: string): ApiLocation | undefined {
  return cache.locations.find((l) => driverId && l.driverId === driverId)
    ?? cache.locations.find((l) => vehicleId && l.vehicleId === vehicleId);
}

/**
 * Vehicles from the database with their linked driver, live position and why they can or cannot take a trip.
 * With a pickup point, distance and ETA come from the driver's last GPS fix (road factor 1.3).
 */
export function apiFleet(pickup?: { lat?: number; lng?: number }): AmbulanceFleetResource[] {
  const { vehicles = [], drivers = [] } = cache.directory;
  const busy = new Set(readBus().filter((b) => LIVE_STATUSES.has(b.status) && b.allocation).map((b) => b.allocation!.vehicleId));
  return vehicles
    .filter((v) => v.verification !== 'rejected' && v.verification !== 'suspended')
    .map((v) => {
      const driver = drivers.find((d) => d.vehicleId === v.id);
      const loc = driver ? apiDriverLocation(driver.id, v.id) : undefined;
      const observed = loc ? new Date(loc.observedAt).getTime() : 0;
      let status: AmbulanceFleetResource['currentStatus'] = 'AVAILABLE';
      let reason = '';
      if (v.availability === 'maintenance') {
        status = 'MAINTENANCE'; reason = 'In maintenance (Admin > Fleet)';
      } else if (busy.has(v.id) || v.availability === 'on_trip' || driver?.availability === 'on_trip') {
        status = 'ON_TRIP'; reason = 'On another booking';
      } else if (!driver) {
        status = 'UNAVAILABLE'; reason = 'No driver linked to this ambulance (Admin > Fleet > Drivers)';
      } else if (driver.hasLogin === false) {
        status = 'UNAVAILABLE'; reason = `${driver.name} has no Driver app sign-in yet`;
      } else if (v.availability !== 'available') {
        status = 'UNAVAILABLE'; reason = 'Ambulance is marked Out of service (Admin > Fleet > Change status)';
      } else if (driver.availability !== 'available') {
        status = 'UNAVAILABLE'; reason = `${driver.name} is off duty in the Driver app`;
      } else if (!loc || Date.now() - observed > GPS_FRESH_MS) {
        status = 'UNAVAILABLE';
        reason = loc
          ? `No GPS from ${driver.name} for ${Math.round((Date.now() - observed) / 60000)} min (location off or app closed)`
          : `No GPS from ${driver.name} yet (location off or app closed)`;
      }
      const known = Boolean(loc && pickup?.lat != null && pickup?.lng != null);
      const km = known ? Math.round(kmBetween(loc!.lat, loc!.lng, pickup!.lat!, pickup!.lng!) * 1.3 * 10) / 10 : 0;
      return {
        id: v.id,
        vehicleNumber: v.vehicleNumber,
        tier: asTier(v.tier),
        driverId: driver?.id ?? '',
        driverName: driver?.name ?? '',
        driverPhone: driver?.phone ?? '',
        currentStatus: status,
        statusReason: reason || undefined,
        baseLocation: v.baseLocation ?? '',
        baseCity: v.baseCity ?? '',
        distanceToPickupKm: km,
        etaMinutes: known ? Math.max(1, Math.round((km / FLEET_KMH) * 60)) : 0,
        distanceKnown: known,
        hasOxygen: v.hasOxygen,
        hasVentilator: v.hasVentilator,
        hasCardiacMonitor: v.hasCardiacMonitor,
        speedKmh: loc?.speedKmh ?? undefined,
        lastTelemetryTime: loc?.observedAt ?? '',
        isStale: !loc || Date.now() - observed > STALE_MS,
      };
    })
    .sort((a, b) => (a.currentStatus === 'AVAILABLE' ? 0 : 1) - (b.currentStatus === 'AVAILABLE' ? 0 : 1)
      || (a.distanceKnown && b.distanceKnown ? a.distanceToPickupKm - b.distanceToPickupKm : a.distanceKnown ? -1 : b.distanceKnown ? 1 : 0));
}

export function apiFleetLocation(vehicleId: string): ApiLocation | undefined {
  return cache.locations.find((l) => l.vehicleId === vehicleId);
}

const providerCategory = (p: ApiDirectory['providers'][number]): ProviderCategory => {
  const t = `${p.category ?? ''} ${p.group ?? ''}`.toUpperCase();
  if (t.includes('REHAB')) return 'REHAB_CENTRE';
  if (t.includes('PHYSIO')) return 'INDEPENDENT_PHYSIO';
  if (t.includes('NURS')) return 'INDEPENDENT_NURSE';
  if (t.includes('DOCTOR') || t.includes('PHYSICIAN')) return 'INDEPENDENT_DOCTOR';
  return 'ORGANIZATION_CLINIC';
};

/** Verified providers from the database. Ratings, fees and slots stay 0 / empty until the DB holds them. */
export function apiProviders(): ProviderDirectoryItem[] {
  return cache.directory.providers.map((p) => ({
    id: p.id,
    name: p.name,
    type: providerCategory(p),
    specialty: p.category ?? '',
    city: p.city ?? p.area ?? '',
    rating: 0,
    phone: p.phone ?? '',
    baseFee: 0,
    verified: true,
    experienceYears: 0,
    availableSlots: [],
    languages: [],
  }));
}

const NOTIFICATION_TYPE: Record<string, CustomerCareNotification['type']> = {
  NEW_REQUEST: 'NEW_REQUEST',
  QUOTE_ACCEPTED: 'CUSTOMER_DECISION',
  QUOTE_REJECTED: 'CUSTOMER_DECISION',
  ESCALATED: 'URGENT',
  CANCELLATION_REQUESTED: 'URGENT',
  DRIVER_DECLINED: 'URGENT',
  CARE_EXCEPTION: 'CARE_PROVIDER_CANCELLED',
  PROVIDER_CANCELLED: 'CARE_PROVIDER_CANCELLED',
  DRIVER_SOS: 'URGENT',
  VEHICLE_CHECK_ISSUES: 'URGENT',
  MEDICINE_AUDIT_GAP: 'URGENT',
  REHAB_CENTRE_DECLINED: 'URGENT',
  REHAB_CUSTOMER_DECLINED: 'URGENT',
};

export function apiNotifications(): CustomerCareNotification[] {
  return cache.notifications.map((n) => ({
    id: n.id,
    bookingId: n.bookingId ?? '',
    bookingReference: n.bookingReference ?? '',
    type: NOTIFICATION_TYPE[n.type] ?? 'QUOTE_UPDATE',
    title: n.title,
    message: n.message,
    read: n.read,
    createdAt: n.createdAt,
  }));
}

export type NearestShape = 'square' | 'rhombus' | 'circle';
export interface NearestDriver { driverId: string; driverName: string; vehicleId?: string | null; distanceKm: number; observedAt?: string | null }

/**
 * Drivers on duty with a live GPS fix inside a square (box), rhombus (diamond) or circle around the pickup,
 * nearest first. Uses the Redis live index on the server when it is running.
 */
export async function apiNearestDrivers(lat: number, lng: number, shape: NearestShape, radiusKm: number):
  Promise<{ drivers: NearestDriver[]; source?: string }> {
  return authed('GET', `/api/v1/fleet/nearest?lat=${lat}&lng=${lng}&shape=${shape}&radiusKm=${radiusKm}&limit=10`);
}

export async function markApiNotificationRead(id: string) {
  await authed('PUT', `/api/v1/notifications/${encodeURIComponent(id)}/read`);
  const n = cache.notifications.find((x) => x.id === id);
  if (n) n.read = true;
  cache.version += 1;
}

export async function markAllApiNotificationsRead() {
  await authed('PUT', '/api/v1/notifications/read-all');
  for (const n of cache.notifications) n.read = true;
  cache.version += 1;
}

export async function updateApiMe(changes: { name?: string; phone?: string } & StaffPreferences): Promise<ApiMe | null> {
  const out = await authed<ApiMe>('PUT', '/api/v1/auth/me', changes);
  cache.me = { ...(cache.me ?? out), ...out };
  cache.version += 1;
  return cache.me;
}

/** Account id recorded with calls: the signed-in staff member. */
export const currentStaffId = () => cache.me?.id ?? '';

/** Name recorded on calls, quotes and notes: the signed-in staff member. */
export function currentStaffName(): string {
  return cache.me?.name || 'Operations';
}
