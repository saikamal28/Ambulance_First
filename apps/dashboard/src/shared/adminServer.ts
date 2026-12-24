import { roleForApiType } from '../admin/data/providerTypes';
// Admin dashboard data from the API: the fleet, drivers, staff accounts and providers in the
// database, the audit log and payments. Loaded after sign-in and refreshed on realtime changes.

import type { Ambulance, Booking, Driver, StaffMember } from '../admin/types';
import { authed, apiSignedIn } from './afApiSession';
import { AF_REALTIME_EVENT, readBus } from './afBus';
import { afToAdminBooking } from './adminBusAdapter';

export interface ApiAmbulance {
  id: string; uuid: string; vehicleCode?: string | null; registrationNumber: string; tier: string; displayName?: string | null;
  make?: string | null; model?: string | null; year?: number | null; baseLocation?: string | null; baseCity?: string | null;
  hasOxygen: boolean; hasVentilator: boolean; hasCardiacMonitor: boolean; availability: string; verification: string;
  providerName?: string | null; providerId?: string | null; driverId?: string | null; driverName?: string | null;
  driverPhone?: string | null; completedTrips: number; createdAt: string; updatedAt: string;
}
/** A new sign-in the server made: shown once to the admin, e-mailed when e-mail is set up. */
export interface LoginCredentials {
  email: string; temporaryPassword: string; emailed: boolean; signInAt: string; mustChangePassword: boolean;
}

/** Reset password / resend credentials for any account (admins; registrars for drivers and providers only). */
export async function resetCredentials(userId: string): Promise<LoginCredentials> {
  const out = await adminWrite<{ credentials: LoginCredentials }>('POST', `/api/v1/admin/users/${encodeURIComponent(userId)}/reset-credentials`);
  return out.credentials;
}

export interface ApiDriver {
  id: string; uuid: string; userId?: string | null; credentials?: LoginCredentials; driverCode?: string | null; fullName: string; phone: string; licenceNumber?: string | null;
  licenceExpiry?: string | null; availability: string; verification: string; email?: string | null; accountStatus?: string | null;
  providerName?: string | null; ambulanceId?: string | null; ambulanceRegistration?: string | null; averageRating: number;
  ratingCount: number; completedTrips: number; createdAt: string; updatedAt: string;
}
export interface ApiUserRow {
  id: string; name: string; email: string; phone?: string | null; accountStatus: string; roles: string[]; lastLoginAt?: string | null;
}
export interface ApiProvider {
  id: string; uuid: string; providerCode?: string | null; name: string; providerType: string; group?: string | null;
  contactName?: string | null; contactEmail?: string | null; contactPhone?: string | null; address?: string | null;
  city?: string | null; state?: string | null; registrationNumber?: string | null; verification: string; members: number;
  careRequests: number; careAccepted: number; createdAt: string; updatedAt: string; credentials?: LoginCredentials;
}
export interface ApiProfessional {
  id: string; fullName: string; professionalType: string; qualification?: string | null; specialization?: string | null;
  registrationNumber?: string | null; registrationAuthority?: string | null; yearsOfExperience?: number | null;
  verification: string; availability: string; providerName: string; providerId: string; email?: string | null;
  phone?: string | null; accountStatus?: string | null; userId?: string | null; credentials?: LoginCredentials;
  createdAt: string; updatedAt: string;
  /** Home visit fare: first hour, and each extra hour (rupees). */
  firstHourRupees?: number | null; extraHourRupees?: number | null;
}
export interface ApiAuditLog {
  id: number; action: string; entityType: string; entityId?: string | null; oldData?: unknown; newData?: unknown; at: string;
  actorName: string; actorEmail?: string | null; actorRoles?: string | null;
}
export interface ApiPayment {
  id: string; reference: string; bookingReference: string; amount: number; currency: string; method?: string | null;
  gateway?: string | null; status: string; paidAt?: string | null; createdAt: string;
  /** Refunded on this payment (completed refunds), in rupees. */
  refunded?: number;
}

const data = {
  ambulances: [] as ApiAmbulance[],
  drivers: [] as ApiDriver[],
  users: [] as ApiUserRow[],
  providers: [] as ApiProvider[],
  auditLogs: [] as ApiAuditLog[],
  payments: [] as ApiPayment[],
  professionals: [] as ApiProfessional[],
  version: 0,
  loadedAt: 0,
  loading: null as Promise<void> | null,
  listeners: new Set<() => void>(),
  started: false,
};

async function get<T>(path: string, fallback: T): Promise<T> {
  try {
    return await authed<T>('GET', path);
  } catch (error) {
    // Registrars cannot list user accounts, for example: show what this role may see.
    console.warn('adminServer:', error instanceof Error ? error.message : error);
    return fallback;
  }
}

export const adminDataVersion = () => data.version;
export function subscribeAdminData(fn: () => void): () => void {
  data.listeners.add(fn);
  return () => data.listeners.delete(fn);
}

export function loadAdminData(maxAgeMs = 10000): Promise<void> {
  if (!apiSignedIn()) return Promise.resolve();
  start();
  if (data.loading) return data.loading;
  if (Date.now() - data.loadedAt < maxAgeMs) return Promise.resolve();
  data.loading = (async () => {
    const [a, d, u, p, l, pay, pro] = await Promise.all([
      get<{ ambulances: ApiAmbulance[] }>('/api/v1/admin/ambulances', { ambulances: data.ambulances }),
      get<{ drivers: ApiDriver[] }>('/api/v1/admin/drivers', { drivers: data.drivers }),
      get<{ users: ApiUserRow[] }>('/api/v1/admin/users', { users: data.users }),
      get<{ providers: ApiProvider[] }>('/api/v1/admin/providers', { providers: data.providers }),
      get<{ logs: ApiAuditLog[] }>('/api/v1/admin/audit-logs?limit=500', { logs: data.auditLogs }),
      get<{ payments: ApiPayment[] }>('/api/v1/admin/payments', { payments: data.payments }),
      get<{ professionals: ApiProfessional[] }>('/api/v1/admin/professionals', { professionals: data.professionals }),
    ]);
    const before = JSON.stringify([data.ambulances, data.drivers, data.users, data.providers, data.auditLogs, data.payments, data.professionals]);
    data.ambulances = a.ambulances;
    data.drivers = d.drivers;
    data.users = u.users;
    data.providers = p.providers;
    data.auditLogs = l.logs;
    data.payments = pay.payments;
    data.professionals = pro.professionals;
    data.loadedAt = Date.now();
    data.loading = null;
    if (JSON.stringify([data.ambulances, data.drivers, data.users, data.providers, data.auditLogs, data.payments, data.professionals]) !== before) {
      data.version += 1;
      for (const fn of [...data.listeners]) fn();
    }
  })();
  return data.loading;
}

function start() {
  if (data.started || typeof window === 'undefined') return;
  data.started = true;
  window.addEventListener(AF_REALTIME_EVENT, (e) => {
    const t = ((e as CustomEvent).detail as { type?: string })?.type;
    if (t === 'booking.changed' || t === 'ops.changed' || t === 'review.created') {
      data.loadedAt = 0;
      void loadAdminData();
    }
  });
}

export function resetAdminData() {
  data.ambulances = [];
  data.drivers = [];
  data.users = [];
  data.providers = [];
  data.auditLogs = [];
  data.payments = [];
  data.professionals = [];
  data.loadedAt = 0;
  data.version += 1;
}

/** Sends a change and reloads, so every screen shows what the database now holds. */
export async function adminWrite<T>(method: string, path: string, body?: unknown): Promise<T> {
  const out = await authed<T>(method, path, body);
  data.loadedAt = 0;
  await loadAdminData();
  return out;
}

export const apiAmbulances = () => data.ambulances;
export const apiDrivers = () => data.drivers;
export const apiUsers = () => data.users;
export const apiProvidersAdmin = () => data.providers;
export const apiAuditLogs = () => data.auditLogs;
export const apiPayments = () => data.payments;
export const apiProfessionals = () => data.professionals;

const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

const LIVE = new Set(['ALLOCATED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION']);
const LEVEL: Record<string, Ambulance['level']> = { BLS: 'BLS', ALS: 'ALS', ICU: 'ICU', NEONATAL: 'NICU', BASIC: 'BLS', VENTILATOR: 'ICU' };

export function toAdminAmbulance(a: ApiAmbulance): Ambulance {
  const onTrip = readBus().some((b) => b.allocation?.vehicleId === a.id && LIVE.has(b.status));
  return {
    id: a.id,
    registrationNumber: a.registrationNumber,
    level: LEVEL[a.tier] ?? undefined,
    vehicleType: a.displayName || `${a.tier} ambulance`,
    equipmentTags: [a.hasOxygen && 'Oxygen Cylinder', a.hasVentilator && 'Ventilator', a.hasCardiacMonitor && 'Cardiac Monitor']
      .filter(Boolean) as string[],
    status: onTrip || a.availability === 'on_trip' ? 'On trip'
      : a.availability === 'maintenance' ? 'Maintenance'
        : a.availability === 'available' ? 'Available' : 'Out of service',
    currentDriverId: a.driverId ?? undefined,
    currentDriverName: a.driverName ?? undefined,
    baseStation: [a.baseLocation, a.baseCity].filter(Boolean).join(', '),
    mileageKm: 0,
    lastMaintenanceDate: '',
    bookingAvailability: a.verification === 'verified' ? (a.availability === 'maintenance' ? 'Restricted' : 'Active for bookings')
      : a.verification === 'suspended' ? 'Suspended' : 'Pending verification',
    applicationStatus: a.verification === 'verified' ? 'APPROVED' : a.verification === 'rejected' ? 'REJECTED'
      : a.verification === 'suspended' ? 'SUSPENDED' : a.verification === 'under_review' ? 'UNDER_REVIEW' : 'SUBMITTED',
    documentsAcceptedCount: 0,
    documentsTotalCount: 0,
  };
}

const mask = (v?: string | null) => (v && v.length > 4 ? `${'•'.repeat(Math.max(0, v.length - 4))}${v.slice(-4)}` : v ?? '');

export function toAdminDriver(d: ApiDriver): Driver {
  return {
    id: d.id,
    name: d.fullName,
    mobile: d.phone,
    mobileMasked: mask(d.phone),
    email: d.email ?? undefined,
    userId: d.userId ?? undefined,
    licenceNumberMasked: mask(d.licenceNumber),
    licenceNumberFull: d.licenceNumber ?? '',
    licenceExpiry: d.licenceExpiry ?? '',
    licenceClasses: [],
    employmentRelationship: 'Employee',
    preferredLocation: '',
    assignedVehicleIds: d.ambulanceId ? [d.ambulanceId] : [],
    verificationStatus: d.verification === 'verified' ? 'APPROVED' : d.verification === 'rejected' ? 'REJECTED'
      : d.verification === 'suspended' ? 'SUSPENDED' : d.verification === 'under_review' ? 'UNDER_REVIEW' : 'SUBMITTED',
    documentsProgress: { accepted: 0, total: 0 },
    linkStatus: 'Not sent',
    accountStatus: d.accountStatus === 'suspended' || d.verification === 'suspended' ? 'Suspended'
      : d.verification === 'verified' ? 'Active' : 'Pending verification',
    applicationId: '',
    joinedDate: fmtDate(d.createdAt),
  };
}

/** Operations staff accounts (operators and supervisors) as Admin's staff registry shows them. */
export function toStaffMember(u: ApiUserRow): StaffMember {
  return {
    id: u.id,
    name: u.name,
    role: 'Operator',
    category: 'Operator',
    status: u.accountStatus === 'active' ? 'Active' : u.accountStatus === 'pending' ? 'Invited' : 'Suspended',
    email: u.email,
    userId: u.id,
    phone: u.phone ?? '',
    qualificationsComplete: true,
    qualificationsProgress: 100,
    joinedDate: '',
    employeeId: u.id.slice(0, 8).toUpperCase(),
  } as StaffMember;
}

const verificationToApp = (v: string) =>
  v === 'verified' ? 'APPROVED' : v === 'rejected' ? 'REJECTED' : v === 'suspended' ? 'SUSPENDED'
    : v === 'under_review' ? 'UNDER_REVIEW' : 'SUBMITTED';

/** Doctors and nurses (af_healthcare_professionals) as Admin's staff registry shows them. */
export function toClinicalStaff(h: ApiProfessional): StaffMember {
  const role = roleForApiType(h.professionalType);
  return {
    id: h.id,
    name: h.fullName,
    role,
    category: 'Doctor',
    clinicalRole: role,
    firstHourRupees: h.firstHourRupees ?? null,
    extraHourRupees: h.extraHourRupees ?? null,
    registrationAuthority: h.registrationAuthority ?? undefined,
    status: h.verification === 'verified' ? 'Active' : h.verification === 'suspended' ? 'Suspended' : 'Invited',
    email: h.email ?? '',
    userId: h.userId ?? undefined,
    phone: h.phone ?? '',
    qualificationsComplete: h.verification === 'verified',
    qualificationsProgress: h.verification === 'verified' ? 100 : 0,
    registrationNumber: h.registrationNumber ?? undefined,
    specialty: h.specialization ?? undefined,
    region: h.providerName,
    joinedDate: fmtDate(h.createdAt),
    verificationStatus: verificationToApp(h.verification),
    linkStatus: 'Not sent',
    documentsAcceptedCount: 0,
    documentsTotalCount: 0,
  } as StaffMember;
}

export const adminBookings = (): Booking[] => readBus().map(afToAdminBooking);
