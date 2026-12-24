import { AF_BUS_ERROR_EVENT } from '../../shared/afBus';
// Verification for the Admin dashboard: applications, document review, links and booking
// eligibility for drivers, ambulances and clinical staff.
//
// The people and vehicles come from the database (/api/v1/admin/drivers, /ambulances,
// /professionals, /users). Verification files (documents, findings, review lanes, history)
// are VERIFICATION_APPLICATION records and the review fields on each person or vehicle are
// VERIFICATION_SUBJECT records, both in af_ops_records. Registering someone here creates the
// real database row first. Final decisions, suspensions and activations also update
// verification_status in the database. An empty database shows no applications and zeros.

import {
  VerificationApplication,
  Driver,
  StaffMember,
  StaffRole,
  Ambulance,
  BookingEligibility,
  ApplicationStatus,
  ApplicationType,
  VerificationDocument,
  VerificationFinding,
  CapabilityApproval,
  VerificationLink,
} from '../types';
import {
  AMBULANCE_DOCUMENT_REQUIREMENTS,
  DRIVER_DOCUMENT_REQUIREMENTS,
  CLINICAL_DOCUMENT_REQUIREMENTS,
  CARE_STAFF_DOCUMENT_REQUIREMENTS,
  PROVIDER_DOCUMENT_REQUIREMENTS,
} from './requirements';
import { auditStore } from './auditStore';
import {
  adminDataVersion,
  adminWrite,
  apiDrivers,
  apiProfessionals,
  apiUsers,
  subscribeAdminData,
  toAdminDriver,
  toClinicalStaff,
  toStaffMember,
  type ApiAmbulance,
  type ApiDriver,
  type ApiProfessional,
  type LoginCredentials,
} from '../../shared/adminServer';
import { isProfessionalRole, providerTypeByRole, type ProfessionalRole } from './providerTypes';
import { confirmOpsRecords, loadOpsRecords, opsRecords, opsRecordsVersion, saveOpsRecords, subscribeOpsRecords } from '../../shared/opsRecords';

// Helper to mask numbers
export const maskIdentifier = (val?: string): string => {
  if (!val) return '—';
  if (val.length <= 4) return val;
  const visible = val.slice(-4);
  const hiddenLength = Math.max(val.length - 4, 4);
  return '•'.repeat(hiddenLength) + visible;
};

const DAY = 24 * 60 * 60 * 1000;
const nowLabel = () => new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const inDays = (days: number) => new Date(Date.now() + days * DAY).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const warn = (e: unknown) => console.warn('verificationStore:', e instanceof Error ? e.message : e);
const newId = (prefix: string) => `${prefix}-${new Date().getFullYear()}-${String(Date.now()).slice(-8)}`;

/** The documents a new application must collect, all not uploaded yet. */
const requiredDocuments = (type: 'Ambulance' | 'Driver' | ProfessionalRole | 'Provider', prefix = ''): VerificationDocument[] => {
  const reqs = type === 'Ambulance' ? AMBULANCE_DOCUMENT_REQUIREMENTS : type === 'Driver' ? DRIVER_DOCUMENT_REQUIREMENTS
    : type === 'Provider' ? PROVIDER_DOCUMENT_REQUIREMENTS
    : type === 'Doctor' || type === 'Nurse' ? CLINICAL_DOCUMENT_REQUIREMENTS : CARE_STAFF_DOCUMENT_REQUIREMENTS;
  return reqs.map((req, idx) => ({
    id: `${prefix}DOC-${String(idx + 1).padStart(3, '0')}`,
    requirementKey: req.key,
    label: prefix ? `[Driver] ${req.label}` : req.label,
    category: req.category,
    status: 'Not uploaded',
    rule: req.rule,
    ruleNote: req.ruleNote,
    hasExpiry: req.hasExpiry,
    requiresIssuer: req.requiresIssuer,
    requiresDocNumber: req.requiresDocNumber,
    versions: [],
  }));
};

/** Whole days until a date, negative once it has passed, or null when there is no readable date. */
export function daysUntil(date?: string | null, now = new Date()): number | null {
  if (!date) return null;
  const t = new Date(date).getTime();
  if (!Number.isFinite(t)) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.floor((t - today) / DAY);
}

export const expiresWithin = (date: string | null | undefined, days: number, now = new Date()) => {
  const left = daysUntil(date, now);
  return left !== null && left <= days;
};

const isDriverDoc = (d: VerificationDocument) => d.id.startsWith('drv-');
const countDocs = (docs: VerificationDocument[]) => ({ accepted: docs.filter((d) => d.status === 'Accepted').length, total: docs.length });

/** An upload link token nobody can guess, in the same form the server makes (so a resend keeps it). */
const newToken = () =>
  `lnk_${btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;

const TIER: Record<string, string> = { BLS: 'BLS', ALS: 'ALS', ICU: 'ICU', NICU: 'NEONATAL', 'Oxygen-only': 'BASIC' };

const DB_VERIFICATION: Partial<Record<ApplicationStatus, string>> = {
  APPROVED: 'verified',
  APPROVED_WITH_RESTRICTIONS: 'verified',
  REJECTED: 'rejected',
  CORRECTION_REQUIRED: 'under_review',
  UNDER_REVIEW: 'under_review',
};

const REVERIFY_TYPE: ApplicationType = 'Renewal / re-verification';

type SubjectKind = 'Driver' | 'Ambulance' | 'Staff';

/** Fields that differ from the database copy: what the overlay record keeps. */
function diffOf(base: object, merged: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const b = base as Record<string, unknown>;
  for (const [k, v] of Object.entries(merged)) {
    if (JSON.stringify(v) !== JSON.stringify(b[k])) out[k] = v;
  }
  return out;
}

function newLink(name: string, contact: string, role: VerificationLink['recipientRole'], target: string, channel: VerificationLink['channel']): VerificationLink {
  return {
    token: newToken(),
    recipientName: name,
    recipientContactMasked: contact,
    recipientRole: role,
    targetSubject: target,
    channel,
    status: 'Not sent',
    createdTime: nowLabel(),
    sentTime: '',
    expiryTime: inDays(7),
    attemptsCount: 0,
    maxAttempts: 3,
    isRevoked: false,
  };
}

export interface SendLinkResult {
  emailed: boolean;
  to: string;
  url: string;
  error?: string;
}

/** What to tell the administrator after asking someone to verify again. */
export function reverificationMessage(out: { error?: string; sent?: SendLinkResult }, name: string) {
  if (out.error) return { type: 'error' as const, title: 'Not requested', message: out.error };
  return out.sent?.emailed
    ? { type: 'success' as const, title: 'Re-verification requested', message: `The upload link was e-mailed to ${out.sent.to}.` }
    : { type: 'warning' as const, title: 'Re-verification opened, link not e-mailed',
        message: `${out.sent?.error ?? 'E-mail is switched off on the server.'} Copy the link on this page and share it with ${name}.` };
}

class VerificationStoreService {
  private cacheKey = '';
  private cache = { drivers: [] as Driver[], staff: [] as StaffMember[], ambulances: [] as Ambulance[] };
  /** JSON of each subject as built (database copy + overlay), to find what a method changed. */
  private built = new Map<string, { base: object; json: string }>();
  private subscribers: Array<() => void> = [];
  private depth = 0;

  constructor() {
    const ping = () => this.subscribers.forEach((fn) => fn());
    subscribeAdminData(ping);
    subscribeOpsRecords(ping);
    // Every public method saves what it changed once it returns.
    const proto = VerificationStoreService.prototype;
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === 'constructor' || name === 'subscribe' || name.startsWith('_')) continue;
      const fn = Object.getOwnPropertyDescriptor(proto, name)?.value;
      if (typeof fn !== 'function') continue;
      (this as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        this.depth += 1;
        let out: unknown;
        try {
          out = (fn as (...a: unknown[]) => unknown).apply(this, args);
        } finally {
          this.depth -= 1;
        }
        if (this.depth > 0) return out;
        if (out instanceof Promise) {
          // A change is done only when the database holds it: a refused save rejects with the server's reason.
          return out.then(async (value) => {
            this._persist();
            await confirmOpsRecords();
            return value;
          });
        }
        this._persist();
        return out;
      };
    }
  }

  private _build() {
    const key = `${adminDataVersion()}:${opsRecordsVersion()}`;
    if (key === this.cacheKey) return this.cache;
    const overlays = new Map(opsRecords<Record<string, unknown>>('VERIFICATION_SUBJECT').map((r) => [r.id, r.data]));
    this.built.clear();
    const apply = <T extends { id: string }>(kind: SubjectKind, base: T): T => {
      const id = `${kind}:${base.id}`;
      const merged = this._withFile(kind, { ...base, ...(overlays.get(id) ?? {}) } as T);
      this.built.set(id, { base, json: JSON.stringify(merged) });
      return merged;
    };
    const operators = apiUsers()
      .filter((u) => u.roles.some((r) => /operator|supervisor/i.test(r)))
      .map(toStaffMember);
    this.cache = {
      drivers: apiDrivers().map(toAdminDriver).map((d) => apply('Driver', d)),
      ambulances: auditStore.getAmbulances().map((a) => apply('Ambulance', { ...a, registrationNumberMasked: maskIdentifier(a.registrationNumber) })),
      staff: [...apiProfessionals().map(toClinicalStaff), ...operators].map((m) => apply('Staff', m)),
    };
    this.cacheKey = key;
    return this.cache;
  }

  /** Document counts and link status come from the person's or vehicle's own verification file. */
  private _withFile<T extends { id: string }>(kind: SubjectKind, subject: T): T {
    const own = this.applications.filter((a) => a.subjectId === subject.id);
    const applicationId = (subject as { applicationId?: string }).applicationId;
    const app = own[0] ?? (applicationId ? this.applications.find((a) => a.id === applicationId) : undefined);
    if (!app) return subject;
    const docs = kind === 'Driver' && app.subjectType === 'Ambulance' ? app.documents.filter(isDriverDoc)
      : kind === 'Ambulance' ? app.documents.filter((d) => !isDriverDoc(d)) : app.documents;
    const { accepted, total } = countDocs(docs);
    const file = kind === 'Driver' ? { documentsProgress: { accepted, total } }
      : { documentsAcceptedCount: accepted, documentsTotalCount: total, acceptedDocsCount: accepted, totalDocsCount: total };
    return { ...subject, ...file, applicationId: app.id, ...(kind === 'Ambulance' ? {} : { linkStatus: app.link.status }) };
  }

  /** Saves changed subjects and applications (only what changed is sent). */
  _persist() {
    const changed: { id: string; data: Record<string, unknown> }[] = [];
    const visit = (kind: SubjectKind, list: { id: string }[]) => {
      for (const item of list) {
        const id = `${kind}:${item.id}`;
        const entry = this.built.get(id);
        const json = JSON.stringify(item);
        if (!entry || entry.json === json) continue;
        entry.json = json;
        changed.push({ id, data: diffOf(entry.base, item) });
      }
    };
    visit('Driver', this.cache.drivers);
    visit('Ambulance', this.cache.ambulances);
    visit('Staff', this.cache.staff);
    if (changed.length) saveOpsRecords('VERIFICATION_SUBJECT', changed);
    saveOpsRecords('VERIFICATION_APPLICATION', this.applications.map((a) => ({ id: a.id, data: a })));
  }

  private get applications(): VerificationApplication[] {
    return opsRecords<VerificationApplication>('VERIFICATION_APPLICATION')
      .map((r) => r.data)
      .sort((a, b) => (a.id < b.id ? 1 : -1));
  }

  private get drivers() {
    return this._build().drivers;
  }

  private get ambulances() {
    return this._build().ambulances;
  }

  private _addApplication(app: VerificationApplication) {
    saveOpsRecords('VERIFICATION_APPLICATION', [{ id: app.id, data: app }]);
    return opsRecords<VerificationApplication>('VERIFICATION_APPLICATION').find((r) => r.id === app.id)?.data ?? app;
  }

  private async syncVerification(subjectType: string, subjectId: string, status: ApplicationStatus) {
    const verification = DB_VERIFICATION[status];
    if (!verification) return;
    const path = subjectType === 'Ambulance' ? 'ambulances' : subjectType === 'Driver' ? 'drivers'
      : isProfessionalRole(subjectType) ? 'professionals' : subjectType === 'Provider' ? 'providers' : null;
    if (!path) return;
    await adminWrite('PUT', `/api/v1/admin/${path}/${encodeURIComponent(subjectId)}`, { verification });
  }

  // -------------------------------------------------------------
  // Applications & Queue
  // -------------------------------------------------------------

  getApplications() {
    return [...this.applications];
  }

  getApplication(id: string) {
    return this.applications.find((a) => a.id === id) || null;
  }

  getQueueKPIs() {
    const openApps = this.applications.filter(
      (a) => a.status !== 'APPROVED' && a.status !== 'APPROVED_WITH_RESTRICTIONS' && a.status !== 'REJECTED' && a.status !== 'ARCHIVED'
    );
    const awaitingDocs = this.applications.filter((a) => a.status === 'DRAFT');
    const underReviewOrResubmitted = this.applications.filter(
      (a) => a.status === 'UNDER_REVIEW' || a.status === 'SUBMITTED' || a.status === 'RESUBMITTED'
    );
    const correctionRequired = this.applications.filter((a) => a.status === 'CORRECTION_REQUIRED');
    const expiring = this.getExpiringDocuments(30, true);

    return {
      openCount: openApps.length,
      awaitingDocsCount: awaitingDocs.length,
      underReviewCount: underReviewOrResubmitted.length,
      correctionRequiredCount: correctionRequired.length,
      expiringWithin30DaysCount: expiring.filter((d) => !d.isExpired).length,
      expiredCount: expiring.filter((d) => d.isExpired).length,
    };
  }



  // -------------------------------------------------------------
  // Reviewer Actions (Accept, Correction, Reject, Final Decision)
  // -------------------------------------------------------------

  async acceptDocument(
    applicationId: string,
    documentId: string,
    reviewer: string,
    authenticityConfirmed: boolean,
    notes?: string
  ): Promise<boolean> {
    if (!authenticityConfirmed) return false;
    const app = this.getApplication(applicationId);
    if (!app) return false;

    const doc = app.documents.find((d) => d.id === documentId);
    if (!doc || doc.versions.length === 0) return false;

    const latest = doc.versions[doc.versions.length - 1];
    // Rule: Expired date can never be accepted
    if (latest.expiryDate && new Date(latest.expiryDate) < new Date()) {
      return false;
    }

    latest.reviewerDecision = 'Accepted';
    latest.reviewedBy = reviewer;
    latest.reviewedAt = nowLabel();
    latest.reviewerComment = notes;
    doc.status = 'Accepted';

    // Auto close any matching finding
    const matchingFinding = app.findings.find((f) => f.requirementKey === doc.requirementKey && f.status !== 'Closed');
    if (matchingFinding) {
      matchingFinding.status = 'Closed';
      matchingFinding.closedBy = reviewer;
      matchingFinding.closedAt = nowLabel();
    }

    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor: reviewer,
      actorRole: 'Reviewer',
      action: 'Document Accepted',
      newValue: doc.label,
      reason: notes || 'Verified against authority or verified original',
    });

    return true;
  }

  async requestCorrection(
    applicationId: string,
    documentId: string,
    reviewer: string,
    issue: string,
    evidenceNeeded: string
  ): Promise<VerificationFinding | null> {
    const app = this.getApplication(applicationId);
    if (!app) return null;

    const doc = app.documents.find((d) => d.id === documentId);
    if (!doc || doc.versions.length === 0) return null;

    const latest = doc.versions[doc.versions.length - 1];
    latest.reviewerDecision = 'Correction required';
    latest.reviewerComment = issue;
    latest.reviewedBy = reviewer;
    latest.reviewedAt = nowLabel();
    doc.status = 'Correction required';

    app.status = 'CORRECTION_REQUIRED';

    const finding: VerificationFinding = {
      id: `FND-${String(Date.now()).slice(-5)}`,
      applicationId,
      severity: 'Major',
      requirementKey: doc.requirementKey,
      requirementLabel: doc.label,
      documentOrField: doc.label,
      issue,
      evidenceNeeded,
      owner: app.subjectName,
      dueDate: inDays(7),
      status: 'Open',
    };

    app.findings.unshift(finding);

    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor: reviewer,
      actorRole: 'Reviewer',
      action: 'Correction Requested',
      previousValue: 'Uploaded',
      newValue: 'Correction Required',
      reason: `${issue} (Evidence needed: ${evidenceNeeded})`,
      relatedRef: finding.id,
    });

    return finding;
  }

  async rejectDocument(applicationId: string, documentId: string, reviewer: string, reason: string): Promise<boolean> {
    const app = this.getApplication(applicationId);
    if (!app) return false;
    const doc = app.documents.find((d) => d.id === documentId);
    if (!doc || doc.versions.length === 0) return false;

    const latest = doc.versions[doc.versions.length - 1];
    latest.reviewerDecision = 'Rejected';
    latest.reviewerComment = reason;
    latest.reviewedBy = reviewer;
    latest.reviewedAt = nowLabel();
    doc.status = 'Rejected';

    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor: reviewer,
      actorRole: 'Reviewer',
      action: 'Document Rejected',
      newValue: doc.label,
      reason,
    });

    return true;
  }

  async recordFinalDecision(
    applicationId: string,
    approver: string,
    outcome: 'Approve' | 'Approve with restrictions' | 'Correction required' | 'Reject',
    payload: {
      approvedCapabilities: string[];
      approvedPatientGroups: string[];
      excludedCapabilities?: string[];
      operatingRestrictions?: string;
      reason: string;
    }
  ): Promise<boolean> {
    const found = this.getApplication(applicationId);
    if (!found) return false;
    // The account or vehicle itself first: when the server refuses, no decision is recorded.
    const next: ApplicationStatus = outcome === 'Approve' ? 'APPROVED' : outcome === 'Approve with restrictions'
      ? 'APPROVED_WITH_RESTRICTIONS' : outcome === 'Correction required' ? 'CORRECTION_REQUIRED' : 'REJECTED';
    await this.syncVerification(found.subjectType, found.subjectId, next);
    const app = this.getApplication(applicationId)!;

    const decisionRef = `DEC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    app.finalDecision = {
      outcome,
      approvedCapabilities: payload.approvedCapabilities,
      approvedPatientGroups: payload.approvedPatientGroups,
      excludedCapabilities: payload.excludedCapabilities,
      operatingRestrictions: payload.operatingRestrictions,
      decisionDate: nowLabel(),
      decidedBy: approver,
      decisionRef,
    };

    app.status = next;

    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor: approver,
      actorRole: 'Admin',
      action: `Final Decision: ${outcome}`,
      newValue: app.status,
      reason: payload.reason,
      relatedRef: decisionRef,
    });

    if (app.subjectType === 'Ambulance') {
      const amb = this.getAmbulance(app.subjectId);
      if (amb) {
        amb.applicationStatus = app.status;
        if (outcome === 'Approve with restrictions') {
          amb.bookingAvailability = 'Restricted';
        }
      }
    } else if (app.subjectType === 'Driver') {
      const drv = this.getDriver(app.subjectId);
      if (drv) drv.verificationStatus = app.status;
    } else if (isProfessionalRole(app.subjectType)) {
      const doc = this.getStaffMember(app.subjectId);
      if (doc) doc.verificationStatus = app.status;
    }

    return true;
  }

  /** Showing a full document number is written to the application's history. */
  async recordReveal(applicationId: string, actor: string, field: string) {
    const app = this.getApplication(applicationId);
    if (!app) return;
    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor,
      actorRole: 'Reviewer',
      action: 'Sensitive Identifier Revealed',
      reason: `Inspected full value for ${field}`,
    });
  }

  // -------------------------------------------------------------
  // Link Management
  // -------------------------------------------------------------

  async copyLink(applicationId: string, actor: string) {
    const app = this.getApplication(applicationId);
    if (!app) return;
    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor,
      actorRole: 'Admin',
      action: 'Verification Link Copied',
      reason: 'Link clipboard export',
    });
  }

  /** Resend = e-mail the same upload link again (see sendLink). */
  resendLink(applicationId: string, actor: string) {
    return this.sendLink(applicationId, actor);
  }

  /**
   * E-mails the person their document upload link through the server (AF_SMTP_*). The server makes an
   * unguessable token, records the send in the application history and returns the page address.
   */
  async sendLink(applicationId: string, actor: string, email?: string): Promise<SendLinkResult> {
    try {
      await confirmOpsRecords(); // the application must be on the server first
      const out = await adminWrite<SendLinkResult>('POST', `/api/v1/admin/verification/${encodeURIComponent(applicationId)}/send-link`,
        { actor, email: email || undefined });
      await loadOpsRecords(true);
      const app = this.getApplication(applicationId);
      if (app) {
        const status = out.emailed ? 'Sent' : 'Link shared';
        const subject = app.subjectType === 'Driver' ? this.getDriver(app.subjectId)
          : isProfessionalRole(app.subjectType) ? this.getStaffMember(app.subjectId) : null;
        if (subject) (subject as { linkStatus?: string }).linkStatus = status;
      }
      return out;
    } catch (e) {
      return { emailed: false, to: email ?? '', url: '', error: e instanceof Error ? e.message : String(e) };
    }
  }

  /** Makes a new link; the old one stops working at once. */
  async regenerateLink(applicationId: string, actor: string, reason: string) {
    const app = this.getApplication(applicationId);
    if (!app) return;
    app.link.token = newToken();
    app.linkToken = app.link.token; // the server accepts either field, so both must change
    app.link.status = 'Not sent';
    app.link.sentTime = '';
    app.link.openedTime = undefined;
    app.link.expiryTime = inDays(7);
    app.link.isRevoked = false;
    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor,
      actorRole: 'Admin',
      action: 'Verification Link Regenerated',
      reason,
    });
  }

  /**
   * Opens a new verification file for someone already on record and e-mails them the upload link. Their
   * current approval stays as it is until a new decision is recorded.
   */
  async requestReverification(kind: 'Driver' | 'Staff', subjectId: string, actor: string) {
    const person = kind === 'Driver' ? this.getDriver(subjectId) : this.getStaffMember(subjectId);
    if (!person) return { error: 'This person is not on record any more.' };
    const role = (kind === 'Driver' ? 'Driver' : (person as StaffMember).role) as 'Driver' | ProfessionalRole;
    const id = newId('APP');
    const link = newLink(person.name, person.email ?? '', role, `${role} ${subjectId}`, 'Email');
    this._addApplication({
      id,
      type: REVERIFY_TYPE,
      subjectType: role,
      subjectId,
      subjectName: person.name,
      subjectSubtext: role,
      status: 'DRAFT',
      link,
      linkToken: link.token,
      registeredBy: actor,
      registeredAt: nowLabel(),
      lastUpdatedAt: nowLabel(),
      waitingSinceHours: 0,
      documents: requiredDocuments(role),
      findings: [],
      reviewLanes: {},
      history: [{ id: `H-${Date.now()}`, timestamp: nowLabel(), actor, actorRole: 'Admin', action: 'Re-verification Requested' }],
    });
    const sent = await this.sendLink(id, actor);
    return { applicationId: id, sent };
  }

  async revokeLink(applicationId: string, actor: string, reason: string) {
    const app = this.getApplication(applicationId);
    if (!app) return;
    app.link.status = 'Revoked';
    app.link.isRevoked = true;
    app.link.revokedReason = reason;
    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor,
      actorRole: 'Admin',
      action: 'Verification Link Revoked',
      newValue: 'Revoked',
      reason,
    });
  }

  async extendLinkExpiry(applicationId: string, actor: string, additionalDays: number, reason: string) {
    const app = this.getApplication(applicationId);
    if (!app) return;
    app.link.expiryTime = inDays(additionalDays);
    app.history.unshift({
      id: `H-${Date.now()}`,
      timestamp: nowLabel(),
      actor,
      actorRole: 'Admin',
      action: `Link Expiry Extended by ${additionalDays} days`,
      reason,
    });
  }

  // -------------------------------------------------------------
  // Booking Eligibility Engine (§9)
  // -------------------------------------------------------------

  /** Why this driver cannot take bookings, or null when they can. */
  _driverProblem(driver: Driver | null): string | null {
    if (!driver) return 'No driver assigned to this vehicle.';
    if (driver.verificationStatus !== 'APPROVED' && driver.verificationStatus !== 'APPROVED_WITH_RESTRICTIONS') {
      return `${driver.name}'s verification is ${driver.verificationStatus}.`;
    }
    const left = daysUntil(driver.licenceExpiry);
    if (left !== null && left < 0) return `${driver.name}'s driving licence has expired.`;
    return null;
  }

  computeBookingEligibility(vehicleId: string): BookingEligibility {
    const amb = this.getAmbulance(vehicleId);
    if (!amb) {
      return {
        vehicleId,
        isEligible: false,
        availability: 'Pending verification',
        primarySummary: 'Vehicle record not found in fleet master.',
        capabilityResults: [],
        conditions: [],
      };
    }

    const app = amb.applicationId ? this.getApplication(amb.applicationId) : null;
    const assignedDriver = amb.currentDriverId ? this.getDriver(amb.currentDriverId) : null;

    const approved = amb.applicationStatus === 'APPROVED' || amb.applicationStatus === 'APPROVED_WITH_RESTRICTIONS';
    const requiredPapers = (app?.documents ?? []).filter((d) => !isDriverDoc(d) && d.rule === 'Required');
    const acceptedPapers = countDocs(requiredPapers).accepted;
    const driverProblem = this._driverProblem(assignedDriver);

    const conditions = [
      {
        conditionKey: 'app_approved',
        label: 'Application Approved',
        status:
          amb.applicationStatus === 'APPROVED' || amb.applicationStatus === 'APPROVED_WITH_RESTRICTIONS'
            ? ('pass' as const)
            : ('fail' as const),
        explanation:
          amb.applicationStatus === 'APPROVED'
            ? 'Application approved.'
            : amb.applicationStatus === 'APPROVED_WITH_RESTRICTIONS'
            ? 'Approved with operating restrictions.'
            : `Application is ${amb.applicationStatus || 'DRAFT'}. Awaiting approval.`,
      },
      {
        conditionKey: 'legal_verified',
        label: 'Vehicle Papers Accepted',
        status:
          amb.bookingAvailability !== 'Suspended' && (requiredPapers.length ? acceptedPapers === requiredPapers.length : approved)
            ? ('pass' as const)
            : ('fail' as const),
        explanation:
          amb.bookingAvailability === 'Suspended'
            ? 'Vehicle suspended by an administrator.'
            : requiredPapers.length
            ? `${acceptedPapers} of ${requiredPapers.length} required vehicle documents accepted.`
            : approved
            ? 'Approved by an administrator. No documents are on file for this vehicle.'
            : 'No documents are on file for this vehicle.',
      },
      {
        conditionKey: 'driver_eligible',
        label: 'Assigned Driver Verified',
        status: driverProblem ? ('fail' as const) : ('pass' as const),
        explanation: driverProblem ?? `${assignedDriver?.name} is verified and their licence is in date.`,
      },
      {
        conditionKey: 'medicine_readiness',
        label: 'Medicine & Equipment Readiness',
        status: amb.lastAuditDate && (amb.baselineGapsCount || 0) === 0 ? ('pass' as const) : ('fail' as const),
        explanation: !amb.lastAuditDate
          ? 'No medicine audit has been submitted for this vehicle yet.'
          : (amb.baselineGapsCount || 0) === 0
          ? 'The latest medicine audit has no missing mandatory items.'
          : `The latest medicine audit reports ${amb.baselineGapsCount} mandatory item(s) missing.`,
      },
      {
        conditionKey: 'activated_step',
        label: 'Booking Activation Confirmed',
        status: amb.bookingAvailability === 'Active for bookings' ? ('pass' as const) : ('fail' as const),
        explanation:
          amb.bookingAvailability === 'Active for bookings'
            ? 'Vehicle is active for bookings.'
            : `Current booking availability is "${amb.bookingAvailability}".`,
      },
    ];

    const isEligible = conditions.every((c) => c.status === 'pass');

    const unmet = conditions.find((c) => c.status === 'fail');
    const primarySummary = unmet ? `Not ready: ${unmet.explanation}` : 'Ready for dispatch.';

    return {
      vehicleId,
      isEligible,
      availability: amb.bookingAvailability || 'Pending verification',
      primarySummary,
      capabilityResults: [],
      conditions,
    };
  }

  async activateAmbulanceForBookings(vehicleId: string, actor: string): Promise<boolean> {
    if (!this.getAmbulance(vehicleId)) return false;
    await adminWrite('PUT', `/api/v1/admin/ambulances/${encodeURIComponent(vehicleId)}`, { verification: 'verified', availability: 'available' });
    const amb = this.getAmbulance(vehicleId);
    if (!amb) return false;
    amb.bookingAvailability = 'Active for bookings';
    const app = amb.applicationId ? this.getApplication(amb.applicationId) : null;
    if (app) {
      app.history.unshift({
        id: `H-${Date.now()}`,
        timestamp: nowLabel(),
        actor,
        actorRole: 'Admin',
        action: 'Activated for Bookings',
        newValue: 'Active for bookings',
        reason: 'Pre-flight dispatch eligibility confirmed',
      });
    }
    return true;
  }

  async suspendAmbulance(vehicleId: string, actor: string, reason: string): Promise<boolean> {
    if (!this.getAmbulance(vehicleId)) return false;
    await adminWrite('PUT', `/api/v1/admin/ambulances/${encodeURIComponent(vehicleId)}`, { verification: 'suspended', availability: 'unavailable' });
    const amb = this.getAmbulance(vehicleId);
    if (!amb) return false;
    amb.bookingAvailability = 'Suspended';
    const app = amb.applicationId ? this.getApplication(amb.applicationId) : null;
    if (app) {
      app.history.unshift({
        id: `H-${Date.now()}`,
        timestamp: nowLabel(),
        actor,
        actorRole: 'Admin',
        action: 'Vehicle Suspended',
        newValue: 'Suspended',
        reason,
      });
    }
    return true;
  }

  // -------------------------------------------------------------
  // Entity Accessors
  // -------------------------------------------------------------

  getDrivers() {
    return [...this.drivers];
  }

  getDriver(id: string) {
    return this.drivers.find((d) => d.id === id) || null;
  }

  getStaffMembers(category?: 'Doctor' | 'Operator') {
    const all = this._build().staff;
    if (!category) return [...all];
    return all.filter((s) => s.category === category);
  }

  getStaffMember(id: string) {
    return this._build().staff.find((s) => s.id === id) || null;
  }

  getStaff(): StaffMember[] {
    return this.getStaffMembers();
  }

  getAmbulances() {
    return [...this.ambulances];
  }

  getAmbulance(id: string) {
    return this.ambulances.find((a) => a.id === id) || null;
  }

  subscribe(listener: () => void): () => void {
    this.subscribers.push(listener);
    return () => {
      this.subscribers = this.subscribers.filter((s) => s !== listener);
    };
  }

  // -------------------------------------------------------------
  // Registration (creates the database rows first)
  // -------------------------------------------------------------

  /** Register a driver with a Driver app login; the server returns the one-time password once (`credentials`). */
  async addDriver(data: {
    name: string;
    mobile: string;
    email?: string;
    employmentRelationship: 'Employee' | 'Contractor' | 'Other';
    preferredLocation: string;
    assignedVehicleId?: string;
    registeredBy: string;
  }): Promise<{ driver: Driver; application: VerificationApplication; credentials?: LoginCredentials }> {
    const created = await adminWrite<ApiDriver>('POST', '/api/v1/admin/drivers', {
      fullName: data.name,
      phone: data.mobile,
      email: data.email || undefined,
      ambulanceId: data.assignedVehicleId || undefined,
    });
    const appId = newId('APP');
    const driver = this.getDriver(created.id) ?? toAdminDriver(created);
    Object.assign(driver, {
      employmentRelationship: data.employmentRelationship,
      preferredLocation: data.preferredLocation,
      verificationStatus: 'DRAFT',
      documentsProgress: { accepted: 0, total: DRIVER_DOCUMENT_REQUIREMENTS.length },
      linkStatus: 'Not sent',
      accountStatus: 'Pending verification',
      applicationId: appId,
    });
    const application = this._addApplication({
      id: appId,
      type: 'New registration',
      subjectType: 'Driver',
      subjectId: driver.id,
      subjectName: data.name,
      subjectSubtext: `Driver · ${data.preferredLocation || '-'}`,
      status: 'DRAFT',
      link: newLink(data.name, driver.mobileMasked, 'Driver', `Driver ${driver.id}`, 'WhatsApp'),
      registeredBy: data.registeredBy,
      registeredAt: nowLabel(),
      lastUpdatedAt: nowLabel(),
      waitingSinceHours: 0,
      documents: requiredDocuments('Driver'),
      findings: [],
      reviewLanes: {},
      history: [{ id: `H-${Date.now()}`, timestamp: nowLabel(), actor: data.registeredBy, actorRole: 'Admin', action: 'Driver Registration Created' }],
    });
    return { driver, application, credentials: created.credentials };
  }

  async registerCombinedAmbulanceAndDriver(data: {
    registrationNumber: string;
    manufacturer: string;
    model: string;
    baseStation: string;
    level: string;
    operatingArrangement: string;
    driverName: string;
    driverMobile: string;
    /** Driver app sign-in email; needed when the driver is new or has no login yet. */
    driverEmail?: string;
    licenceNumber: string;
    licenceExpiry: string;
    employmentRelationship: 'Employee' | 'Contractor' | 'Other';
    registeredBy: string;
  }): Promise<{ ambulance: Ambulance; driver: Driver; application: VerificationApplication; credentials?: LoginCredentials }> {
    const amb = await adminWrite<ApiAmbulance>('POST', '/api/v1/admin/ambulances', {
      registrationNumber: data.registrationNumber,
      tier: TIER[data.level] ?? 'BLS',
      make: data.manufacturer || undefined,
      model: data.model || undefined,
      baseLocation: data.baseStation || undefined,
      displayName: [data.manufacturer, data.model].filter(Boolean).join(' ') || undefined,
    });
    const existing = this.drivers.find(
      (d) => d.mobile === data.driverMobile || d.name.toLowerCase() === data.driverName.toLowerCase()
    );
    const drv = existing
      ? await adminWrite<ApiDriver>('PUT', `/api/v1/admin/drivers/${encodeURIComponent(existing.id)}`, {
          ambulanceId: amb.id,
          // an existing driver without a login gets one now
          email: !existing.email && data.driverEmail ? data.driverEmail : undefined,
        })
      : await adminWrite<ApiDriver>('POST', '/api/v1/admin/drivers', {
          fullName: data.driverName,
          phone: data.driverMobile,
          email: data.driverEmail || undefined,
          licenceNumber: data.licenceNumber || undefined,
          licenceExpiry: data.licenceExpiry || undefined,
          ambulanceId: amb.id,
        });
    const appId = newId('APP');
    const driver = this.getDriver(drv.id) ?? toAdminDriver(drv);
    Object.assign(driver, {
      employmentRelationship: data.employmentRelationship,
      preferredLocation: data.baseStation,
      applicationId: driver.applicationId || appId,
      linkStatus: 'Not sent',
    });
    const ambulance = this.getAmbulance(amb.id)!;
    if (ambulance) {
      Object.assign(ambulance, {
        applicationStatus: 'DRAFT',
        bookingAvailability: 'Pending verification',
        applicationId: appId,
        documentsAcceptedCount: 0,
        documentsTotalCount: AMBULANCE_DOCUMENT_REQUIREMENTS.length,
      });
    }
    const application = this._addApplication({
      id: appId,
      type: 'New registration',
      subjectType: 'Ambulance',
      subjectId: amb.id,
      subjectName: `${amb.id} (${data.registrationNumber}) + Driver: ${driver.name}`,
      subjectSubtext: `${data.level} ${[data.manufacturer, data.model].filter(Boolean).join(' ')} · Dedicated Driver: ${driver.name} (${driver.id})`,
      status: 'DRAFT',
      link: newLink(driver.name, driver.mobileMasked, 'Driver', `Ambulance ${amb.id} & Driver ${driver.id}`, 'WhatsApp'),
      registeredBy: data.registeredBy,
      registeredAt: nowLabel(),
      lastUpdatedAt: nowLabel(),
      waitingSinceHours: 0,
      documents: [...requiredDocuments('Ambulance'), ...requiredDocuments('Driver', 'drv-')],
      findings: [],
      reviewLanes: {},
      history: [
        {
          id: `H-${Date.now()}`,
          timestamp: nowLabel(),
          actor: data.registeredBy,
          actorRole: 'Admin',
          action: 'Combined Ambulance & Dedicated Driver Registration Created',
        },
      ],
    });
    return { ambulance: ambulance ?? ({ id: amb.id } as Ambulance), driver, application, credentials: drv.credentials };
  }

  /** Register a doctor or nurse (af_healthcare_professionals) and open their verification file. */
  async registerClinicalStaff(data: {
    name: string;
    email: string;
    phone: string;
    role: StaffRole;
    employeeId: string;
    registrationNumber?: string;
    registrationAuthority?: string;
    specialty?: string;
    firstHourRupees?: number;
    extraHourRupees?: number;
    registeredBy: string;
  }): Promise<{ application: VerificationApplication; staffMember: StaffMember; link: VerificationLink; credentials?: LoginCredentials; sent?: SendLinkResult }> {
    const role: ProfessionalRole = isProfessionalRole(data.role) ? data.role : 'Doctor';
    const type = providerTypeByRole(role)!;
    const created = await adminWrite<ApiProfessional>('POST', '/api/v1/admin/professionals', {
      fullName: role === 'Doctor' && !/^dr\.?\s/i.test(data.name) ? `Dr. ${data.name}` : data.name,
      professionalType: type.apiType,
      specialization: data.specialty || undefined,
      registrationNumber: data.registrationNumber || undefined,
      registrationAuthority: data.registrationAuthority || undefined,
      email: data.email || undefined,
      phone: data.phone || undefined,
      firstHourRupees: data.firstHourRupees ?? undefined,
      extraHourRupees: data.extraHourRupees ?? undefined,
    });
    const appId = newId('APP');
    const staffMember = this.getStaffMember(created.id) ?? toClinicalStaff(created);
    Object.assign(staffMember, {
      employeeId: data.employeeId,
      applicationId: appId,
      verificationStatus: 'DRAFT',
      linkStatus: 'Not sent',
      acceptedDocsCount: 0,
      totalDocsCount: requiredDocuments(role).length,
      documentsAcceptedCount: 0,
      documentsTotalCount: requiredDocuments(role).length,
    });
    const link = newLink(data.name, data.phone ? `+91 ••••• •${data.phone.slice(-4)}` : data.email, role, `Clinical Staff ${created.id}`, 'Email');
    const application = this._addApplication({
      id: appId,
      type: 'New registration',
      subjectType: role,
      subjectId: created.id,
      subjectName: staffMember.name,
      subjectSubtext: `${role} · ${staffMember.region ?? ''}`,
      status: 'DRAFT',
      link,
      linkToken: link.token,
      registeredBy: data.registeredBy,
      registeredAt: nowLabel(),
      lastUpdatedAt: nowLabel(),
      waitingSinceHours: 0,
      documents: requiredDocuments(role),
      findings: [],
      reviewLanes: {},
      history: [{ id: `H-${Date.now()}`, timestamp: nowLabel(), actor: data.registeredBy, actorRole: 'Admin', action: `${role} Registered` }],
    } as VerificationApplication);
    const sent = data.email ? await this.sendLink(application.id, data.registeredBy, data.email) : undefined;
    const saved = this.getApplication(application.id) ?? application;
    // After sending, the saved application carries the real link (token, sent time, status).
    return { application: saved, staffMember, link: saved.link ?? link, credentials: created.credentials, sent };
  }

  /** Opens a verification file for a care provider and e-mails them the upload link. */
  async registerProviderApplication(data: { providerId: string; name: string; email?: string; registeredBy: string }) {
    const appId = newId('APP');
    const link = newLink(data.name, data.email ?? '', 'Provider', `Care Provider ${data.providerId}`, 'Email');
    const application = this._addApplication({
      id: appId,
      type: 'New registration',
      subjectType: 'Provider',
      subjectId: data.providerId,
      subjectName: data.name,
      subjectSubtext: 'Care provider',
      status: 'DRAFT',
      link,
      linkToken: link.token,
      registeredBy: data.registeredBy,
      registeredAt: nowLabel(),
      lastUpdatedAt: nowLabel(),
      waitingSinceHours: 0,
      documents: requiredDocuments('Provider'),
      findings: [],
      reviewLanes: {},
      history: [{ id: `H-${Date.now()}`, timestamp: nowLabel(), actor: data.registeredBy, actorRole: 'Admin', action: 'Care Provider Registered' }],
    } as VerificationApplication);
    const sent = data.email ? await this.sendLink(application.id, data.registeredBy, data.email) : undefined;
    return { application: this.getApplication(application.id) ?? application, sent };
  }

  /** Create an Operations operator account. Returns the one-time password to hand over. */
  async registerOperator(data: {
    name: string;
    email: string;
    phone: string;
    employeeId: string;
    shift?: string;
    languages?: string;
    supervisor?: boolean;
  }): Promise<StaffMember & { credentials: LoginCredentials }> {
    const created = await adminWrite<{ id: string; credentials: LoginCredentials }>('POST', '/api/v1/admin/users', {
      fullName: data.name,
      email: data.email,
      phone: data.phone || undefined,
      role: data.supervisor ? 'SUPERVISOR' : 'OPERATOR',
    });
    const member = this.getStaffMember(created.id);
    if (member) Object.assign(member, { employeeId: data.employeeId, shift: data.shift });
    return {
      ...(member ?? ({ id: created.id, name: data.name, email: data.email, phone: data.phone, role: 'Operator', category: 'Operator', status: 'Active', qualificationsComplete: true, qualificationsProgress: 100, joinedDate: '' } as StaffMember)),
      credentials: created.credentials,
    };
  }

  /**
   * Documents and licences that expire within `days` (or already have): the latest version of
   * each uploaded document in open files, plus each driver's licence expiry from the database.
   */
  getExpiringDocuments(days = 30, includeExpired = false) {
    const limit = Date.now() + days * DAY;
    const out: {
      id: string; label: string; documentTitle: string; targetName: string; targetRef: string; subjectName: string;
      subjectId: string; expiryDate: string; daysLeft: number; daysRemaining: number; isExpired: boolean;
    }[] = [];
    const push = (id: string, label: string, subjectName: string, subjectId: string, expiry?: string) => {
      if (!expiry) return;
      const t = new Date(expiry).getTime();
      if (!Number.isFinite(t) || t > limit) return;
      const left = Math.ceil((t - Date.now()) / DAY);
      if (left < 0 && !includeExpired) return;
      out.push({
        id, label, documentTitle: label, targetName: `${subjectName} (${subjectId})`, targetRef: subjectId, subjectName, subjectId,
        expiryDate: new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        daysLeft: left, daysRemaining: left, isExpired: left < 0,
      });
    };
    for (const app of this.applications) {
      for (const doc of app.documents) {
        const latest = doc.versions[doc.versions.length - 1];
        push(`${app.id}:${doc.id}`, doc.label, app.subjectName, app.subjectId, latest?.expiryDate);
      }
    }
    for (const d of this.drivers) push(`lic:${d.id}`, 'Driving licence', d.name, d.id, d.licenceExpiry);
    return out.sort((a, b) => a.daysLeft - b.daysLeft);
  }

  async toggleClinicalOversightLead(staffId: string, actor: string): Promise<boolean> {
    void actor;
    const doc = this.getStaffMember(staffId);
    if (!doc || doc.category !== 'Doctor') return false;
    doc.isClinicalOversightLead = !doc.isClinicalOversightLead;
    return true;
  }
}

export const verificationStore = new VerificationStoreService();
