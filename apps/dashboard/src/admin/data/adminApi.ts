// Admin dashboard data access. Everything comes from the Ambulance First API; an empty
// database shows empty tables and zero counts.

import type { Ambulance, AppNotification, AuditLog, Booking, OperationalException, Quotation, StaffMember } from '../types';
import { FLEET_STATUSES } from '../types';
import { isKnownStatus } from '../types/status';
import { busReady, readBus } from '../../shared/afBus';
import { loadOpsRecords, opsRecords } from '../../shared/opsRecords';
import { apiNotifications, apiPricing, loadOpsServer } from '../../shared/opsServer';
import {
  adminBookings,
  adminWrite,
  apiAmbulances,
  apiAuditLogs,
  apiDrivers,
  apiProfessionals,
  apiUsers,
  loadAdminData,
  toAdminAmbulance,
  toClinicalStaff,
  toStaffMember,
  type ApiAmbulance,
  type LoginCredentials,
} from '../../shared/adminServer';
import type { UnifiedException } from '../../features/customer-care/domain/types';

async function ready() {
  await Promise.all([busReady(), loadAdminData(), loadOpsRecords(), loadOpsServer()]);
}

const OPS_ROLES = new Set(['OPERATOR', 'SUPERVISOR']);
const AVAILABILITY: Record<string, string> = {
  Available: 'available', 'On trip': 'on_trip', Maintenance: 'maintenance', 'Out of service': 'unavailable',
};
const TIER: Record<string, string> = { BLS: 'BLS', ALS: 'ALS', ICU: 'ICU', NICU: 'NEONATAL', 'Oxygen-only': 'BASIC' };

const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

function ambulanceBody(a: Partial<Omit<Ambulance, 'id'>>) {
  const tags = a.equipmentTags;
  const [location, ...city] = (a.baseStation ?? '').split(',').map((s) => s.trim());
  return {
    registrationNumber: a.registrationNumber,
    tier: a.level ? TIER[a.level] ?? undefined : undefined,
    displayName: a.vehicleType,
    baseLocation: a.baseStation !== undefined ? location || null : undefined,
    baseCity: a.baseStation !== undefined ? city.join(', ') || null : undefined,
    hasOxygen: tags ? tags.some((t) => /oxygen/i.test(t)) : undefined,
    hasVentilator: tags ? tags.some((t) => /ventilator/i.test(t)) : undefined,
    hasCardiacMonitor: tags ? tags.some((t) => /cardiac|monitor/i.test(t)) : undefined,
    availability: a.status ? AVAILABILITY[a.status] : undefined,
  };
}

function quotationsFromBookings(): Quotation[] {
  return readBus()
    .filter((b) => b.quote)
    .map((b) => {
      const q = b.quote!;
      return {
        id: q.id,
        version: q.version,
        bookingId: b.reference,
        issuedDate: fmt(q.sentAt ?? b.createdAt),
        validUntil: fmt(q.validUntil),
        status: q.status === 'SENT' ? 'Issued' : q.status === 'ACCEPTED' ? 'Accepted' : q.status === 'REJECTED' ? 'Rejected'
          : q.status === 'EXPIRED' ? 'Expired' : q.status === 'DRAFT' ? 'Draft' : 'Withdrawn',
        customerDecision: q.decision === 'ACCEPTED' ? 'Accepted' : q.decision === 'REJECTED' ? 'Rejected' : 'Pending customer decision',
        baseFare: q.baseFare ?? 0,
        perKmRate: q.distanceKm ? Math.round(((q.distanceFare ?? 0) / q.distanceKm) * 100) / 100 : 0,
        distanceKm: q.distanceKm ?? 0,
        specializedEquipmentCost: q.equipmentFare ?? 0,
        crewCost: 0,
        taxAmount: q.taxAmount,
        totalAmount: q.total,
        lineItems: [
          { description: `Base fare (${q.tier})`, quantity: 1, rate: q.baseFare ?? 0, amount: q.baseFare ?? 0 },
          { description: 'Distance', quantity: q.distanceKm ?? 0, rate: 0, amount: q.distanceFare ?? 0 },
          { description: 'Equipment and crew', quantity: 1, rate: q.equipmentFare ?? 0, amount: q.equipmentFare ?? 0 },
          { description: `GST (${q.taxPercent}%)`, quantity: 1, rate: q.taxAmount, amount: q.taxAmount },
        ].filter((l) => l.amount),
        terms: '',
      } as Quotation;
    });
}

const SEVERITY: Record<string, OperationalException['severity']> = { CRITICAL: 'Critical', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

export const adminApi = {
  async getBookings(): Promise<Booking[]> {
    await ready();
    return adminBookings();
  },

  async getBooking(id: string): Promise<Booking | null> {
    await ready();
    return adminBookings().find((b) => b.id === id) ?? null;
  },

  /** Operations staff accounts. Clinicians are registered as providers. */
  async getStaff(): Promise<StaffMember[]> {
    await ready();
    return apiUsers().filter((u) => u.roles.some((r) => OPS_ROLES.has(r))).map(toStaffMember);
  },

  async getStaffMember(id: string): Promise<StaffMember | null> {
    await ready();
    const u = apiUsers().find((x) => x.id === id);
    if (u) return toStaffMember(u);
    const h = apiProfessionals().find((x) => x.id === id);
    return h ? toClinicalStaff(h) : null;
  },

  /** Saves contact phone (and, for Home Care providers, the visit fare) to the server. */
  async updateStaffProfile(member: StaffMember, change: { phone: string; firstHourRupees?: number | null; extraHourRupees?: number | null }) {
    if (apiProfessionals().some((x) => x.id === member.id)) {
      await adminWrite('PUT', `/api/v1/admin/professionals/${encodeURIComponent(member.id)}`, {
        phone: change.phone,
        firstHourRupees: change.firstHourRupees ?? undefined,
        extraHourRupees: change.extraHourRupees ?? undefined,
      });
    } else {
      await adminWrite('PUT', `/api/v1/admin/users/${encodeURIComponent(member.id)}/contact`, { phone: change.phone });
    }
  },

  async addStaff(newMember: Omit<StaffMember, 'id' | 'joinedDate'> & { supervisor?: boolean }): Promise<StaffMember & { credentials: LoginCredentials }> {
    const { id, credentials } = await adminWrite<{ id: string; credentials: LoginCredentials }>('POST', '/api/v1/admin/users', {
      fullName: newMember.name, email: newMember.email, phone: newMember.phone || null,
      role: newMember.supervisor ? 'SUPERVISOR' : 'OPERATOR',
    });
    const created = apiUsers().find((u) => u.id === id);
    return { ...(created ? toStaffMember(created) : ({ ...newMember, id, joinedDate: '' } as StaffMember)), credentials };
  },

  async updateStaffStatus(id: string, status: 'Active' | 'Suspended', reason: string): Promise<{ success: boolean; message?: string }> {
    // A Home Care provider's id is their professional record; the sign-in account is its userId.
    const pro = apiProfessionals().find((x) => x.id === id);
    if (pro && !pro.userId) throw new Error('This provider has no sign-in account yet.');
    const userId = pro?.userId ?? id;
    await adminWrite('PUT', `/api/v1/admin/users/${encodeURIComponent(userId)}/status`, {
      accountStatus: status === 'Active' ? 'active' : 'suspended', reason,
    });
    return { success: true };
  },

  async getAmbulances(): Promise<Ambulance[]> {
    await ready();
    return apiAmbulances().map(toAdminAmbulance);
  },

  async getAmbulance(id: string): Promise<Ambulance | null> {
    await ready();
    const a = apiAmbulances().find((x) => x.id === id || x.uuid === id);
    return a ? toAdminAmbulance(a) : null;
  },

  async addAmbulance(ambulanceData: Omit<Ambulance, 'id' | 'mileageKm' | 'lastMaintenanceDate'>): Promise<Ambulance> {
    const created = await adminWrite<ApiAmbulance>('POST', '/api/v1/admin/ambulances', ambulanceBody(ambulanceData));
    return toAdminAmbulance(created);
  },

  async updateAmbulanceStatus(id: string, newStatus: string, reason?: string): Promise<boolean> {
    if (!isKnownStatus(FLEET_STATUSES, newStatus)) throw new Error(`Unknown fleet status: ${newStatus}`);
    const current = apiAmbulances().find((a) => a.id === id);
    if (current && toAdminAmbulance(current).status === 'On trip' && newStatus === 'Maintenance') {
      throw new Error('Invalid state transition: Vehicle is currently on an active trip.');
    }
    await adminWrite('PUT', `/api/v1/admin/ambulances/${encodeURIComponent(id)}`, { availability: AVAILABILITY[newStatus], reason });
    return true;
  },

  async associateDriver(ambulanceId: string, driverId: string | null): Promise<boolean> {
    if (driverId) {
      await adminWrite('PUT', `/api/v1/admin/drivers/${encodeURIComponent(driverId)}`, { ambulanceId });
    } else {
      const current = apiDrivers().find((d) => d.ambulanceId === ambulanceId);
      if (current) await adminWrite('PUT', `/api/v1/admin/drivers/${encodeURIComponent(current.id)}`, { ambulanceId: '' });
    }
    return true;
  },

  async updateAmbulance(id: string, patch: Partial<Omit<Ambulance, 'id'>>): Promise<Ambulance> {
    const updated = await adminWrite<ApiAmbulance>('PUT', `/api/v1/admin/ambulances/${encodeURIComponent(id)}`, ambulanceBody(patch));
    return toAdminAmbulance(updated);
  },

  async getQuotations(): Promise<Quotation[]> {
    await ready();
    return quotationsFromBookings();
  },

  async getQuotation(id: string): Promise<Quotation | null> {
    await ready();
    return quotationsFromBookings().find((q) => q.id === id) ?? null;
  },

  async getAuditLogs(): Promise<AuditLog[]> {
    await ready();
    return apiAuditLogs().map((l) => {
      const before = (l.oldData ?? {}) as Record<string, unknown>;
      const after = (l.newData ?? {}) as Record<string, unknown>;
      const fields = Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]) && !/At$/.test(k));
      return {
        id: String(l.id),
        timestamp: fmt(l.at),
        actorName: l.actorName,
        actorRole: l.actorRoles ?? '',
        action: l.action,
        targetRef: `${l.entityType}${l.entityId ? ` ${l.entityId}` : ''}`,
        outcome: 'Success',
        correlationId: String(l.id),
        diffSummary: l.oldData ? fields.slice(0, 8).map((field) => ({
          field, before: String(before[field] ?? '-'), after: String(after[field] ?? '-'),
        })) : undefined,
      } as AuditLog;
    });
  },

  async getExceptions(): Promise<OperationalException[]> {
    await ready();
    return opsRecords<UnifiedException>('EXCEPTION').map(({ data: e }) => ({
      id: e.id,
      category: 'Resource Bottleneck',
      severity: SEVERITY[e.severity] ?? 'Medium',
      targetRef: e.bookingReference ?? '',
      createdTime: fmt(e.createdAt),
      responsibleRole: 'Operator',
      resolutionState: e.status === 'RESOLVED' ? 'Resolved' : e.status === 'IN_PROGRESS' ? 'In Review' : 'Open',
      summary: `${e.category.replace(/_/g, ' ').toLowerCase()}: ${e.reason}`,
    } as OperationalException));
  },

  async getNotifications(): Promise<AppNotification[]> {
    await ready();
    return apiNotifications().map((n) => ({
      id: n.id,
      category: n.type === 'URGENT' ? 'Exception' : n.type.startsWith('QUOTE') || n.type === 'CUSTOMER_DECISION' ? 'Quotation' : 'System',
      title: n.title,
      message: n.message,
      timestamp: fmt(n.createdAt),
      isRead: n.read,
      targetRef: n.bookingReference || undefined,
      targetRoute: n.bookingReference ? `/admin/bookings/${n.bookingReference}` : undefined,
    }));
  },

  /** Bookings created and completed on each of the last 7 days. */
  async getChartData() {
    await ready();
    const all = readBus();
    return Array.from({ length: 30 }, (_, i) => {
      const day = new Date();
      day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - (29 - i));
      const next = new Date(day.getTime() + 86400000);
      const inDay = (iso?: string) => Boolean(iso) && new Date(iso!) >= day && new Date(iso!) < next;
      const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      return {
        day: day.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        date,
        bookings: all.filter((b) => inDay(b.createdAt)).length,
        completed: all.filter((b) => (b.status === 'COMPLETED' || b.status === 'CARE_COMPLETED') && inDay(b.updatedAt)).length,
      };
    });
  },

  /** The rate card Operations quotes from (af_system_settings 'pricing.ambulance'). */
  async getRateCard() {
    await ready();
    const p = apiPricing();
    const r = p?.baseRates;
    return {
      version: p ? 'Current' : 'Not set up',
      effectiveDate: '',
      currency: 'INR (₹)',
      status: p ? 'Active' : 'Not set up',
      configured: Boolean(p),
      items: [
        { service: 'Basic Life Support (BLS)', baseFare: r?.BLS ?? 0, perKm: p?.perKmRate ?? 0, o2Charge: p?.equipmentRates.oxygen ?? 0, crewSurcharge: p?.staffRates.paramedic ?? 0 },
        { service: 'Advanced Life Support (ALS)', baseFare: r?.ALS ?? 0, perKm: p?.perKmRate ?? 0, ventilatorCharge: p?.equipmentRates.ventilator ?? 0, crewSurcharge: p?.staffRates.paramedic ?? 0 },
        { service: 'Intensive Care (ICU)', baseFare: r?.ICU ?? 0, perKm: p?.perKmRate ?? 0, ventilatorCharge: p?.equipmentRates.ventilator ?? 0, crewSurcharge: p?.staffRates.doctor ?? 0 },
        { service: 'Neonatal Care Unit (NICU)', baseFare: r?.NEONATAL ?? 0, perKm: p?.perKmRate ?? 0, crewSurcharge: p?.staffRates.doctor ?? 0 },
      ],
    };
  },
};
