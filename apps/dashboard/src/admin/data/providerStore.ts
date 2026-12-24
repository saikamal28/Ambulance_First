/**
 * Care providers: the af_providers rows in the database, plus the listing details Admin keeps
 * for each (service areas, evidence, publication) in af_ops_records (kind PROVIDER_PROFILE).
 * Visits and settlements are counted from real home-care and rehabilitation bookings.
 */

import { ProviderProfile, ProviderFulfillmentRecord, ProviderSettlementRecord, ProviderStatus, ProviderEvidence } from '../types/provider';
import { adminWrite, apiProvidersAdmin, subscribeAdminData, type ApiProvider, type LoginCredentials } from '../../shared/adminServer';
import { readBus, subscribeBus } from '../../shared/afBus';
import { confirmOpsRecords, opsRecords, saveOpsRecords, subscribeOpsRecords } from '../../shared/opsRecords';

type ProfileExtras = Pick<ProviderProfile, 'type' | 'subtype' | 'clinicianSpecialty' | 'serviceAreas' | 'status' | 'isPublished'
  | 'verificationNotes' | 'evidenceList' | 'commissionModel' | 'lastReviewedDate'>;

const VERIFICATION: Record<ProviderStatus, string> = {
  DRAFT: 'pending', EVIDENCE_PENDING: 'pending', UNDER_REVIEW: 'under_review', VERIFIED_PUBLISHED: 'verified',
  SUSPENDED: 'suspended', EXPIRED: 'suspended', REJECTED: 'rejected',
};
const FROM_VERIFICATION: Record<string, ProviderStatus> = {
  pending: 'EVIDENCE_PENDING', under_review: 'UNDER_REVIEW', verified: 'VERIFIED_PUBLISHED', suspended: 'SUSPENDED', rejected: 'REJECTED',
};
const GROUP: Record<string, string> = {
  'Rehabilitation Centre': 'rehabilitation', 'Specialist Nurse': 'nurse', Physiotherapist: 'rehabilitation',
};

function extrasFor(p: ApiProvider): ProfileExtras | undefined {
  return opsRecords<ProfileExtras>('PROVIDER_PROFILE').find((r) => r.id === p.uuid)?.data;
}

function careBookings(providerId: string) {
  return readBus().filter((b) => b.care && b.care.providerId === providerId);
}

function toProfile(p: ApiProvider): ProviderProfile {
  const extras = extrasFor(p);
  const done = careBookings(p.id).filter((b) => b.status === 'CARE_COMPLETED').length;
  const rehab = p.group === 'rehabilitation';
  return {
    id: p.id,
    name: p.name,
    type: extras?.type ?? (p.group === 'doctor' || p.group === 'nurse' ? 'independent_clinician' : 'organization'),
    subtype: extras?.subtype ?? (rehab ? 'Rehabilitation Centre' : undefined),
    clinicianSpecialty: extras?.clinicianSpecialty,
    email: p.contactEmail ?? '',
    phone: p.contactPhone ?? '',
    address: [p.address, p.city].filter(Boolean).join(', '),
    serviceAreas: extras?.serviceAreas ?? (p.city ? [p.city] : []),
    // The database verification state wins; Admin's finer step is kept while it agrees.
    status: extras && VERIFICATION[extras.status] === p.verification ? extras.status : FROM_VERIFICATION[p.verification] ?? 'DRAFT',
    isPublished: p.verification === 'verified' && (extras?.isPublished ?? true),
    verificationNotes: extras?.verificationNotes,
    evidenceList: extras?.evidenceList ?? [],
    teamMembersCount: p.members,
    rating: 0,
    completedVisitsCount: done,
    commissionModel: extras?.commissionModel ?? (rehab ? 'rehabilitation_zero_commission' : '10_90_home_service'),
    registeredDate: p.createdAt.slice(0, 10),
    lastReviewedDate: extras?.lastReviewedDate ?? p.updatedAt.slice(0, 10),
  };
}

function saveExtras(uuid: string, profile: ProviderProfile) {
  const extras: ProfileExtras = {
    type: profile.type, subtype: profile.subtype, clinicianSpecialty: profile.clinicianSpecialty,
    serviceAreas: profile.serviceAreas, status: profile.status, isPublished: profile.isPublished,
    verificationNotes: profile.verificationNotes, evidenceList: profile.evidenceList,
    commissionModel: profile.commissionModel, lastReviewedDate: profile.lastReviewedDate,
  };
  saveOpsRecords('PROVIDER_PROFILE', [{ id: uuid, data: extras }]);
}

class ProviderStore {
  private listeners: (() => void)[] = [];
  private wired = false;

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    if (!this.wired) {
      this.wired = true;
      const notify = () => this.listeners.forEach((l) => l());
      subscribeAdminData(notify);
      subscribeOpsRecords(notify);
      subscribeBus(notify);
    }
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }

  getProviders() {
    return apiProvidersAdmin().map(toProfile);
  }

  getProviderById(id: string) {
    return this.getProviders().find((p) => p.id === id);
  }

  getFulfillmentRecords(): ProviderFulfillmentRecord[] {
    return apiProvidersAdmin().flatMap((p) =>
      careBookings(p.id).map((b) => ({
        id: b.id,
        visitRef: b.reference,
        providerId: p.id,
        providerName: p.name,
        serviceCategory: b.care!.serviceName,
        visitStatus: b.status === 'CARE_COMPLETED' ? 'Completed' : b.status === 'CARE_VISIT_IN_PROGRESS' ? 'In Progress'
          : b.status === 'CANCELLED' ? 'Cancelled' : 'Scheduled',
        customerVisibleSummary: b.care!.customerVisibleSummary ?? '',
        operationsVerified: !['NEW', 'CARE_COORDINATION_PENDING'].includes(b.status),
        customerConsentRecorded: b.care!.consent?.status === 'GRANTED',
        date: (b.care!.visitDate ?? b.createdAt).slice(0, 10),
      }))
    );
  }

  /** Completed visits with a fee: 10% platform share for home service, none for rehabilitation. */
  /** Saves the provider; with createLogin the contact email gets a Provider app login (one-time password returned once). */
  async addProvider(
    data: Omit<ProviderProfile, 'id' | 'registeredDate'>,
    createLogin = false,
  ): Promise<ProviderProfile & { credentials?: LoginCredentials; uuid: string }> {
    const created = await adminWrite<ApiProvider>('POST', '/api/v1/admin/providers', {
      name: data.name,
      providerType: data.type === 'organization' ? (data.subtype ?? 'Clinic').toUpperCase().replace(/[^A-Z]+/g, '_') : (data.clinicianSpecialty ?? 'Clinician').toUpperCase().replace(/[^A-Z]+/g, '_'),
      group: GROUP[data.subtype ?? data.clinicianSpecialty ?? ''] ?? (data.type === 'independent_clinician' ? 'doctor' : null),
      contactEmail: data.email || null,
      contactPhone: data.phone || null,
      address: data.address || null,
      city: data.serviceAreas[0] ?? null,
      contactName: data.name,
      createLogin,
    });
    const profile = { ...toProfile(created), ...data, id: created.id };
    saveExtras(created.uuid, profile);
    await confirmOpsRecords();
    this.notify();
    return { ...profile, credentials: created.credentials, uuid: created.uuid };
  }

  async updateProviderStatus(id: string, status: ProviderStatus, isPublished?: boolean, notes?: string) {
    const row = apiProvidersAdmin().find((p) => p.id === id);
    const current = this.getProviderById(id);
    if (!row || !current) return;
    await adminWrite('PUT', `/api/v1/admin/providers/${encodeURIComponent(row.uuid)}`, { verification: VERIFICATION[status] });
    saveExtras(row.uuid, {
      ...current, status, isPublished: isPublished ?? current.isPublished,
      verificationNotes: notes ?? current.verificationNotes, lastReviewedDate: new Date().toISOString().slice(0, 10),
    });
    await confirmOpsRecords();
    this.notify();
  }

  async updateEvidenceStatus(providerId: string, evidenceId: string, status: ProviderEvidence['status'], notes?: string) {
    const row = apiProvidersAdmin().find((p) => p.id === providerId);
    const current = this.getProviderById(providerId);
    if (!row || !current) return;
    saveExtras(row.uuid, {
      ...current,
      evidenceList: current.evidenceList.map((e) => (e.id === evidenceId ? { ...e, status, notes: notes || e.notes } : e)),
    });
    await confirmOpsRecords();
    this.notify();
  }

  async updateListingInfo(id: string, name: string, serviceAreas: string[], address: string) {
    const row = apiProvidersAdmin().find((p) => p.id === id);
    const current = this.getProviderById(id);
    if (!row || !current) return;
    await adminWrite('PUT', `/api/v1/admin/providers/${encodeURIComponent(row.uuid)}`, { name, address });
    saveExtras(row.uuid, { ...current, serviceAreas });
    await confirmOpsRecords();
    this.notify();
  }
}

export const providerStore = new ProviderStore();
