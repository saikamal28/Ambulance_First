// Gap A5: pricing draft -> approval -> publication, with versions.
//
// Rules enforced here: a draft is not a price; an approver must be a different account
// from the author (separation of duties, O-10); publishing requires an approved version
// and the pricing.publish capability; a published version is immutable and supersedes
// the previous one instead of being edited in place.
//
// Versions are kept as PRICING_VERSION records on the server (/api/v1/ops/records), so
// every admin sees the same history. Publishing also writes the live rate card
// (setting pricing.ambulance) that quotes and the apps read. An empty database has no
// versions and no rate card.

import { Capability } from '../lib/permissions';
import { confirmOpsRecords, opsRecords, saveOpsRecords, subscribeOpsRecords } from '../../shared/opsRecords';
import { apiPricing, EMPTY_PRICE_CONFIG, savePricing } from '../../shared/opsServer';

export type PricingVersionStatus = 'Draft' | 'Awaiting approval' | 'Approved' | 'Published' | 'Superseded';

export interface PricingVersion {
  id: string;
  version: number;
  status: PricingVersionStatus;
  baseDispatchFare: number;
  perKmRate: number;
  effectiveDate: string;
  justification: string;
  createdBy: string;
  createdById: string;
  createdAt: string;
  approvedBy?: string;
  approvedById?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedById?: string;
  publishedAt?: string;
  supersededByVersion?: number;
}

export interface PricingActor {
  id: string;
  name: string;
  capabilities: Capability[];
}

export type PricingErrorCode =
  | 'NOT_FOUND'
  | 'INVALID_STATE'
  | 'SEPARATION_OF_DUTIES'
  | 'NOT_AUTHORIZED'
  | 'VALIDATION_ERROR';

export type PricingResult =
  | { ok: true; version: PricingVersion }
  | { ok: false; code: PricingErrorCode; message: string };

function now(): string {
  return new Date().toISOString();
}

class PricingStoreService {
  private listeners: (() => void)[] = [];

  constructor() {
    subscribeOpsRecords(() => this.listeners.forEach((l) => l()));
  }

  private get versions(): PricingVersion[] {
    return opsRecords<PricingVersion>('PRICING_VERSION').map((r) => r.data);
  }

  private set versions(next: PricingVersion[]) {
    saveOpsRecords('PRICING_VERSION', next.map((v) => ({ id: v.id, data: v })));
  }

  subscribe(listener: () => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /** Persist every version (only changed ones are sent), tell the pages, and wait until it is stored. */
  private async notify() {
    this.versions = this.versions;
    this.listeners.forEach((l) => l());
    await confirmOpsRecords();
  }

  getVersions(): PricingVersion[] {
    return [...this.versions].sort((a, b) => b.version - a.version);
  }

  getPublished(): PricingVersion | null {
    return this.versions.find((v) => v.status === 'Published') ?? null;
  }

  getOpenDraft(): PricingVersion | null {
    return (
      this.versions.find((v) => v.status === 'Draft' || v.status === 'Awaiting approval' || v.status === 'Approved') ??
      null
    );
  }

  getVersion(id: string): PricingVersion | null {
    return this.versions.find((v) => v.id === id) ?? null;
  }

  /** Create or update the open draft. Publishing is a separate, approved step. */
  async saveDraft(
    input: { baseDispatchFare: number; perKmRate: number; effectiveDate: string; justification: string },
    actor: PricingActor
  ): Promise<PricingResult> {
    if (!actor.capabilities.includes('pricing.draft')) {
      return { ok: false, code: 'NOT_AUTHORIZED', message: 'This account cannot edit pricing drafts.' };
    }
    if (!input.justification.trim()) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'A justification is required for every rate change.' };
    }
    if (input.baseDispatchFare <= 0 || input.perKmRate <= 0) {
      return { ok: false, code: 'VALIDATION_ERROR', message: 'Rates must be greater than zero.' };
    }

    const existing = this.getOpenDraft();
    if (existing) {
      if (existing.status === 'Approved') {
        return {
          ok: false,
          code: 'INVALID_STATE',
          message: 'This version is approved. Start a new draft instead of editing an approved version.',
        };
      }
      existing.baseDispatchFare = input.baseDispatchFare;
      existing.perKmRate = input.perKmRate;
      existing.effectiveDate = input.effectiveDate;
      existing.justification = input.justification;
      await this.notify();
      return { ok: true, version: { ...existing } };
    }

    const highest = this.versions.reduce((max, v) => Math.max(max, v.version), 0);
    const nextVersion = highest + 1;
    const created: PricingVersion = {
      id: `RC-v${Math.floor(nextVersion / 10)}.${nextVersion % 10}`,
      version: nextVersion,
      status: 'Draft',
      baseDispatchFare: input.baseDispatchFare,
      perKmRate: input.perKmRate,
      effectiveDate: input.effectiveDate,
      justification: input.justification,
      createdBy: actor.name,
      createdById: actor.id,
      createdAt: now(),
    };
    this.versions = [created, ...this.versions];
    await this.notify();
    return { ok: true, version: { ...created } };
  }

  /** Move a draft into the approval queue. */
  async requestApproval(id: string, actor: PricingActor): Promise<PricingResult> {
    if (!actor.capabilities.includes('pricing.draft')) {
      return { ok: false, code: 'NOT_AUTHORIZED', message: 'This account cannot submit pricing drafts.' };
    }
    const version = this.getVersion(id);
    if (!version) return { ok: false, code: 'NOT_FOUND', message: 'Pricing version not found.' };
    if (version.status !== 'Draft') {
      return { ok: false, code: 'INVALID_STATE', message: `A ${version.status.toLowerCase()} version cannot be submitted for approval.` };
    }
    version.status = 'Awaiting approval';
    await this.notify();
    return { ok: true, version: { ...version } };
  }

  /** Approve. The approver must not be the author, and must hold pricing.publish. */
  async approve(id: string, actor: PricingActor): Promise<PricingResult> {
    if (!actor.capabilities.includes('pricing.publish')) {
      return { ok: false, code: 'NOT_AUTHORIZED', message: 'This account cannot approve pricing.' };
    }
    const version = this.getVersion(id);
    if (!version) return { ok: false, code: 'NOT_FOUND', message: 'Pricing version not found.' };
    // Separation of duties is checked before state: an author must never receive an
    // approval path, whatever state the draft is in.
    if (version.createdById === actor.id) {
      return {
        ok: false,
        code: 'SEPARATION_OF_DUTIES',
        message: 'The account that authored a pricing draft cannot approve it.',
      };
    }
    if (version.status !== 'Awaiting approval') {
      return { ok: false, code: 'INVALID_STATE', message: `A ${version.status.toLowerCase()} version cannot be approved.` };
    }
    version.status = 'Approved';
    version.approvedBy = actor.name;
    version.approvedById = actor.id;
    version.approvedAt = now();
    await this.notify();
    return { ok: true, version: { ...version } };
  }

  /** Publish an approved version. The previously published version is superseded. */
  async publish(id: string, actor: PricingActor): Promise<PricingResult> {
    if (!actor.capabilities.includes('pricing.publish')) {
      return { ok: false, code: 'NOT_AUTHORIZED', message: 'This account cannot publish pricing.' };
    }
    const version = this.getVersion(id);
    if (!version) return { ok: false, code: 'NOT_FOUND', message: 'Pricing version not found.' };
    if (version.status !== 'Approved') {
      return {
        ok: false,
        code: 'INVALID_STATE',
        message: 'Only an approved version can be published. A draft is not a price.',
      };
    }

    // The live rate card first: if the server refuses it, the version stays approved.
    const live = apiPricing() ?? EMPTY_PRICE_CONFIG;
    await savePricing({
      ...live,
      perKmRate: version.perKmRate,
      baseRates: { ...live.baseRates, ALS: version.baseDispatchFare },
    });

    const currentlyPublished = this.getPublished();
    if (currentlyPublished) {
      currentlyPublished.status = 'Superseded';
      currentlyPublished.supersededByVersion = version.version;
    }

    version.status = 'Published';
    version.publishedBy = actor.name;
    version.publishedById = actor.id;
    version.publishedAt = now();
    await this.notify();
    return { ok: true, version: { ...version } };
  }
}

export const pricingStore = new PricingStoreService();
