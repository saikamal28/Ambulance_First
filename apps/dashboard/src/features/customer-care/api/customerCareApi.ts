/**
 * Ambulance First - Customer Care API Repository
 *
 * All data access goes through this repository interface.
 * Single-owner Customer Care workflow (Call → Verify → Quote → Send → Follow up).
 * Storage goes through the API: bookings, Operations records, settings and notifications.
 */

import { connectRepositoryToBus } from '../../../shared/opsBusAdapter';
import {
  CustomerCareBooking,
  BookingStatus,
  BookingFilters,
  CustomerCareDashboardMetrics,
  CallLog,
  CallOutcome,
  VerificationChecklist,
  ActiveTrip,
  CustomerCareNotification,
  LifecycleEvent,
  StaffProfile,
  Quote,
  PriceConfig,
  QuoteChannel,
  AmbulanceTier,
  QuoteLineItem,
  AmbulanceFleetResource,
  AmbulanceAllocation,
  OperationalReadinessCheck,
  ProviderCategory,
  ProviderDirectoryItem,
  ProviderOffer,
  UnifiedException,
  DraftBooking,
  TelephoneIntakePayload,
  FleetAvailabilityCase,
  FleetAvailabilityCandidate,
  FleetAvailabilityRecord,
  FleetUnavailableReason,
  FleetCustomerCallOutcome,
  FleetCaseCallLog,
  FleetCaseTimelineEntry,
} from '../domain/types';
import { afToOpsBooking, healOpsBooking, intakeToAf, sameQuote, sendAllocation } from '../../../shared/opsBusAdapter';
import { busBooking, createBusBooking, readBus, refreshBusRoute, updateBusBooking, updateBusBookingNow } from '../../../shared/afBus';
import { deleteOpsDraft, opsRecords, saveOpsRecords, type OpsKind } from '../../../shared/opsRecords';
import {
  apiFleet,
  apiDriverLocation,
  apiMe,
  apiNotifications,
  apiPricing,
  apiProviders,
  EMPTY_PRICE_CONFIG,
  markApiNotificationRead,
} from '../../../shared/opsServer';

export interface CustomerCareApi {
  getDashboard(): Promise<CustomerCareDashboardMetrics>;
  getBookings(filters?: BookingFilters): Promise<{ bookings: CustomerCareBooking[]; total: number }>;
  getBookingDetails(bookingId: string): Promise<CustomerCareBooking>;
  /** Looks the pickup and destination up again on the server and works out the road distance. */
  refreshRoute(bookingId: string): Promise<CustomerCareBooking>;
  updateBookingStatus(
    bookingId: string,
    status: Exclude<BookingStatus, 'VERIFIED'>,
    agentName: string
  ): Promise<CustomerCareBooking>;
  getMyProfile(): Promise<StaffProfile>;

  // Call Logging
  getCallLogs(bookingId: string): Promise<CallLog[]>;
  saveCallLog(input: {
    bookingId: string;
    agentId: string;
    agentName: string;
    durationSeconds: number;
    outcome: CallOutcome;
    notes: string;
  }): Promise<CallLog>;

  // Verification
  verifyBooking(input: {
    bookingId: string;
    agentId: string;
    agentName: string;
    checklist: VerificationChecklist;
  }): Promise<CustomerCareBooking>;

  // Pricing & Quotation
  getPriceConfig(): Promise<PriceConfig>;
  calculateQuote(input: {
    ambulanceType: AmbulanceTier;
    distanceKm: number;
    oxygenRequired?: boolean;
    ventilatorRequired?: boolean;
    cardiacMonitorRequired?: boolean;
    doctorRequired?: boolean;
    paramedicRequired?: boolean;
    waitingHours?: number;
    isNightTime?: boolean;
    discountPercent?: number;
    discountReason?: string;
  }): Promise<{
    lineItems: QuoteLineItem[];
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
    needsSupervisorApproval: boolean;
    isOfficialTotal: boolean;
  }>;
  saveQuoteDraft(input: {
    bookingId: string;
    quoteId?: string;
    ambulanceType: AmbulanceTier;
    distanceKm: number;
    lineItems: QuoteLineItem[];
    subtotal: number;
    taxPercent: number;
    taxAmount: number;
    discountPercent: number;
    discountAmount: number;
    discountReason?: string;
    total: number;
    validityHours: number;
    terms: string;
    agentName: string;
  }): Promise<Quote>;
  sendQuote(input: {
    quoteId: string;
    channel: QuoteChannel;
    idempotencyKey: string;
    agentName: string;
  }): Promise<Quote>;
  reviseQuote(quoteId: string, reason: string, agentName: string): Promise<Quote>;
  getQuotes(bookingId: string): Promise<Quote[]>;
  getQuoteDetails(quoteId: string): Promise<Quote>;
  sendQuoteReminder(quoteId: string, agentName: string): Promise<Quote>;
  approveQuoteDiscount(quoteId: string, supervisorName: string): Promise<Quote>;
  getExpiringQuotes(): Promise<{ quote: Quote; booking: CustomerCareBooking; hoursLeft: number }[]>;

  // Trips & Notifications & Timeline
  getActiveTrips(): Promise<ActiveTrip[]>;
  getNotifications(): Promise<CustomerCareNotification[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  getBookingHistory(bookingId: string): Promise<LifecycleEvent[]>;
  checkDuplicateBooking(phone: string, pickupAddress: string): Promise<CustomerCareBooking | null>;
  createBookingFromChat(data: {
    callerName: string;
    callerPhone: string;
    patientName: string;
    patientAge: number;
    patientGender: 'Male' | 'Female' | 'Other';
    conditionSummary: string;
    pickupAddress: string;
    pickupCity: string;
    destinationHospital: string;
    destinationCity: string;
    isImmediate: boolean;
    oxygenRequired: boolean;
    ventilatorRequired: boolean;
    doctorRequired: boolean;
  }): Promise<CustomerCareBooking>;
  escalateBooking(bookingId: string, reason: string, severity: string, agentName: string): Promise<CustomerCareBooking>;
  cancelBooking(bookingId: string, reason: string, agentName: string): Promise<CustomerCareBooking>;
  getFleetAvailabilityCases(): Promise<FleetAvailabilityRecord[]>;
  getFleetAvailabilityCandidates(): Promise<FleetAvailabilityCandidate[]>;
  startFleetAlternativeSelection(caseId: string, operatorName: string): Promise<FleetAvailabilityRecord>;
  reportFleetUnavailability(input: {
    bookingId: string;
    reason: FleetUnavailableReason;
    internalNotes: string;
    reportedBy: string;
  }): Promise<FleetAvailabilityRecord>;
  getAvailableFleetAlternatives(caseId: string, tier: AmbulanceTier): Promise<AmbulanceFleetResource[]>;
  previewFleetAlternativeQuote(input: {
    caseId: string;
    alternativeTier: AmbulanceTier;
    discountPercent?: number;
  }): Promise<{
    lineItems: QuoteLineItem[];
    subtotal: number;
    taxPercent: number;
    taxAmount: number;
    discountPercent: number;
    discountAmount: number;
    total: number;
    needsSupervisorApproval: boolean;
  }>;
  prepareFleetAlternativeOffer(input: {
    caseId: string;
    alternativeTier: AmbulanceTier;
    resourceId: string;
    clinicalSourceName: string;
    clinicalNotes: string;
    discountPercent?: number;
    discountAuthorizedBy?: string;
    preparedBy: string;
  }): Promise<FleetAvailabilityRecord>;
  escalateFleetAvailabilityCase(caseId: string, operatorName: string, notes: string): Promise<FleetAvailabilityRecord>;
  recordFleetAlternativeCall(input: {
    caseId: string;
    outcome: FleetCustomerCallOutcome;
    notes: string;
    staffName: string;
    verifiedWithCustomer?: boolean;
    customerName?: string;
    rejectionReason?: string;
  }): Promise<FleetAvailabilityRecord>;
  markFleetAlternativeReadyForAllocation(caseId: string, operatorName: string): Promise<FleetAvailabilityRecord>;
  markFleetAlternativeCancellationPending(caseId: string, operatorName: string): Promise<FleetAvailabilityRecord>;
  cancelFleetAlternativeCase(caseId: string, operatorName: string): Promise<FleetAvailabilityRecord>;

  // Operations - Ready for quote & Stage transitions (OPS-S14, S16)
  markReadyForQuote(bookingId: string, agentName: string): Promise<CustomerCareBooking>;
  returnToVerification(bookingId: string, reason: string, agentName: string): Promise<CustomerCareBooking>;

  // Operations - Ambulance Allocation & Readiness (OPS-S25, S26, S27, S28)
  getAllocations(): Promise<AmbulanceAllocation[]>;
  getAllocation(bookingId: string): Promise<AmbulanceAllocation | null>;
  getFleetResources(requirements?: { tier?: AmbulanceTier; needsOxygen?: boolean; needsVentilator?: boolean; bookingId?: string }): Promise<AmbulanceFleetResource[]>;
  allocateAmbulance(input: {
    bookingId: string;
    resourceId: string;
    notes?: string;
    operatorName: string;
  }): Promise<{ allocation: AmbulanceAllocation; booking: CustomerCareBooking }>;
  reassignAmbulance(input: {
    bookingId: string;
    newResourceId: string;
    reason: string;
    operatorName: string;
  }): Promise<{ allocation: AmbulanceAllocation; booking: CustomerCareBooking }>;
  getOperationalReadiness(bookingId: string): Promise<OperationalReadinessCheck>;

  // Operations - Care Coordination (Home Service & Rehabilitation) (OPS-S31 - S40)
  getCareRequests(): Promise<CustomerCareBooking[]>;
  getProviderDirectory(filters?: { type?: ProviderCategory | 'ALL'; city?: string; search?: string }): Promise<ProviderDirectoryItem[]>;
  recordCareProviderReplacementDecision(input: {
    bookingId: string;
    providerId: string;
    customerName: string;
    notes: string;
    accepted: boolean;
    operatorName: string;
  }): Promise<CustomerCareBooking>;
  offerCareToProvider(input: {
    bookingId: string;
    providerId: string;
    operatorName: string;
    proposedSlot?: string;
  }): Promise<ProviderOffer>;
  getProviderOffers(bookingId?: string): Promise<ProviderOffer[]>;

  // Operations - Unified Exceptions (OPS-S41)
  getUnifiedExceptions(): Promise<UnifiedException[]>;
  resolveException(input: {
    exceptionId: string;
    resolutionNotes: string;
    operatorName: string;
    /** Customer cancellation only: cancel the booking (default) or keep it because the customer changed their mind. */
    outcome?: 'CANCEL_BOOKING' | 'KEEP_BOOKING';
  }): Promise<UnifiedException>;

  // Operations - Telephone Intake & Drafts (OPS-S12, S13)
  createTelephoneIntake(payload: TelephoneIntakePayload, operatorName: string): Promise<CustomerCareBooking>;
  getDrafts(): Promise<DraftBooking[]>;
  convertDraftToBooking(draftId: string, operatorName: string): Promise<CustomerCareBooking>;
}

// Repository: working copy in memory, persisted through the API
// ---------------------------------------------------------------------------
// Storage: everything is read from and written to the API (no sample data).
//   bookings        -> /api/v1/bookings (shared booking bus) + Ops-only fields as BOOKING_OPS records
//   calls, quotes, allocations, offers, exceptions, fleet cases, timeline, drafts
//                   -> /api/v1/ops/records (af_ops_records)
//   fleet, providers, rate card, profile, notifications -> opsServer.ts
// An empty database shows empty lists and zero counts.
// ---------------------------------------------------------------------------

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const dataOf = <T,>(kind: OpsKind): T[] => opsRecords<T>(kind).map((r) => clone(r.data));
const groupByBooking = <T extends { bookingId: string }>(items: T[]): Record<string, T[]> => {
  const out: Record<string, T[]> = {};
  for (const item of items) (out[item.bookingId] ??= []).push(item);
  return out;
};
const stamp = (x: object) => { const r = x as { timestamp?: string; startedAt?: string; createdAt?: string }; return r.timestamp ?? r.startedAt ?? r.createdAt ?? ''; };
const byNewest = (a: object, b: object) => stamp(b).localeCompare(stamp(a));

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  return parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase() : parts[0].slice(0, 2).toUpperCase();
};

const emptyWorkSummary = () => ({
  callsMade: 0, bookingsVerified: 0, quotesSent: 0, quotesAccepted: 0, chatsHandled: 0, averageFirstCallMinutes: 0,
});

/** The signed-in staff member as the server knows them; work figures are filled in from real records. */
function loadStoredProfile(): StaffProfile {
  const me = apiMe();
  const role = (me?.role === 'SUPERVISOR' || me?.role === 'OPERATOR' || me?.role === 'ADMIN' ? me.role : 'OPERATOR') as StaffProfile['role'];
  return {
    id: me?.id ?? '',
    employeeId: me?.subjectId ?? '',
    name: me?.name ?? '',
    email: me?.email ?? '',
    phone: me?.phone ?? '',
    role,
    avatarInitials: initialsOf(me?.name ?? ''),
    status: me?.preferences?.presence ?? 'ONLINE',
    shiftToday: '',
    preferredLanguage: '',
    joinedDate: '',
    settings: { soundNotifications: true, language: 'English', darkTheme: false },
    workSummary: { today: emptyWorkSummary(), thisWeek: emptyWorkSummary() },
    recentActivity: [],
  };
}

function loadStoredQuotes(): Quote[] {
  return dataOf<Quote>('QUOTE');
}
function saveStoredQuotes(quotes: Quote[]) {
  saveOpsRecords('QUOTE', quotes.map((q) => ({ id: q.id, bookingId: q.bookingId, data: q })));
}

/** Server bookings, with the Ops-only fields Operations saved on them. */
function loadStoredBookings(): CustomerCareBooking[] {
  const extras = new Map(opsRecords<CustomerCareBooking>('BOOKING_OPS').map((r) => [r.id, r.data]));
  return readBus().map((af) => {
    const extra = extras.get(af.id);
    const fresh = afToOpsBooking(af);
    return extra ? healOpsBooking(clone(extra), fresh) : fresh;
  });
}
/** Only bookings Operations has worked on: one that still equals the server's copy has nothing to store. */
function saveStoredBookings(bookings: CustomerCareBooking[]) {
  const stored = new Set(opsRecords('BOOKING_OPS').map((r) => r.id));
  const worked = bookings.filter((b) => {
    const af = busBooking(b.id);
    return af && (stored.has(b.id) || JSON.stringify(b) !== JSON.stringify(afToOpsBooking(af)));
  });
  saveOpsRecords('BOOKING_OPS', worked.map((b) => ({ id: b.id, bookingId: b.id, data: b })));
}

function loadStoredCalls(): Record<string, CallLog[]> {
  return groupByBooking(dataOf<CallLog>('CALL_LOG').sort(byNewest));
}
function saveStoredCalls(calls: Record<string, CallLog[]>) {
  saveOpsRecords('CALL_LOG', Object.values(calls).flat().map((c) => ({ id: c.id, bookingId: c.bookingId, data: c })));
}

function loadStoredTimeline(): Record<string, LifecycleEvent[]> {
  return groupByBooking(dataOf<LifecycleEvent>('TIMELINE_EVENT').sort(byNewest));
}
function saveStoredTimeline(timeline: Record<string, LifecycleEvent[]>) {
  saveOpsRecords('TIMELINE_EVENT', Object.values(timeline).flat().map((e) => ({ id: e.id, bookingId: e.bookingId, data: e })));
}

function loadStoredNotifications(): CustomerCareNotification[] {
  return apiNotifications();
}

function loadStoredAllocations(): Record<string, AmbulanceAllocation> {
  const out: Record<string, AmbulanceAllocation> = {};
  for (const a of dataOf<AmbulanceAllocation>('ALLOCATION')) out[a.bookingId] = a;
  return out;
}
function saveStoredAllocations(allocs: Record<string, AmbulanceAllocation>) {
  saveOpsRecords('ALLOCATION', Object.values(allocs).map((a) => ({ id: a.bookingId, bookingId: a.bookingId, data: a })));
}

/** Vehicles come from the database; their status follows the drivers and live bookings. */
function loadStoredFleet(): AmbulanceFleetResource[] {
  return apiFleet();
}

/** Fleet status is worked out from the drivers and bookings on the server, so nothing is saved here. */
function saveStoredFleet(_fleet: AmbulanceFleetResource[]) {
  // kept in memory until the next refresh from the server
}

function loadStoredOffers(): ProviderOffer[] {
  return dataOf<ProviderOffer>('PROVIDER_OFFER');
}
function saveStoredOffers(offers: ProviderOffer[]) {
  saveOpsRecords('PROVIDER_OFFER', offers.map((o) => ({ id: o.id, bookingId: o.bookingId, data: o })));
}

function loadStoredExceptions(): UnifiedException[] {
  return dataOf<UnifiedException>('EXCEPTION').sort(byNewest);
}
function saveStoredExceptions(exceptions: UnifiedException[]) {
  saveOpsRecords('EXCEPTION', exceptions.map((e) => ({ id: e.id, bookingId: e.bookingId, data: e })));
}

function loadStoredDrafts(): DraftBooking[] {
  return dataOf<DraftBooking>('DRAFT');
}
function loadStoredFleetAvailabilityCases(): FleetAvailabilityCase[] {
  return dataOf<FleetAvailabilityCase>('FLEET_CASE');
}
function saveStoredFleetAvailabilityCases(cases: FleetAvailabilityCase[]) {
  saveOpsRecords('FLEET_CASE', cases.map((c) => ({ id: c.id, bookingId: c.bookingId, data: c })));
}

/** No artificial latency: calls resolve as soon as the data is there. */
const sleep = (_min = 0, _max = 0) => Promise.resolve();

/** Only trips the driver has accepted are on the road; an allocation awaiting the driver is not a trip yet. */
function activeTripBookings() {
  const live = new Set(['DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION']);
  return readBus().filter((af) => af.allocation?.driverId
    && (live.has(af.status) || af.allocation.driverResponse === 'ACCEPTED')
    && af.status !== 'COMPLETED' && af.status !== 'CANCELLED');
}

export class CustomerCareRepository implements CustomerCareApi {
  private bookings: CustomerCareBooking[] = [];
  private callLogs: Record<string, CallLog[]> = {};
  private timeline: Record<string, LifecycleEvent[]> = {};
  private notifications: CustomerCareNotification[] = [];
  private profile: StaffProfile = loadStoredProfile();
  private priceConfig: PriceConfig = clone(EMPTY_PRICE_CONFIG);
  private priceConfigured = false;
  private quotes: Quote[] = [];
  private allocations: Record<string, AmbulanceAllocation> = {};
  private fleetResources: AmbulanceFleetResource[] = [];
  private providerOffers: ProviderOffer[] = [];
  private exceptions: UnifiedException[] = [];
  private drafts: DraftBooking[] = [];
  private fleetAvailabilityCases: FleetAvailabilityCase[] = [];
  private hydratedRecords = -1;
  private hydratedServer = -1;

  /**
   * Re-reads the working copy from the server caches when they changed. Called before every
   * read by connectRepositoryToBus. Returns true when the bookings were replaced.
   */
  hydrate(recordsVersion: number, serverVersion: number): boolean {
    let replaced = false;
    if (serverVersion !== this.hydratedServer) {
      this.hydratedServer = serverVersion;
      this.profile = {
        ...loadStoredProfile(),
        workSummary: this.profile.workSummary,
        recentActivity: this.profile.recentActivity,
      };
      const pricing = apiPricing();
      this.priceConfig = clone(pricing ?? EMPTY_PRICE_CONFIG);
      this.priceConfigured = pricing !== null;
      this.notifications = loadStoredNotifications();
      this.fleetResources = loadStoredFleet();
    }
    if (recordsVersion !== this.hydratedRecords) {
      this.hydratedRecords = recordsVersion;
      this.bookings = loadStoredBookings();
      this.callLogs = loadStoredCalls();
      this.timeline = loadStoredTimeline();
      this.quotes = loadStoredQuotes();
      this.allocations = loadStoredAllocations();
      this.providerOffers = loadStoredOffers();
      this.exceptions = loadStoredExceptions();
      this.drafts = loadStoredDrafts();
      this.fleetAvailabilityCases = loadStoredFleetAvailabilityCases();
      replaced = true;
    }
    this.refreshWorkSummary();
    return replaced;
  }

  /** Calls, verifications and quotes by the signed-in user, today and in the last 7 days. */
  private refreshWorkSummary() {
    const me = this.profile.name;
    if (!me) return;
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(dayStart.getTime() - 6 * 86400000);
    const calls = Object.values(this.callLogs).flat().filter((c) => c.agentName === me);
    const events = Object.values(this.timeline).flat().filter((e) => e.actor === me);
    const myQuotes = this.quotes.filter((q) => q.createdBy === me);
    const summary = (from: Date) => {
      const since = (iso?: string) => Boolean(iso) && new Date(iso as string) >= from;
      const callsIn = calls.filter((c) => since(c.startedAt));
      const firstCallMinutes = this.bookings
        .map((b) => {
          const first = (this.callLogs[b.id] ?? []).filter((c) => c.agentName === me)
            .sort((x, y) => x.startedAt.localeCompare(y.startedAt))[0];
          return first && since(first.startedAt) ? (new Date(first.startedAt).getTime() - new Date(b.createdAt).getTime()) / 60000 : null;
        })
        .filter((m): m is number => m !== null && m >= 0);
      return {
        callsMade: callsIn.length,
        bookingsVerified: events.filter((e) => since(e.timestamp) && /verif/i.test(e.stage)).length,
        quotesSent: myQuotes.filter((q) => since(q.sentAt)).length,
        quotesAccepted: myQuotes.filter((q) => q.status === 'ACCEPTED' && since(q.decisionAt)).length,
        chatsHandled: 0,
        averageFirstCallMinutes: firstCallMinutes.length
          ? Math.round((firstCallMinutes.reduce((a, b) => a + b, 0) / firstCallMinutes.length) * 10) / 10
          : 0,
      };
    };
    this.profile.workSummary = { today: summary(dayStart), thisWeek: summary(weekStart) };
    this.profile.recentActivity = events
      .sort(byNewest)
      .slice(0, 8)
      .map((e) => ({
        id: e.id,
        action: e.stage,
        time: e.timestamp,
        bookingId: e.bookingId,
        bookingReference: this.bookings.find((b) => b.id === e.bookingId)?.reference,
      }));
  }

  /** True once an admin or supervisor has saved the ambulance rate card. */
  isPricingConfigured(): boolean {
    return this.priceConfigured;
  }

  private maybeFail() {
    // Errors now come from the API itself.
  }

  async getMyProfile(): Promise<StaffProfile> {
    await sleep(150, 350);
    this.maybeFail();
    return JSON.parse(JSON.stringify(this.profile));
  }

  // -------------------------------------------------------------
  // DASHBOARD METRICS (Single-owner Customer Care workflow)
  // -------------------------------------------------------------
  async getDashboard(): Promise<CustomerCareDashboardMetrics> {
    await sleep(250, 450);
    this.maybeFail();

    const activeList = this.bookings.filter((b) => b.status !== 'CANCELLED' && b.status !== 'COMPLETED');

    const waitingForFirstCall = activeList.filter(
      (b) => b.status === 'CUSTOMER_CARE_CONTACT_PENDING' || b.status === 'NEW'
    ).length;

    const verificationPending = activeList.filter(
      (b) => b.status === 'VERIFICATION_PENDING' || b.status === 'CUSTOMER_CARE_CONTACTED'
    ).length;

    const quotesToPrepareOrSend = activeList.filter(
      (b) => b.status === 'READY_FOR_QUOTE' || b.status === 'VERIFIED' || b.status === 'QUOTE_DRAFT'
    ).length;

    const waitingForCustomerReply = activeList.filter((b) => b.status === 'QUOTE_SENT').length;

    const urgentCases = activeList.filter((b) => b.flags.isUrgent || b.priority === 'CRITICAL').length;

    // Requests received today, in two-hour buckets (local time).
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const isToday = (iso?: string) => Boolean(iso) && new Date(iso as string) >= dayStart;
    const buckets = Array.from({ length: 12 }, (_, i) => ({ hour: `${String(i * 2).padStart(2, '0')}:00`, count: 0 }));
    this.bookings.filter((b) => isToday(b.createdAt)).forEach((b) => {
      buckets[Math.floor(new Date(b.createdAt).getHours() / 2)].count += 1;
    });
    const hourly = buckets;

    const readyForQuote = activeList.filter(
      (b) => b.status === 'READY_FOR_QUOTE' || b.status === 'VERIFIED'
    ).length;

    const ambulanceAllocation = activeList.filter(
      (b) =>
        b.status === 'CUSTOMER_ACCEPTED' ||
        b.status === 'ALLOCATION_PENDING' ||
        (b.status === 'READY_FOR_QUOTE' && !b.allocation)
    ).length;

    const careRequests = activeList.filter(
      (b) =>
        b.serviceType === 'HOME_SERVICE' ||
        b.serviceType === 'REHABILITATION' ||
        b.careRequest != null ||
        b.status.startsWith('CARE_')
    ).length;

    const openExceptions = this.exceptions.filter((e) => e.status !== 'RESOLVED').length;
    const activeDrafts = this.drafts.length;
    const firstCallMinutes = this.bookings
      .filter((b) => isToday(b.createdAt))
      .map((b) => {
        const first = [...(this.callLogs[b.id] ?? [])].sort((x, y) => x.startedAt.localeCompare(y.startedAt))[0];
        return first ? (new Date(first.startedAt).getTime() - new Date(b.createdAt).getTime()) / 60000 : null;
      })
      .filter((m): m is number => m !== null && m >= 0);

    return {
      newRequestsCount: activeList.filter((b) => b.status === 'NEW').length,
      waitingForFirstCallCount: waitingForFirstCall,
      verificationPendingCount: verificationPending,
      quotesToPrepareOrSendCount: quotesToPrepareOrSend,
      waitingForCustomerReplyCount: waitingForCustomerReply,
      quotesSentTodayCount: this.quotes.filter((q) => isToday(q.sentAt)).length,
      acceptedTodayCount: this.quotes.filter((q) => q.status === 'ACCEPTED' && isToday(q.decisionAt)).length,
      activeTripsCount: activeTripBookings().length,
      urgentCasesCount: urgentCases,
      averageFirstCallMinutes: firstCallMinutes.length
        ? Math.round((firstCallMinutes.reduce((a, b) => a + b, 0) / firstCallMinutes.length) * 10) / 10
        : 0,
      hourlyRequests: hourly,
      readyForQuoteCount: readyForQuote,
      ambulanceAllocationCount: ambulanceAllocation,
      careRequestsCount: careRequests,
      openExceptionsCount: openExceptions,
      activeDraftsCount: activeDrafts,
    };
  }

  async getBookings(filters: BookingFilters = {}): Promise<{ bookings: CustomerCareBooking[]; total: number }> {
    await sleep(200, 450);
    this.maybeFail();

    let list = [...this.bookings];

    if (filters.status && filters.status !== 'ALL') {
      // Waiting for the first call covers new requests too, as on the dashboard tile.
      const wanted = filters.status === 'CUSTOMER_CARE_CONTACT_PENDING' ? ['NEW', filters.status] : [filters.status];
      list = list.filter((b) => wanted.includes(b.status));
    }

    if (filters.priority && filters.priority !== 'ALL') {
      list = list.filter((b) => b.priority === filters.priority);
    }

    if (filters.intakeSource && filters.intakeSource !== 'ALL') {
      list = list.filter((b) => b.intakeSource === filters.intakeSource);
    }

    if (typeof filters.isImmediate === 'boolean') {
      list = list.filter((b) => b.timing.isImmediate === filters.isImmediate);
    }

    if (filters.flagIcu) list = list.filter((b) => b.flags.icuRequired);
    if (filters.flagVentilator) list = list.filter((b) => b.flags.ventilatorRequired);
    if (filters.flagOxygen) list = list.filter((b) => b.flags.oxygenRequired);
    if (filters.flagPediatric) list = list.filter((b) => b.flags.isPediatric);

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (b) =>
          b.reference.toLowerCase().includes(q) ||
          b.patient.name.toLowerCase().includes(q) ||
          b.caller.name.toLowerCase().includes(q) ||
          b.caller.phone.toLowerCase().includes(q) ||
          b.route.pickupAddress.toLowerCase().includes(q) ||
          b.route.destinationHospital.toLowerCase().includes(q) ||
          b.route.pickupCity.toLowerCase().includes(q)
      );
    }

    // Sort: priority first, then waiting time
    list.sort((a, b) => {
      const pOrder: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      const diff = (pOrder[a.priority] ?? 4) - (pOrder[b.priority] ?? 4);
      if (diff !== 0) return diff;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    return {
      bookings: JSON.parse(JSON.stringify(list)),
      total: list.length,
    };
  }

  async refreshRoute(bookingId: string): Promise<CustomerCareBooking> {
    await refreshBusRoute(bookingId);
    return this.getBookingDetails(bookingId);
  }

  async getBookingDetails(bookingId: string): Promise<CustomerCareBooking> {
    await sleep(150, 350);
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error(`NOT_FOUND: Booking with ID ${bookingId} does not exist`);

    return JSON.parse(JSON.stringify(booking));
  }

  async updateBookingStatus(
    bookingId: string,
    status: Exclude<BookingStatus, 'VERIFIED'>,
    agentName: string
  ): Promise<CustomerCareBooking> {
    await sleep(200, 400);
    this.maybeFail();

    const booking = this.bookings.find((item) => item.id === bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');
    if (booking.status === status) return JSON.parse(JSON.stringify(booking));

    const previousStatus = booking.status;
    booking.status = status;
    booking.updatedAt = new Date().toISOString();
    saveStoredBookings(this.bookings);

    this.addTimelineEvent(bookingId, {
      stage: 'Booking Status Updated',
      actor: agentName,
      actorRole: 'Operations',
      description: `Status changed from ${previousStatus.replace(/_/g, ' ')} to ${status.replace(/_/g, ' ')}.`,
      metadata: { previousStatus, status },
    });

    return JSON.parse(JSON.stringify(booking));
  }

  async getCallLogs(bookingId: string): Promise<CallLog[]> {
    return clone(this.callLogs[bookingId] || []);
  }

  async saveCallLog(input: {
    bookingId: string;
    agentId: string;
    agentName: string;
    durationSeconds: number;
    outcome: CallOutcome;
    notes: string;
  }): Promise<CallLog> {
    await sleep(200, 450);
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    const newLog: CallLog = {
      id: `call-${Date.now()}`,
      bookingId: input.bookingId,
      agentId: input.agentId,
      agentName: input.agentName,
      startedAt: new Date(Date.now() - input.durationSeconds * 1000).toISOString(),
      durationSeconds: input.durationSeconds,
      outcome: input.outcome,
      notes: input.notes,
      createdAt: new Date().toISOString(),
    };

    if (!this.callLogs[input.bookingId]) {
      this.callLogs[input.bookingId] = [];
    }
    this.callLogs[input.bookingId].unshift(newLog);

    booking.callAttemptsCount += 1;
    booking.lastCallAt = newLog.createdAt;
    booking.lastCallOutcome = input.outcome;

    if (input.outcome === 'REACHED') {
      if (booking.status === 'NEW' || booking.status === 'CUSTOMER_CARE_CONTACT_PENDING') {
        booking.status = 'CUSTOMER_CARE_CONTACTED';
      }
    } else if (input.outcome === 'CUSTOMER_WANTS_TO_CANCEL') {
      booking.status = 'CANCELLED';
    } else if (input.outcome === 'ESCALATION_NEEDED') {
      booking.status = 'ESCALATED';
      booking.flags.isUrgent = true;
      booking.priority = 'CRITICAL';
    }

    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);
    saveStoredCalls(this.callLogs);

    this.addTimelineEvent(input.bookingId, {
      stage: 'Call Logged',
      actor: input.agentName,
      actorRole: 'Customer Care Specialist',
      description: `Call outcome: [${input.outcome.replace(/_/g, ' ')}] duration ${Math.floor(input.durationSeconds / 60)}m ${input.durationSeconds % 60}s. ${input.notes ? `Notes: "${input.notes}"` : ''}`,
    });

    return JSON.parse(JSON.stringify(newLog));
  }

  async verifyBooking(input: {
    bookingId: string;
    agentId: string;
    agentName: string;
    checklist: VerificationChecklist;
  }): Promise<CustomerCareBooking> {
    await sleep(250, 500);
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    // After verification succeeds, booking becomes "READY_FOR_QUOTE"
    booking.status = 'READY_FOR_QUOTE';
    booking.verification = {
      ...input.checklist,
      verifiedAt: new Date().toISOString(),
      verifiedBy: input.agentName,
    };
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);

    this.addTimelineEvent(input.bookingId, {
      stage: 'Verification Complete',
      actor: input.agentName,
      actorRole: 'Customer Care Specialist',
      description: 'All mandatory medical and route safety checks verified. Booking marked ready for quotation.',
    });

    return JSON.parse(JSON.stringify(booking));
  }

  // -------------------------------------------------------------
  // PRICING & QUOTATION MANAGEMENT (Merge Team Lead into Customer Care)
  // -------------------------------------------------------------
  async getPriceConfig(): Promise<PriceConfig> {
    await sleep(100, 250);
    return JSON.parse(JSON.stringify(this.priceConfig));
  }

  async calculateQuote(input: {
    ambulanceType: AmbulanceTier;
    distanceKm: number;
    oxygenRequired?: boolean;
    ventilatorRequired?: boolean;
    cardiacMonitorRequired?: boolean;
    doctorRequired?: boolean;
    paramedicRequired?: boolean;
    waitingHours?: number;
    isNightTime?: boolean;
    discountPercent?: number;
    discountReason?: string;
  }) {
    await sleep(150, 300);
    this.maybeFail();

    const config = this.priceConfig;
    const baseRate = config.baseRates[input.ambulanceType] ?? 0;
    const lineItems: QuoteLineItem[] = [];

    lineItems.push({
      id: `li-base-${Date.now()}`,
      label: `Base Fare – ${input.ambulanceType} Ambulance`,
      category: 'BASE_FARE',
      amount: baseRate,
      details: `Includes vehicle mobilization & first ${config.baseKmIncluded} km`,
    });

    const extraKm = Math.max(0, input.distanceKm - config.baseKmIncluded);
    if (extraKm > 0) {
      const distAmt = Math.round(extraKm * config.perKmRate);
      lineItems.push({
        id: `li-dist-${Date.now()}`,
        label: `Distance (${extraKm.toFixed(1)} km × ₹${config.perKmRate}/km)`,
        category: 'DISTANCE',
        amount: distAmt,
        details: 'Estimated – confirm on route',
        editable: true,
      });
    }

    if (input.oxygenRequired) {
      lineItems.push({
        id: `li-oxy-${Date.now()}`,
        label: 'Continuous Oxygen Cylinder & Delivery',
        category: 'EQUIPMENT',
        amount: config.equipmentRates.oxygen,
        details: 'Medical oxygen therapy',
      });
    }

    if (input.ventilatorRequired) {
      lineItems.push({
        id: `li-vent-${Date.now()}`,
        label: 'Transport Mechanical Ventilator',
        category: 'EQUIPMENT',
        amount: config.equipmentRates.ventilator,
        details: 'Invasive/NIV transport ventilator',
      });
    }

    if (input.cardiacMonitorRequired) {
      lineItems.push({
        id: `li-card-${Date.now()}`,
        label: 'Multipara Cardiac Monitor & Defibrillator',
        category: 'EQUIPMENT',
        amount: config.equipmentRates.cardiacMonitor,
        details: 'Continuous ECG, SpO2 & NIBP telemetry',
      });
    }

    if (input.doctorRequired) {
      lineItems.push({
        id: `li-doc-${Date.now()}`,
        label: 'Accompanying Emergency Physician / Doctor',
        category: 'STAFF',
        amount: config.staffRates.doctor,
        details: 'MBBS/MD emergency doctor on board',
      });
    }

    if (input.paramedicRequired) {
      lineItems.push({
        id: `li-param-${Date.now()}`,
        label: 'Trained Critical Care Paramedic',
        category: 'STAFF',
        amount: config.staffRates.paramedic,
        details: 'ACLS/BLS certified paramedic crew',
      });
    }

    if (input.waitingHours && input.waitingHours > 0) {
      const waitAmt = Math.round(input.waitingHours * config.waitingHourlyRate);
      lineItems.push({
        id: `li-wait-${Date.now()}`,
        label: `Waiting Time (${input.waitingHours}h × ₹${config.waitingHourlyRate}/h)`,
        category: 'WAITING',
        amount: waitAmt,
        details: 'On-site patient stabilization waiting',
      });
    }

    if (input.isNightTime) {
      const nightAmt = Math.round((baseRate * config.nightSurchargePercent) / 100);
      lineItems.push({
        id: `li-night-${Date.now()}`,
        label: `Night Surcharge (${config.nightSurchargePercent}%)`,
        category: 'SURCHARGE',
        amount: nightAmt,
        details: 'Night shift priority response (10 PM – 6 AM)',
      });
    }

    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);

    const discountPct = input.discountPercent || 0;
    const discountAmt = Math.round((subtotal * discountPct) / 100);
    if (discountAmt > 0) {
      lineItems.push({
        id: `li-disc-${Date.now()}`,
        label: `Discount (${discountPct}% – ${input.discountReason || 'Authorized concession'})`,
        category: 'DISCOUNT',
        amount: -discountAmt,
        details: input.discountReason,
      });
    }

    const taxableAmount = Math.max(0, subtotal - discountAmt);
    const taxAmt = Math.round((taxableAmount * config.taxPercent) / 100);
    lineItems.push({
      id: `li-tax-${Date.now()}`,
      label: `Goods & Services Tax (GST ${config.taxPercent}%)`,
      category: 'TAX',
      amount: taxAmt,
      details: 'Healthcare ambulance transport concession',
    });

    const total = taxableAmount + taxAmt;
    const needsSupervisorApproval = discountPct > config.agentDiscountLimitPercent;

    return {
      lineItems,
      subtotal,
      taxAmount: taxAmt,
      discountAmount: discountAmt,
      total,
      needsSupervisorApproval,
      isOfficialTotal: false,
    };
  }

  async saveQuoteDraft(input: {
    bookingId: string;
    quoteId?: string;
    ambulanceType: AmbulanceTier;
    distanceKm: number;
    lineItems: QuoteLineItem[];
    subtotal: number;
    taxPercent: number;
    taxAmount: number;
    discountPercent: number;
    discountAmount: number;
    discountReason?: string;
    total: number;
    validityHours: number;
    terms: string;
    agentName: string;
  }): Promise<Quote> {
    await sleep(250, 500);
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    const existingQuotes = this.quotes.filter((q) => q.bookingId === input.bookingId);
    let quote: Quote;

    if (input.quoteId) {
      const idx = this.quotes.findIndex((q) => q.id === input.quoteId);
      if (idx !== -1) {
        quote = {
          ...this.quotes[idx],
          ambulanceType: input.ambulanceType,
          distanceKm: input.distanceKm,
          lineItems: input.lineItems,
          subtotal: input.subtotal,
          taxPercent: input.taxPercent,
          taxAmount: input.taxAmount,
          discountPercent: input.discountPercent,
          discountAmount: input.discountAmount,
          discountReason: input.discountReason,
          needsSupervisorApproval: input.discountPercent > this.priceConfig.agentDiscountLimitPercent,
          total: input.total,
          validityHours: input.validityHours,
          terms: input.terms,
          isOfficialTotal: false,
          status: 'DRAFT',
        };
        this.quotes[idx] = quote;
      } else {
        throw new Error('NOT_FOUND: Quote ID not found');
      }
    } else {
      const nextVer = existingQuotes.length + 1;
      quote = {
        id: `q-${booking.id}-${nextVer}-${Date.now().toString(36)}`,
        bookingId: booking.id,
        bookingReference: booking.reference,
        version: nextVer,
        status: 'DRAFT',
        ambulanceType: input.ambulanceType,
        distanceKm: input.distanceKm,
        lineItems: input.lineItems,
        subtotal: input.subtotal,
        taxPercent: input.taxPercent,
        taxAmount: input.taxAmount,
        discountPercent: input.discountPercent,
        discountAmount: input.discountAmount,
        discountReason: input.discountReason,
        needsSupervisorApproval: input.discountPercent > this.priceConfig.agentDiscountLimitPercent,
        total: input.total,
        currency: 'INR',
        validityHours: input.validityHours,
        terms: input.terms,
        createdBy: input.agentName,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + input.validityHours * 3600 * 1000).toISOString(),
        isOfficialTotal: false,
      };
      this.quotes.push(quote);
    }

    booking.status = 'QUOTE_DRAFT';
    booking.quoteSummary = {
      activeQuoteId: quote.id,
      version: quote.version,
      status: 'DRAFT',
      total: quote.total,
    };
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);
    saveStoredQuotes(this.quotes);

    this.addTimelineEvent(booking.id, {
      stage: 'Quote Draft Saved',
      actor: input.agentName,
      actorRole: 'Customer Care Specialist',
      description: `Quotation v${quote.version} draft saved for ₹${quote.total.toLocaleString('en-IN')}.`,
    });

    return JSON.parse(JSON.stringify(quote));
  }

  async sendQuote(input: {
    quoteId: string;
    channel: QuoteChannel;
    idempotencyKey: string;
    agentName: string;
  }): Promise<Quote> {
    await sleep(350, 650);
    this.maybeFail();

    const quote = this.quotes.find((q) => q.id === input.quoteId);
    if (!quote) throw new Error('NOT_FOUND: Quote not found');

    // Idempotency check: if already sent with status SENT, return directly without duplicating
    if (quote.status === 'SENT' && quote.sentAt) {
      return JSON.parse(JSON.stringify(quote));
    }

    const booking = this.bookings.find((b) => b.id === quote.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    const now = new Date();
    quote.status = 'SENT';
    quote.sentAt = now.toISOString();
    quote.sentChannel = input.channel;
    quote.expiresAt = new Date(now.getTime() + quote.validityHours * 3600 * 1000).toISOString();
    quote.isOfficialTotal = true;

    booking.status = 'QUOTE_SENT';
    booking.quoteSummary = {
      activeQuoteId: quote.id,
      version: quote.version,
      status: 'DRAFT',
      total: quote.total,
      sentAt: quote.sentAt,
      expiresAt: quote.expiresAt,
    };
    booking.updatedAt = now.toISOString();

    // Mark prior draft/sent quotes as superseded
    this.quotes.forEach((q) => {
      if (q.bookingId === quote.bookingId && q.id !== quote.id && (q.status === 'DRAFT' || q.status === 'SENT')) {
        q.status = 'SUPERSEDED';
      }
    });

    saveStoredBookings(this.bookings);
    saveStoredQuotes(this.quotes);

    const maskedPhone = booking.caller.phone.replace(/(\+\d{2}\s\d{2})\d{4}(\d{4})/, '$1••••$2');
    this.addTimelineEvent(booking.id, {
      stage: 'Quote Sent',
      actor: input.agentName,
      actorRole: 'Customer Care Specialist',
      description: `Quotation v${quote.version} (Official total ₹${quote.total.toLocaleString('en-IN')}) sent to ${booking.caller.name} via ${input.channel} (${maskedPhone}). Expires in ${quote.validityHours}h.`,
    });


    return JSON.parse(JSON.stringify(quote));
  }

  async reviseQuote(quoteId: string, reason: string, agentName: string): Promise<Quote> {
    await sleep(250, 500);
    this.maybeFail();

    const oldQuote = this.quotes.find((q) => q.id === quoteId);
    if (!oldQuote) throw new Error('NOT_FOUND: Quote not found');

    const booking = this.bookings.find((b) => b.id === oldQuote.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    oldQuote.status = 'SUPERSEDED';

    const newVersion = oldQuote.version + 1;
    const newQuote: Quote = {
      ...JSON.parse(JSON.stringify(oldQuote)),
      id: `q-${booking.id}-${newVersion}-${Date.now().toString(36)}`,
      version: newVersion,
      status: 'DRAFT',
      createdBy: agentName,
      createdAt: new Date().toISOString(),
      sentAt: undefined,
      sentChannel: undefined,
      decision: undefined,
      decisionAt: undefined,
      customerQuestionNote: undefined,
      changesFromPreviousVersion: reason || 'Customer requested revision of line items or schedule',
      isOfficialTotal: false,
    };

    this.quotes.push(newQuote);

    booking.status = 'QUOTE_DRAFT';
    booking.quoteSummary = {
      activeQuoteId: newQuote.id,
      version: newQuote.version,
      status: 'DRAFT',
      total: newQuote.total,
    };
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);
    saveStoredQuotes(this.quotes);

    this.addTimelineEvent(booking.id, {
      stage: 'Quote Revised',
      actor: agentName,
      actorRole: 'Customer Care Specialist',
      description: `Created revision v${newVersion} from v${oldQuote.version}. Reason: "${reason}". v${oldQuote.version} marked Superseded.`,
    });

    return JSON.parse(JSON.stringify(newQuote));
  }

  /** The customer answers on the server: copy accept / reject onto the matching local quote version. */
  private applyServerQuoteDecision(bookingId: string) {
    const sq = busBooking(bookingId)?.quote;
    if (!sq) return;
    const local = this.quotes.find((q) => q.bookingId === bookingId && sameQuote(q, sq));
    if (!local) return;
    if (sq.decision === 'ACCEPTED' || sq.decision === 'REJECTED') {
      local.status = sq.decision;
      local.decision = sq.decision;
      local.decisionAt = sq.decisionAt;
      local.rejectionReason = sq.rejectionReason;
    } else if (sq.status === 'EXPIRED' && local.status === 'SENT') {
      local.status = 'EXPIRED';
    }
  }

  private quoteFromServer(bookingId: string): Quote | null {
    const af = busBooking(bookingId);
    const q = af?.quote;
    if (!af || !q) return null;
    const lineItems: QuoteLineItem[] = [];
    const add = (category: QuoteLineItem['category'], label: string, amount?: number) => {
      if (amount) lineItems.push({ id: `${q.id}-${category}`, label, category, amount });
    };
    add('BASE_FARE', `Base fare (${q.tier})`, q.baseFare);
    add('DISTANCE', `Distance (${q.distanceKm ?? 0} km)`, q.distanceFare);
    add('EQUIPMENT', 'Equipment and staff', q.equipmentFare);
    add('TAX', `GST (${q.taxPercent}%)`, q.taxAmount);
    const status: Quote['status'] = q.decision === 'ACCEPTED' ? 'ACCEPTED' : q.decision === 'REJECTED' ? 'REJECTED'
      : q.status === 'DRAFT' ? 'DRAFT' : q.status === 'EXPIRED' ? 'EXPIRED' : q.status === 'SUPERSEDED' ? 'SUPERSEDED' : 'SENT';
    return {
      id: q.id,
      bookingId,
      bookingReference: af.reference,
      version: q.version,
      status,
      ambulanceType: q.tier as AmbulanceTier,
      distanceKm: q.distanceKm ?? 0,
      lineItems,
      subtotal: q.subtotal,
      taxPercent: q.taxPercent,
      taxAmount: q.taxAmount,
      discountPercent: 0,
      discountAmount: 0,
      needsSupervisorApproval: false,
      total: q.total,
      currency: 'INR',
      validityHours: 0,
      terms: '',
      createdBy: '',
      createdAt: q.sentAt ?? af.createdAt,
      sentAt: q.sentAt,
      expiresAt: q.validUntil,
      decision: q.decision,
      decisionAt: q.decisionAt,
      rejectionReason: q.rejectionReason,
      isOfficialTotal: true,
    };
  }

  async getQuotes(bookingId: string): Promise<Quote[]> {
    await sleep(100, 250);
    this.applyServerQuoteDecision(bookingId);
    let list = this.quotes.filter((q) => q.bookingId === bookingId);
    if (list.length === 0) {
      // A quote that exists only on the server booking (for example sent before this dashboard
      // recorded quote versions): show it with its real amounts.
      const fromServer = this.quoteFromServer(bookingId);
      if (fromServer) {
        this.quotes.push(fromServer);
        saveStoredQuotes(this.quotes);
        list = [fromServer];
      }
    }
    list.sort((a, b) => b.version - a.version);
    return JSON.parse(JSON.stringify(list));
  }

  async getQuoteDetails(quoteId: string): Promise<Quote> {
    await sleep(100, 250);
    let q = this.quotes.find((x) => x.id === quoteId);
    if (!q) {
      // Check if quoteId maps to a booking ID or reference
      const candidateBooking = this.bookings.find(
        (b) => b.id === quoteId || b.quoteSummary?.activeQuoteId === quoteId || quoteId.includes(b.id) || quoteId.includes(b.reference)
      );
      if (candidateBooking) {
        const quotes = await this.getQuotes(candidateBooking.id);
        if (quotes.length > 0) {
          return quotes[0];
        }
      }
      throw new Error(`NOT_FOUND: Quote ${quoteId} does not exist`);
    }
    return JSON.parse(JSON.stringify(q));
  }

  async sendQuoteReminder(quoteId: string, agentName: string): Promise<Quote> {
    await sleep(200, 400);
    this.maybeFail();

    const quote = this.quotes.find((q) => q.id === quoteId);
    if (!quote) throw new Error('NOT_FOUND: Quote not found');

    const booking = this.bookings.find((b) => b.id === quote.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    if (quote.status !== 'SENT') throw new Error('Only a quote that is waiting for the customer can be reminded.');

    // The server notifies the customer in the Customer app.
    await updateBusBookingNow(booking.id, () => {}, { type: 'QUOTE_REMINDER', actorRole: 'OPERATOR', note: `Reminder for quote v${quote.version}` });

    this.addTimelineEvent(booking.id, {
      stage: 'Quote Reminder Sent',
      actor: agentName,
      actorRole: 'Customer Care Specialist',
      description: `Reminder for quotation v${quote.version} sent to the Customer app.`,
    });

    return JSON.parse(JSON.stringify(quote));
  }

  async approveQuoteDiscount(quoteId: string, supervisorName: string): Promise<Quote> {
    await sleep(200, 400);
    this.maybeFail();

    const quote = this.quotes.find((q) => q.id === quoteId);
    if (!quote) throw new Error('NOT_FOUND: Quote not found');

    quote.needsSupervisorApproval = false;
    quote.supervisorApprovedBy = supervisorName;
    quote.supervisorApprovedAt = new Date().toISOString();

    saveStoredQuotes(this.quotes);

    this.addTimelineEvent(quote.bookingId, {
      stage: 'Discount Approved',
      actor: supervisorName,
      actorRole: 'Supervisor',
      description: `Supervisor approved discount of ${quote.discountPercent}% (₹${quote.discountAmount.toLocaleString('en-IN')}) for reason: "${quote.discountReason}".`,
    });

    return JSON.parse(JSON.stringify(quote));
  }

  // Helper for dashboard: quotes expiring soon (< 3h)
  async getExpiringQuotes(): Promise<{ quote: Quote; booking: CustomerCareBooking; hoursLeft: number }[]> {
    const sentQuotes = this.quotes.filter((q) => q.status === 'SENT' && q.expiresAt);
    const result: { quote: Quote; booking: CustomerCareBooking; hoursLeft: number }[] = [];

    const now = Date.now();
    for (const q of sentQuotes) {
      const exp = new Date(q.expiresAt).getTime();
      const diffHrs = (exp - now) / (3600 * 1000);
      if (diffHrs > 0 && diffHrs <= 3) {
        const b = this.bookings.find((item) => item.id === q.bookingId);
        if (b && b.status === 'QUOTE_SENT') {
          result.push({
            quote: q,
            booking: b,
            hoursLeft: Math.round(diffHrs * 10) / 10,
          });
        }
      }
    }

    return result.sort((a, b) => a.hoursLeft - b.hoursLeft);
  }

  // -------------------------------------------------------------
  // TRIPS, NOTIFICATIONS & HISTORY
  // -------------------------------------------------------------
  async getActiveTrips(): Promise<ActiveTrip[]> {
    return activeTripBookings()
      .map((af) => {
        const a = af.allocation!;
        const loc = apiDriverLocation(a.driverId, a.vehicleId);
        const tripLoc = af.trip?.lastLocation;
        const newest = tripLoc?.observedAt && (!loc || tripLoc.observedAt > loc.observedAt) ? { ...tripLoc, observedAt: tripLoc.observedAt } : loc;
        return {
          bookingId: af.id,
          reference: af.reference,
          vehicleNumber: a.vehicleNumber,
          vehicleType: `${a.tier} Ambulance`,
          driverName: a.driverName,
          driverPhone: a.driverPhone ?? '',
          tripStatus: 'DISPATCHED' as const,
          currentLocationName: newest ? `${newest.lat.toFixed(5)}, ${newest.lng.toFixed(5)}` : '',
          etaMinutes: af.trip?.etaMinutes ?? 0,
          lastTelemetryUpdate: newest?.observedAt ?? '',
          speedKmh: (newest && 'speedKmh' in newest ? newest.speedKmh : undefined) ?? undefined,
          oxygenPressurePsi: undefined,
        };
      });
  }

  async getNotifications(): Promise<CustomerCareNotification[]> {
    await sleep(150, 300);
    return [...this.notifications];
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    await markApiNotificationRead(notificationId);
    this.notifications = loadStoredNotifications();
  }


  /** Notes Operations recorded; the server's own events (created, quote, trip, ...) are added by the bus adapter. */
  async getBookingHistory(bookingId: string): Promise<LifecycleEvent[]> {
    return clone(this.timeline[bookingId] ?? []);
  }

  private addTimelineEvent(bookingId: string, event: Omit<LifecycleEvent, 'id' | 'bookingId' | 'timestamp'>) {
    if (!this.timeline[bookingId]) {
      this.timeline[bookingId] = [];
    }

    const fullEvent: LifecycleEvent = {
      id: `ev-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      bookingId,
      timestamp: new Date().toISOString(),
      ...event,
    };

    this.timeline[bookingId].unshift(fullEvent);
    saveStoredTimeline(this.timeline);
  }

  async checkDuplicateBooking(phone: string, pickupAddress: string): Promise<CustomerCareBooking | null> {
    await sleep(100, 250);
    const match = this.bookings.find(
      (b) =>
        b.status !== 'CANCELLED' &&
        b.status !== 'COMPLETED' &&
        b.caller.phone === phone &&
        b.route.pickupAddress.toLowerCase().includes(pickupAddress.toLowerCase().slice(0, 10))
    );
    return match ? JSON.parse(JSON.stringify(match)) : null;
  }

  async createBookingFromChat(data: {
    callerName: string;
    callerPhone: string;
    patientName: string;
    patientAge: number;
    patientGender: 'Male' | 'Female' | 'Other';
    conditionSummary: string;
    pickupAddress: string;
    pickupCity: string;
    destinationHospital: string;
    destinationCity: string;
    isImmediate: boolean;
    oxygenRequired: boolean;
    ventilatorRequired: boolean;
    doctorRequired: boolean;
  }): Promise<CustomerCareBooking> {
    await sleep(350, 600);
    this.maybeFail();

    const intake = intakeToAf({
      ...data,
      relationship: 'Requester',
      serviceType: data.ventilatorRequired ? 'ALS' : 'BLS',
      oxygenRequired: data.oxygenRequired,
    });
    const saved = await createBusBooking(
      { ...intake, intakeSource: 'CHAT', status: 'CUSTOMER_CARE_CONTACT_PENDING' },
      { type: 'CHAT_INTAKE', note: `Created from chat by ${this.profile.name || 'Operations'}` }
    );

    const newBooking: CustomerCareBooking = {
      id: saved.id,
      reference: saved.reference,
      status: 'CUSTOMER_CARE_CONTACT_PENDING',
      priority: data.oxygenRequired || data.ventilatorRequired ? 'HIGH' : 'MEDIUM',
      prioritySource: 'CHAT',
      intakeSource: 'CHAT',
      serviceType: data.ventilatorRequired ? 'ALS' : 'BLS',
      caller: {
        name: data.callerName,
        phone: data.callerPhone,
        relationship: 'Requester',
      },
      patient: {
        name: data.patientName,
        age: data.patientAge,
        gender: data.patientGender,
        conditionSummary: data.conditionSummary,
        consciousState: 'Alert',
        breathingDifficulty: data.oxygenRequired,
        mobilityStatus: 'Stretcher Required',
      },
      route: {
        pickupAddress: data.pickupAddress,
        pickupCity: data.pickupCity,
        destinationHospital: data.destinationHospital,
        destinationCity: data.destinationCity,
        distanceKm: 0,
      },
      timing: {
        isImmediate: data.isImmediate,
        requestedAt: new Date().toISOString(),
      },
      requirements: {
        oxygenRequired: data.oxygenRequired,
        ventilatorRequired: data.ventilatorRequired,
        doctorRequired: data.doctorRequired,
        paramedicRequired: true,
        receivingBedStatus: 'In Process',
        routePriorityClearance: 'Not Required',
      },
      flags: {
        isUrgent: data.oxygenRequired || data.ventilatorRequired,
        icuRequired: data.ventilatorRequired,
        ventilatorRequired: data.ventilatorRequired,
        oxygenRequired: data.oxygenRequired,
        isPediatric: data.patientAge < 16,
      },
      callAttemptsCount: 0,
      verification: {
        patientConditionReviewed: false,
        supportNeedsReviewed: false,
        routeConfirmed: false,
        timingConfirmed: false,
        patientCondition: 'PENDING',
        oxygenTherapy: data.oxygenRequired ? 'PENDING' : 'NOT_APPLICABLE',
        ventilatorReadiness: data.ventilatorRequired ? 'PENDING' : 'NOT_APPLICABLE',
        doctorRequirement: data.doctorRequired ? 'PENDING' : 'NOT_APPLICABLE',
        receivingBedSecured: 'PENDING',
        routePriorityCleared: 'NOT_APPLICABLE',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.bookings.unshift(newBooking);
    saveStoredBookings(this.bookings);

    this.addTimelineEvent(newBooking.id, {
      stage: 'Created from Live Chat',
      actor: this.profile.name || 'Operations',
      actorRole: 'Customer Care Specialist',
      description: `New booking created directly from chat conversation with ${data.callerName}.`,
    });

    return JSON.parse(JSON.stringify(newBooking));
  }

  async escalateBooking(bookingId: string, reason: string, severity: string, agentName: string): Promise<CustomerCareBooking> {
    await sleep(250, 500);
    const booking = this.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    booking.status = 'ESCALATED';
    booking.flags.isUrgent = true;
    booking.priority = 'CRITICAL';
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);

    this.addTimelineEvent(bookingId, {
      stage: 'Supervisor Escalation',
      actor: agentName,
      actorRole: 'Customer Care Specialist',
      description: `Escalated with severity [${severity}]. Reason: "${reason}".`,
    });

    return JSON.parse(JSON.stringify(booking));
  }

  async cancelBooking(bookingId: string, reason: string, agentName: string): Promise<CustomerCareBooking> {
    await sleep(250, 500);
    const booking = this.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    booking.status = 'CANCELLED';
    booking.cancellationReason = reason;
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);

    this.addTimelineEvent(bookingId, {
      stage: 'Booking Cancelled',
      actor: agentName,
      actorRole: 'Customer Care Specialist',
      description: `Booking cancelled. Reason: "${reason}".`,
    });

    return JSON.parse(JSON.stringify(booking));
  }

  private findFleetAvailabilityCase(caseId: string): FleetAvailabilityCase {
    const fleetCase = this.fleetAvailabilityCases.find((item) => item.id === caseId);
    if (!fleetCase) throw new Error('NOT_FOUND: Fleet availability case not found');
    return fleetCase;
  }

  private buildFleetAvailabilityRecord(fleetCase: FleetAvailabilityCase): FleetAvailabilityRecord {
    const booking = this.bookings.find((item) => item.id === fleetCase.bookingId);
    const originalQuote = this.quotes.find((item) => item.id === fleetCase.originalQuoteId);
    if (!booking || !originalQuote) {
      throw new Error('DATA_INTEGRITY: Fleet availability case is missing its booking or original quote');
    }

    return {
      case: fleetCase,
      booking,
      originalQuote,
      alternativeQuote: fleetCase.alternativeQuoteId
        ? this.quotes.find((item) => item.id === fleetCase.alternativeQuoteId)
        : undefined,
      alternativeResource: fleetCase.alternativeResourceId
        ? this.fleetResources.find((item) => item.id === fleetCase.alternativeResourceId)
        : undefined,
    };
  }

  private addFleetCaseHistory(
    fleetCase: FleetAvailabilityCase,
    action: string,
    actor: string,
    description: string
  ) {
    const event: FleetCaseTimelineEntry = {
      id: `fleet-event-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      action,
      actor,
      description,
    };
    fleetCase.history.unshift(event);
    saveStoredFleetAvailabilityCases(this.fleetAvailabilityCases);
  }

  async getFleetAvailabilityCases(): Promise<FleetAvailabilityRecord[]> {
    await sleep(100, 250);
    return this.fleetAvailabilityCases
      .map((fleetCase) => this.buildFleetAvailabilityRecord(fleetCase))
      .sort((a, b) => new Date(b.case.identifiedAt).getTime() - new Date(a.case.identifiedAt).getTime())
      .map((record) => JSON.parse(JSON.stringify(record)));
  }

  async getFleetAvailabilityCandidates(): Promise<FleetAvailabilityCandidate[]> {
    await sleep(100, 250);
    const activeBookingIds = new Set(this.fleetAvailabilityCases.map((item) => item.bookingId));
    return this.quotes
      .filter((quote) => quote.status === 'ACCEPTED' && quote.ambulanceType === 'ICU')
      .map((originalQuote) => ({
        originalQuote,
        booking: this.bookings.find((booking) => booking.id === originalQuote.bookingId),
      }))
      .filter(
        (candidate): candidate is FleetAvailabilityCandidate =>
          Boolean(
            candidate.booking &&
              !activeBookingIds.has(candidate.booking.id) &&
              ['CUSTOMER_ACCEPTED', 'ALLOCATED', 'DRIVER_ASSIGNED'].includes(candidate.booking.status)
          )
      )
      .map((candidate) => JSON.parse(JSON.stringify(candidate)));
  }

  async startFleetAlternativeSelection(caseId: string, operatorName: string): Promise<FleetAvailabilityRecord> {
    await sleep(100, 250);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(caseId);
    if (fleetCase.status === 'FLEET_UNAVAILABLE') {
      fleetCase.status = 'ALTERNATIVE_SELECTION_PENDING';
      this.addFleetCaseHistory(
        fleetCase,
        'Alternative selection started',
        operatorName,
        'Operations is checking suitable, available alternative ambulance categories.'
      );
    } else if (fleetCase.status !== 'ALTERNATIVE_SELECTION_PENDING') {
      throw new Error('INVALID_STATE: This case is not awaiting alternative selection');
    }
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async reportFleetUnavailability(input: {
    bookingId: string;
    reason: FleetUnavailableReason;
    internalNotes: string;
    reportedBy: string;
  }): Promise<FleetAvailabilityRecord> {
    await sleep(200, 400);
    this.maybeFail();

    const booking = this.bookings.find((item) => item.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');
    if (this.fleetAvailabilityCases.some((item) => item.bookingId === booking.id)) {
      throw new Error('DUPLICATE_CASE: A fleet availability case already exists for this booking');
    }
    if (!input.internalNotes.trim() || !input.reportedBy.trim()) {
      throw new Error('VALIDATION: Internal notes and reporting staff member are required');
    }
    if (!['CUSTOMER_ACCEPTED', 'ALLOCATED', 'DRIVER_ASSIGNED'].includes(booking.status)) {
      throw new Error('INVALID_STATE: Only confirmed bookings can be reported as fleet unavailable');
    }

    const originalQuote = this.quotes
      .filter((quote) => quote.bookingId === booking.id && quote.status === 'ACCEPTED' && quote.ambulanceType === 'ICU')
      .sort((a, b) => b.version - a.version)[0];
    if (!originalQuote) throw new Error('INVALID_STATE: An accepted ICU quotation is required');

    const allocation = this.allocations[booking.id] || booking.allocation;
    if (allocation?.status === 'DISPATCHED' || booking.status === 'EN_ROUTE_PICKUP' || booking.status === 'PATIENT_ON_BOARD') {
      throw new Error('INVALID_STATE: A dispatched booking cannot be changed through this workflow');
    }
    if (allocation) {
      const oldResource = this.fleetResources.find((resource) => resource.id === allocation.vehicleId);
      if (oldResource && oldResource.currentStatus === 'RESERVED') {
        oldResource.currentStatus = 'AVAILABLE';
        saveStoredFleet(this.fleetResources);
      }
      this.allocations[booking.id] = { ...allocation, status: 'CANCELLED' };
      saveStoredAllocations(this.allocations);
      booking.allocation = undefined;
    }

    const now = new Date().toISOString();
    const fleetCase: FleetAvailabilityCase = {
      id: `fleet-case-${booking.id}-${Date.now().toString(36)}`,
      bookingId: booking.id,
      bookingReference: booking.reference,
      originalQuoteId: originalQuote.id,
      originalQuoteVersion: originalQuote.version,
      originalTier: originalQuote.ambulanceType,
      originalTotal: originalQuote.total,
      reason: input.reason,
      internalNotes: input.internalNotes.trim(),
      identifiedAt: now,
      reportedBy: input.reportedBy.trim(),
      assignedStaff: input.reportedBy.trim(),
      status: 'FLEET_UNAVAILABLE',
      calls: [],
      history: [],
    };
    this.fleetAvailabilityCases.unshift(fleetCase);
    this.addFleetCaseHistory(
      fleetCase,
      'Fleet unavailability reported',
      fleetCase.reportedBy,
      `The accepted ${originalQuote.ambulanceType} fleet cannot be provided. This is a service-side issue, not a customer cancellation. Reason: ${input.reason}. ${input.internalNotes.trim()}`
    );
    booking.updatedAt = now;
    saveStoredBookings(this.bookings);
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async getAvailableFleetAlternatives(caseId: string, tier: AmbulanceTier): Promise<AmbulanceFleetResource[]> {
    await sleep(100, 250);
    const fleetCase = this.findFleetAvailabilityCase(caseId);
    const booking = this.bookings.find((item) => item.id === fleetCase.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');
    if (tier === fleetCase.originalTier) return [];
    if (tier === 'NEONATAL' && !booking.flags.isPediatric) return [];

    const requestedCity = booking.route.pickupCity.toLowerCase().replace(/^new\s+/, '').replace(/[^a-z]/g, '');
    return this.fleetResources.filter((resource) => {
      const baseCity = resource.baseCity.toLowerCase().replace(/^new\s+/, '').replace(/[^a-z]/g, '');
      return (
        resource.tier === tier &&
        resource.currentStatus === 'AVAILABLE' &&
        !resource.isStale &&
        baseCity === requestedCity &&
        (!booking.requirements.oxygenRequired || resource.hasOxygen) &&
        (!booking.requirements.ventilatorRequired || resource.hasVentilator) &&
        (!booking.requirements.paramedicRequired || Boolean(resource.paramedicName)) &&
        (!booking.requirements.doctorRequired || /doctor|physician/i.test(resource.paramedicName || ''))
      );
    }).map((resource) => JSON.parse(JSON.stringify(resource)));
  }

  async previewFleetAlternativeQuote(input: {
    caseId: string;
    alternativeTier: AmbulanceTier;
    discountPercent?: number;
  }) {
    const fleetCase = this.findFleetAvailabilityCase(input.caseId);
    const booking = this.bookings.find((item) => item.id === fleetCase.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');
    const discountPercent = input.discountPercent ?? 0;
    if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
      throw new Error('VALIDATION: Discount must be between 0 and 100 percent');
    }
    const calculation = await this.calculateQuote({
      ambulanceType: input.alternativeTier,
      distanceKm: booking.route.distanceKm,
      oxygenRequired: booking.requirements.oxygenRequired,
      ventilatorRequired: booking.requirements.ventilatorRequired,
      cardiacMonitorRequired: this.quotes
        .find((quote) => quote.id === fleetCase.originalQuoteId)
        ?.lineItems.some((item) => /cardiac|monitor/i.test(item.label)),
      doctorRequired: booking.requirements.doctorRequired,
      paramedicRequired: booking.requirements.paramedicRequired,
      discountPercent,
      discountReason: discountPercent > 0
        ? 'Operations fleet-unavailability compensation'
        : undefined,
    });
    return {
      lineItems: calculation.lineItems,
      subtotal: calculation.subtotal,
      taxPercent: this.priceConfig.taxPercent,
      taxAmount: calculation.taxAmount,
      discountPercent,
      discountAmount: calculation.discountAmount,
      total: calculation.total,
      needsSupervisorApproval: calculation.needsSupervisorApproval,
    };
  }

  async prepareFleetAlternativeOffer(input: {
    caseId: string;
    alternativeTier: AmbulanceTier;
    resourceId: string;
    clinicalSourceName: string;
    clinicalNotes: string;
    discountPercent?: number;
    discountAuthorizedBy?: string;
    preparedBy: string;
  }): Promise<FleetAvailabilityRecord> {
    await sleep(200, 400);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(input.caseId);
    if (fleetCase.alternativeQuoteId) {
      if (fleetCase.alternativeTier === input.alternativeTier && fleetCase.alternativeResourceId === input.resourceId) {
        return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
      }
      throw new Error('INVALID_STATE: An alternative offer already exists for this case');
    }
    if (!['FLEET_UNAVAILABLE', 'ALTERNATIVE_SELECTION_PENDING'].includes(fleetCase.status)) {
      throw new Error('INVALID_STATE: This case is no longer accepting an alternative offer');
    }
    if (!fleetCase.reason || !fleetCase.internalNotes.trim()) {
      throw new Error('VALIDATION: Fleet unavailability reason and internal notes are required');
    }
    if (!input.clinicalSourceName.trim() || !input.clinicalNotes.trim()) {
      throw new Error('VALIDATION: Authorized clinical suitability source and confirmation notes are required');
    }
    if (!input.preparedBy.trim()) throw new Error('VALIDATION: Staff member preparing the offer is required');
    if ((input.discountPercent ?? 0) > 0 && !input.discountAuthorizedBy?.trim()) {
      throw new Error('VALIDATION: Fleet compensation discount requires an authorized approver');
    }

    const alternatives = await this.getAvailableFleetAlternatives(fleetCase.id, input.alternativeTier);
    const selectedResource = alternatives.find((resource) => resource.id === input.resourceId);
    if (!selectedResource) {
      throw new Error('UNAVAILABLE: Selected alternative is not operationally available or does not meet recorded support requirements');
    }

    const booking = this.bookings.find((item) => item.id === fleetCase.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');
    const preview = await this.previewFleetAlternativeQuote({
      caseId: fleetCase.id,
      alternativeTier: input.alternativeTier,
      discountPercent: input.discountPercent,
    });
    if (preview.total >= fleetCase.originalTotal) {
      throw new Error('PRICE_NOT_REDUCED: Alternative offer must be lower than the accepted original quotation');
    }
    if (preview.needsSupervisorApproval && !input.discountAuthorizedBy?.trim()) {
      throw new Error('VALIDATION: This discount requires supervisor authorization');
    }

    const now = new Date();
    const latestVersion = this.quotes
      .filter((quote) => quote.bookingId === booking.id)
      .reduce((version, quote) => Math.max(version, quote.version), 0);
    const fleetDiscountReason = 'Operations fleet-unavailability compensation';
    const alternativeQuote: Quote = {
      id: `q-${booking.id}-${latestVersion + 1}-${now.getTime().toString(36)}`,
      bookingId: booking.id,
      bookingReference: booking.reference,
      version: latestVersion + 1,
      status: 'SENT',
      ambulanceType: input.alternativeTier,
      tier: input.alternativeTier,
      distanceKm: booking.route.distanceKm,
      lineItems: preview.lineItems,
      subtotal: preview.subtotal,
      taxPercent: preview.taxPercent,
      taxAmount: preview.taxAmount,
      discountPercent: preview.discountPercent,
      discountAmount: preview.discountAmount,
      discountReason: preview.discountPercent > 0 ? fleetDiscountReason : undefined,
      needsSupervisorApproval: preview.needsSupervisorApproval,
      supervisorApprovedBy: preview.discountPercent > 0 ? input.discountAuthorizedBy : undefined,
      supervisorApprovedAt: preview.discountPercent > 0 ? now.toISOString() : undefined,
      total: preview.total,
      currency: 'INR',
      validityHours: this.priceConfig.quoteValidityHours,
      terms: `${this.priceConfig.standardTerms} Alternative offered because the requested ICU fleet is unavailable. This offer is valid only after the customer's explicit consent.`,
      createdBy: input.preparedBy.trim(),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.priceConfig.quoteValidityHours * 3600 * 1000).toISOString(),
      changesFromPreviousVersion: `Alternative ${input.alternativeTier} offer due to fleet unavailability. Original accepted quotation v${fleetCase.originalQuoteVersion} remains preserved.`,
      isOfficialTotal: false,
    };
    this.quotes.push(alternativeQuote);
    saveStoredQuotes(this.quotes);

    fleetCase.alternativeTier = input.alternativeTier;
    fleetCase.alternativeResourceId = selectedResource.id;
    fleetCase.clinicalSuitability = {
      confirmed: true,
      sourceName: input.clinicalSourceName.trim(),
      notes: input.clinicalNotes.trim(),
      confirmedBy: input.preparedBy.trim(),
      confirmedAt: now.toISOString(),
    };
    fleetCase.alternativeQuoteId = alternativeQuote.id;
    fleetCase.revisedTotal = alternativeQuote.total;
    fleetCase.savingsAmount = fleetCase.originalTotal - alternativeQuote.total;
    fleetCase.discountReason = preview.discountPercent > 0 ? fleetDiscountReason : undefined;
    fleetCase.discountAuthorizedBy = preview.discountPercent > 0 ? input.discountAuthorizedBy?.trim() : undefined;
    fleetCase.status = 'ALTERNATIVE_OFFER_PREPARED';
    this.addFleetCaseHistory(
      fleetCase,
      'Alternative selected and offer prepared',
      input.preparedBy.trim(),
      `${input.alternativeTier} ambulance ${selectedResource.vehicleNumber} selected; suitability confirmed by ${input.clinicalSourceName.trim()}. Alternative quotation v${alternativeQuote.version}: ₹${alternativeQuote.total.toLocaleString('en-IN')} versus original ₹${fleetCase.originalTotal.toLocaleString('en-IN')}; savings ₹${fleetCase.savingsAmount.toLocaleString('en-IN')}. ${fleetDiscountReason}.`
    );
    this.addTimelineEvent(booking.id, {
      stage: 'Fleet Alternative Offer Prepared',
      actor: input.preparedBy.trim(),
      actorRole: 'Operations Team',
      description: `Alternative ${input.alternativeTier} quote v${alternativeQuote.version} (₹${alternativeQuote.total.toLocaleString('en-IN')}) prepared due to ICU fleet unavailability. Original accepted quote v${fleetCase.originalQuoteVersion} is retained.`,
    });
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async recordFleetAlternativeCall(input: {
    caseId: string;
    outcome: FleetCustomerCallOutcome;
    notes: string;
    staffName: string;
    verifiedWithCustomer?: boolean;
    customerName?: string;
    rejectionReason?: string;
  }): Promise<FleetAvailabilityRecord> {
    await sleep(150, 350);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(input.caseId);
    if (!fleetCase.alternativeQuoteId || !fleetCase.alternativeTier) {
      throw new Error('INVALID_STATE: Prepare an alternative offer before contacting the customer');
    }
    if (!input.notes.trim() || !input.staffName.trim()) {
      throw new Error('VALIDATION: Call notes and staff member are required');
    }
    if (
      ['CUSTOMER_ACCEPTED_ALTERNATIVE', 'CUSTOMER_REJECTED_ALTERNATIVE'].includes(input.outcome) &&
      !input.customerName?.trim()
    ) {
      throw new Error('VALIDATION: Confirm the name of the customer who made this decision');
    }
    if (
      ['CUSTOMER_ACCEPTED_ALTERNATIVE', 'CUSTOMER_REJECTED_ALTERNATIVE'].includes(input.outcome) &&
      !input.verifiedWithCustomer
    ) {
      throw new Error('VALIDATION: Confirm that this decision was verified directly with the customer');
    }
    if (
      [
        'ALTERNATIVE_ACCEPTED',
        'CUSTOMER_REJECTED_ALTERNATIVE',
        'READY_FOR_ALLOCATION',
        'CANCELLATION_PENDING',
        'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY',
        'ESCALATED',
      ].includes(fleetCase.status)
    ) {
      throw new Error('INVALID_STATE: This case is not awaiting a customer call');
    }
    const record = this.buildFleetAvailabilityRecord(fleetCase);
    if (
      ['CUSTOMER_ACCEPTED_ALTERNATIVE', 'CUSTOMER_REJECTED_ALTERNATIVE'].includes(input.outcome) &&
      !record.alternativeQuote
    ) {
      throw new Error('DATA_INTEGRITY: Alternative quote is missing');
    }

    const now = new Date().toISOString();
    const call: FleetCaseCallLog = {
      id: `fleet-call-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now,
      staffName: input.staffName.trim(),
      outcome: input.outcome,
      notes: input.notes.trim(),
      rejectionReason: input.rejectionReason?.trim() || undefined,
    };
    fleetCase.calls.unshift(call);
    fleetCase.lastCustomerContactAt = now;

    switch (input.outcome) {
      case 'NO_ANSWER':
      case 'BUSY_UNAVAILABLE':
        fleetCase.status = 'AWAITING_CUSTOMER_CONTACT';
        break;
      case 'CALLBACK_REQUESTED':
        fleetCase.status = 'CALLBACK_REQUESTED';
        break;
      case 'CUSTOMER_NEEDS_MORE_TIME':
        fleetCase.status = 'AWAITING_CUSTOMER_DECISION';
        if (record.alternativeQuote) {
          record.alternativeQuote.status = 'SENT';
          record.alternativeQuote.sentAt = now;
          record.alternativeQuote.isOfficialTotal = true;
          saveStoredQuotes(this.quotes);
        }
        break;
      case 'CUSTOMER_ACCEPTED_ALTERNATIVE': {
        const quote = record.alternativeQuote;
        if (!quote) throw new Error('DATA_INTEGRITY: Alternative quote is missing');
        quote.status = 'ACCEPTED';
        quote.sentAt = now;
        quote.isOfficialTotal = true;
        quote.decision = 'ACCEPTED';
        quote.decisionAt = now;
        fleetCase.consent = {
          decision: 'ACCEPTED',
          customerName: input.customerName!.trim(),
          timestamp: now,
          verifiedBy: input.staffName.trim(),
          notes: input.notes.trim(),
        };
        fleetCase.status = 'ALTERNATIVE_ACCEPTED';
        const booking = record.booking;
        booking.quoteSummary = {
          activeQuoteId: quote.id,
          version: quote.version,
          status: 'ACCEPTED',
          total: quote.total,
          sentAt: quote.sentAt,
          expiresAt: quote.expiresAt,
        };
        booking.status = 'CUSTOMER_ACCEPTED';
        booking.updatedAt = now;
        saveStoredBookings(this.bookings);
        saveStoredQuotes(this.quotes);
        this.addTimelineEvent(booking.id, {
          stage: 'Customer Accepted Fleet Alternative',
          actor: input.customerName!.trim(),
          actorRole: 'Requester',
          description: `${input.customerName!.trim()} explicitly accepted the ${fleetCase.alternativeTier} alternative at ₹${quote.total.toLocaleString('en-IN')}. Consent verified by ${input.staffName.trim()} by phone. Original accepted quote v${fleetCase.originalQuoteVersion} remains preserved.`,
        });
        break;
      }
      case 'CUSTOMER_REJECTED_ALTERNATIVE': {
        const quote = record.alternativeQuote;
        if (!quote) throw new Error('DATA_INTEGRITY: Alternative quote is missing');
        quote.status = 'REJECTED';
        quote.sentAt = now;
        quote.isOfficialTotal = true;
        quote.decision = 'REJECTED';
        quote.decisionAt = now;
        quote.rejectionReason = input.rejectionReason?.trim() || 'Customer declined the fleet alternative';
        fleetCase.consent = {
          decision: 'REJECTED',
          customerName: input.customerName!.trim(),
          timestamp: now,
          verifiedBy: input.staffName.trim(),
          notes: input.notes.trim(),
        };
        fleetCase.status = 'CUSTOMER_REJECTED_ALTERNATIVE';
        saveStoredQuotes(this.quotes);
        break;
      }
      case 'CUSTOMER_REACHED':
        fleetCase.status = 'AWAITING_CUSTOMER_DECISION';
        if (record.alternativeQuote) {
          record.alternativeQuote.status = 'SENT';
          record.alternativeQuote.sentAt = now;
          record.alternativeQuote.isOfficialTotal = true;
          saveStoredQuotes(this.quotes);
        }
        break;
    }

    this.addFleetCaseHistory(
      fleetCase,
      `Customer contacted: ${input.outcome.replace(/_/g, ' ').toLowerCase()}`,
      input.staffName.trim(),
      `${input.notes.trim()}${input.rejectionReason?.trim() ? ` Rejection reason: ${input.rejectionReason.trim()}` : ''}`
    );
    this.addTimelineEvent(record.booking.id, {
      stage: 'Fleet Alternative Customer Call',
      actor: input.staffName.trim(),
      actorRole: 'Operations Team',
      description: `Customer call outcome: ${input.outcome}. ${input.notes.trim()}`,
    });
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async markFleetAlternativeReadyForAllocation(
    caseId: string,
    operatorName: string
  ): Promise<FleetAvailabilityRecord> {
    await sleep(150, 300);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(caseId);
    if (fleetCase.status !== 'ALTERNATIVE_ACCEPTED' || fleetCase.consent?.decision !== 'ACCEPTED') {
      throw new Error('INVALID_STATE: Explicit customer acceptance is required before allocation');
    }
    fleetCase.status = 'READY_FOR_ALLOCATION';
    this.addFleetCaseHistory(
      fleetCase,
      'Ready for allocation',
      operatorName,
      `Customer-approved ${fleetCase.alternativeTier} alternative is ready for the existing allocation workflow.`
    );
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async cancelFleetAlternativeCase(
    caseId: string,
    operatorName: string
  ): Promise<FleetAvailabilityRecord> {
    await sleep(150, 300);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(caseId);
    if (fleetCase.status !== 'CANCELLATION_PENDING' || fleetCase.consent?.decision !== 'REJECTED') {
      throw new Error('INVALID_STATE: Explicit cancellation review after customer rejection is required');
    }
    const booking = this.bookings.find((item) => item.id === fleetCase.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');
    const now = new Date().toISOString();
    const reason = 'Cancelled due to requested ambulance fleet unavailability; customer declined the proposed alternative.';
    fleetCase.cancellationReason = reason;
    fleetCase.status = 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY';
    booking.status = 'CANCELLED';
    booking.cancellationReason = reason;
    booking.updatedAt = now;
    saveStoredBookings(this.bookings);
    this.addFleetCaseHistory(fleetCase, 'Cancellation confirmed', operatorName, reason);
    this.addTimelineEvent(booking.id, {
      stage: 'Cancelled Due to Fleet Unavailability',
      actor: operatorName,
      actorRole: 'Operations Team',
      description: reason,
    });
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async markFleetAlternativeCancellationPending(
    caseId: string,
    operatorName: string
  ): Promise<FleetAvailabilityRecord> {
    await sleep(100, 250);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(caseId);
    if (fleetCase.status !== 'CUSTOMER_REJECTED_ALTERNATIVE' || fleetCase.consent?.decision !== 'REJECTED') {
      throw new Error('INVALID_STATE: A recorded customer rejection is required before cancellation review');
    }
    fleetCase.status = 'CANCELLATION_PENDING';
    this.addFleetCaseHistory(
      fleetCase,
      'Cancellation pending Operations confirmation',
      operatorName,
      'Customer declined the alternative. Review the fleet-related cancellation reason before final confirmation.'
    );
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  async escalateFleetAvailabilityCase(
    caseId: string,
    operatorName: string,
    notes: string
  ): Promise<FleetAvailabilityRecord> {
    await sleep(150, 300);
    this.maybeFail();
    const fleetCase = this.findFleetAvailabilityCase(caseId);
    if (!notes.trim()) throw new Error('VALIDATION: Escalation notes are required');
    if (['READY_FOR_ALLOCATION', 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY'].includes(fleetCase.status)) {
      throw new Error('INVALID_STATE: A resolved case cannot be escalated');
    }
    fleetCase.status = 'ESCALATED';
    this.addFleetCaseHistory(fleetCase, 'Escalated for Operations resolution', operatorName, notes.trim());
    return JSON.parse(JSON.stringify(this.buildFleetAvailabilityRecord(fleetCase)));
  }

  // -------------------------------------------------------------
  // OPERATIONS: READY FOR QUOTE & STAGE TRANSITIONS
  // -------------------------------------------------------------
  async markReadyForQuote(bookingId: string, agentName: string): Promise<CustomerCareBooking> {
    await sleep(200, 400);
    this.maybeFail();
    const booking = this.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    booking.status = 'READY_FOR_QUOTE';
    booking.isReturnFromQuote = false;
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);

    this.addTimelineEvent(bookingId, {
      stage: 'Internal Stage Transition: Ready for Quotation',
      actor: agentName,
      actorRole: 'Operations Staff',
      description: 'Verification confirmed complete. Request advanced to Ready for Quotation internal stage.',
    });

    return JSON.parse(JSON.stringify(booking));
  }

  async returnToVerification(bookingId: string, reason: string, agentName: string = 'Operations Staff'): Promise<CustomerCareBooking> {
    await sleep(200, 400);
    this.maybeFail();
    const booking = this.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    booking.status = 'VERIFICATION_PENDING';
    booking.isReturnFromQuote = true;
    booking.returnReason = reason;
    booking.updatedAt = new Date().toISOString();

    saveStoredBookings(this.bookings);

    this.addTimelineEvent(bookingId, {
      stage: 'Returned to Verification',
      actor: agentName,
      actorRole: 'Operations Staff',
      description: `Returned for clarification before quotation. Reason: "${reason}". Prior drafts preserved.`,
    });

    return JSON.parse(JSON.stringify(booking));
  }

  // -------------------------------------------------------------
  // OPERATIONS: AMBULANCE ALLOCATION & READINESS (OPS-S25 - S28)
  // -------------------------------------------------------------
  async getAllocations(): Promise<AmbulanceAllocation[]> {
    await sleep(150, 300);
    return JSON.parse(JSON.stringify(Object.values(this.allocations)));
  }

  async getAllocation(bookingId: string): Promise<AmbulanceAllocation | null> {
    await sleep(150, 300);
    const alloc = this.allocations[bookingId] || null;
    return alloc ? JSON.parse(JSON.stringify(alloc)) : null;
  }

  async getFleetResources(requirements?: {
    tier?: AmbulanceTier;
    needsOxygen?: boolean;
    needsVentilator?: boolean;
    bookingId?: string;
  }): Promise<AmbulanceFleetResource[]> {
    this.maybeFail();
    // Distance and ETA are measured from each driver's last GPS fix to this booking's pickup.
    const pickup = requirements?.bookingId ? busBooking(requirements.bookingId)?.pickup : undefined;
    this.fleetResources = apiFleet(pickup);
    let list = [...this.fleetResources];
    if (requirements?.needsOxygen) {
      list = list.filter((r) => r.hasOxygen);
    }
    if (requirements?.needsVentilator) {
      list = list.filter((r) => r.hasVentilator);
    }
    return JSON.parse(JSON.stringify(list));
  }

  /** Why a vehicle cannot take this booking, or null when it can. */
  private allocationBlocker(resource: AmbulanceFleetResource, bookingId: string): string | null {
    if (!resource.driverId) return 'NO_DRIVER: This ambulance has no driver linked to it. Link a driver in Admin > Fleet first.';
    const current = this.allocations[bookingId];
    if (resource.currentStatus !== 'AVAILABLE' && current?.vehicleId !== resource.id) {
      return `NOT_AVAILABLE: ${resource.vehicleNumber} cannot take this trip: ${resource.statusReason ?? resource.currentStatus.toLowerCase()}.`;
    }
    return null;
  }

  async allocateAmbulance(input: {
    bookingId: string;
    resourceId: string;
    notes?: string;
    operatorName: string;
  }): Promise<{ allocation: AmbulanceAllocation; booking: CustomerCareBooking }> {
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    this.fleetResources = apiFleet(busBooking(booking.id)?.pickup);
    const resource = this.fleetResources.find((r) => r.id === input.resourceId);
    if (!resource) throw new Error('NOT_FOUND: Fleet ambulance resource not found');
    const blocker = this.allocationBlocker(resource, booking.id);
    if (blocker) throw new Error(blocker);
    const fleetCase = this.fleetAvailabilityCases.find((item) => item.bookingId === booking.id);
    if (fleetCase) {
      if (fleetCase.status !== 'READY_FOR_ALLOCATION' || fleetCase.consent?.decision !== 'ACCEPTED') {
        throw new Error('INVALID_STATE: This fleet-affected booking cannot be allocated before explicit customer acceptance');
      }
      if (
        resource.id !== fleetCase.alternativeResourceId ||
        resource.tier !== fleetCase.alternativeTier ||
        resource.currentStatus !== 'AVAILABLE'
      ) {
        throw new Error('INVALID_RESOURCE: Select an available vehicle matching the customer-approved alternative');
      }
    }

    const allocation: AmbulanceAllocation = {
      id: `alc-${Math.random().toString(36).substring(2, 9)}`,
      bookingId: booking.id,
      bookingReference: booking.reference,
      vehicleId: resource.id,
      vehicleNumber: resource.vehicleNumber,
      tier: resource.tier,
      driverId: resource.driverId,
      driverName: resource.driverName,
      driverPhone: resource.driverPhone,
      paramedicName: resource.paramedicName,
      status: 'ASSIGNED',
      allocatedAt: new Date().toISOString(),
      allocatedBy: input.operatorName,
      notes: input.notes || 'Operations assigned vehicle and crew.',
    };

    // The server decides: it refuses an allocation without a linked, online driver who can sign in.
    const saved = await sendAllocation(allocation, resource, input.operatorName, input.notes);
    if (saved.allocation?.id) allocation.id = saved.allocation.id;

    resource.currentStatus = 'ON_TRIP';
    resource.statusReason = 'On this booking';

    // The Driver app accepts or declines; until then the booking stays ALLOCATED.
    booking.status = 'ALLOCATED';
    booking.allocation = allocation;
    booking.updatedAt = new Date().toISOString();
    saveStoredBookings(this.bookings);

    this.allocations[booking.id] = allocation;
    saveStoredAllocations(this.allocations);

    this.addTimelineEvent(booking.id, {
      stage: 'Ambulance Allocated',
      actor: input.operatorName,
      actorRole: 'Operations Controller',
      description: `Operations assigned ambulance ${resource.vehicleNumber} (${resource.tier}) driven by ${resource.driverName} (${resource.driverPhone}). Sent to the Driver app; waiting for the driver to accept.`,
    });

    return {
      allocation: JSON.parse(JSON.stringify(allocation)),
      booking: JSON.parse(JSON.stringify(booking)),
    };
  }

  async reassignAmbulance(input: {
    bookingId: string;
    newResourceId: string;
    reason: string;
    operatorName: string;
  }): Promise<{ allocation: AmbulanceAllocation; booking: CustomerCareBooking }> {
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    this.fleetResources = apiFleet(busBooking(booking.id)?.pickup);
    const newResource = this.fleetResources.find((r) => r.id === input.newResourceId);
    if (!newResource) throw new Error('NOT_FOUND: New resource not found');
    const blocker = this.allocationBlocker(newResource, booking.id);
    if (blocker) throw new Error(blocker);

    // Free previous resource if existed
    const oldAllocation = this.allocations[input.bookingId];
    if (oldAllocation) {
      const oldRes = this.fleetResources.find((r) => r.id === oldAllocation.vehicleId);
      if (oldRes) {
        oldRes.currentStatus = 'AVAILABLE';
      }
    }


    const updatedAllocation: AmbulanceAllocation = {
      id: `alc-${Math.random().toString(36).substring(2, 9)}`,
      bookingId: booking.id,
      bookingReference: booking.reference,
      vehicleId: newResource.id,
      vehicleNumber: newResource.vehicleNumber,
      tier: newResource.tier,
      driverId: newResource.driverId,
      driverName: newResource.driverName,
      driverPhone: newResource.driverPhone,
      paramedicName: newResource.paramedicName,
      status: 'REASSIGNED',
      allocatedAt: new Date().toISOString(),
      allocatedBy: input.operatorName,
      notes: `Reassignment: ${input.reason}`,
    };

    const saved = await sendAllocation(updatedAllocation, newResource, input.operatorName, `Reassigned: ${input.reason}`);
    if (saved.allocation?.id) updatedAllocation.id = saved.allocation.id;
    newResource.currentStatus = 'ON_TRIP';
    booking.status = 'ALLOCATED';

    booking.allocation = updatedAllocation;
    booking.updatedAt = new Date().toISOString();
    saveStoredBookings(this.bookings);

    this.allocations[booking.id] = updatedAllocation;
    saveStoredAllocations(this.allocations);

    this.addTimelineEvent(booking.id, {
      stage: 'Ambulance Reassigned',
      actor: input.operatorName,
      actorRole: 'Operations Controller',
      description: `Reassigned to ambulance ${newResource.vehicleNumber}. Reason: "${input.reason}".`,
    });

    return {
      allocation: JSON.parse(JSON.stringify(updatedAllocation)),
      booking: JSON.parse(JSON.stringify(booking)),
    };
  }

  async getOperationalReadiness(bookingId: string): Promise<OperationalReadinessCheck> {
    await sleep(150, 300);
    const booking = this.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    const isContactVerified = Boolean(
      booking.verification.patientConditionReviewed && booking.verification.routeConfirmed
    );
    const isRequirementsConfirmed = Boolean(booking.verification.supportNeedsReviewed);
    const isRouteCleared = Boolean(booking.route.pickupAddress && booking.route.destinationHospital);
    const isQuoteAccepted =
      booking.status === 'CUSTOMER_ACCEPTED' ||
      booking.status === 'DRIVER_ASSIGNED' ||
      booking.status === 'EN_ROUTE_PICKUP' ||
      booking.status === 'PATIENT_ON_BOARD' ||
      booking.status === 'COMPLETED' ||
      booking.quoteSummary?.status === 'ACCEPTED';
    const isReceivingBedSecured =
      booking.requirements.receivingBedStatus === 'Secured' ||
      booking.requirements.receivingBedStatus === 'Not Required' ||
      booking.verification.receivingBedSecured === 'CONFIRMED' ||
      booking.verification.receivingBedSecured === 'NOT_APPLICABLE';
    const isAmbulanceAllocated = Boolean(this.allocations[bookingId] || booking.allocation);

    const blockers: string[] = [];
    if (!isContactVerified) blockers.push('Caller contact and patient condition unverified');
    if (!isRequirementsConfirmed) blockers.push('Clinical support and oxygen/ventilator requirements unconfirmed');
    if (!isRouteCleared) blockers.push('Pickup address or destination facility incomplete');
    if (!isQuoteAccepted) blockers.push('Customer quote decision pending (not yet accepted)');
    if (!isReceivingBedSecured) blockers.push('Receiving hospital bed confirmation pending');
    if (!isAmbulanceAllocated) blockers.push('Ambulance vehicle and driver not yet allocated');

    return {
      bookingId,
      bookingReference: booking.reference,
      isContactVerified,
      isRequirementsConfirmed,
      isRouteCleared,
      isQuoteAccepted,
      isReceivingBedSecured,
      isAmbulanceAllocated,
      canDispatch: blockers.length === 0,
      blockers,
    };
  }

  // -------------------------------------------------------------
  // OPERATIONS: CARE COORDINATION (HOME SERVICE & REHABILITATION)
  // -------------------------------------------------------------
  async getCareRequests(): Promise<CustomerCareBooking[]> {
    await sleep(150, 350);
    const list = this.bookings.filter(
      (b) =>
        b.serviceType === 'HOME_SERVICE' ||
        b.serviceType === 'REHABILITATION' ||
        b.careRequest != null ||
        b.status.startsWith('CARE_')
    );
    return JSON.parse(JSON.stringify(list));
  }

  async getProviderDirectory(filters?: {
    type?: ProviderCategory | 'ALL';
    city?: string;
    search?: string;
  }): Promise<ProviderDirectoryItem[]> {
    await sleep(150, 300);
    let list = apiProviders();
    if (filters?.type && filters.type !== 'ALL') {
      list = list.filter((p) => p.type === filters.type);
    }
    if (filters?.city) {
      list = list.filter((p) => p.city.toLowerCase().includes(filters.city!.toLowerCase()));
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.specialty.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q)
      );
    }
    return JSON.parse(JSON.stringify(list));
  }

  async recordCareProviderReplacementDecision(input: {
    bookingId: string;
    providerId: string;
    customerName: string;
    notes: string;
    accepted: boolean;
    operatorName: string;
  }): Promise<CustomerCareBooking> {
    await sleep(200, 400);
    this.maybeFail();

    const booking = this.bookings.find((item) => item.id === input.bookingId);
    const care = booking?.careRequest;
    const recovery = care?.providerRecovery;
    if (!booking || !care || !recovery || recovery.cancelledProviderType !== 'INDEPENDENT_DOCTOR') {
      throw new Error('INVALID_STATE: Only an active doctor-cancellation replacement alert can be handled by Operations.');
    }
    if (!input.customerName.trim() || !input.notes.trim()) {
      throw new Error('VALIDATION_ERROR: Record the customer name and call notes before saving the decision');
    }
    if (recovery.customerDecision === 'ACCEPTED') {
      throw new Error('INVALID_STATE: Customer has already approved a replacement provider');
    }

    const provider = apiProviders().find((item) => item.id === input.providerId);
    if (
      !provider ||
      !provider.verified ||
      provider.id === recovery.cancelledProviderId ||
      provider.type !== recovery.cancelledProviderType ||
      !provider.city.toLowerCase().includes(booking.route.pickupCity.toLowerCase())
    ) {
      throw new Error('VALIDATION_ERROR: Replacement must be a different, verified provider of the same type in the booking city');
    }
    if (
      !input.accepted &&
      recovery.proposedProviderId === provider.id &&
      recovery.customerDecision === 'DECLINED'
    ) {
      throw new Error('INVALID_STATE: The customer already declined this replacement provider');
    }

    recovery.proposedProviderId = provider.id;
    recovery.proposedProviderName = provider.name;
    recovery.customerDecision = input.accepted ? 'ACCEPTED' : 'DECLINED';
    recovery.customerVerifiedAt = new Date().toISOString();
    recovery.customerVerifiedBy = input.customerName.trim();
    recovery.customerNotes = input.notes.trim();
    if (input.accepted) {
      care.selectedProviderId = provider.id;
      care.selectedProviderName = provider.name;
      care.status = 'READY_FOR_OFFER';
    } else {
      care.status = 'EXCEPTION';
    }
    booking.updatedAt = recovery.customerVerifiedAt;
    saveStoredBookings(this.bookings);

    this.addTimelineEvent(booking.id, {
      stage: `Customer ${input.accepted ? 'Approved' : 'Declined'} Replacement Provider`,
      actor: input.operatorName,
      actorRole: 'Care Coordinator',
      description: `${input.customerName.trim()} was contacted about ${provider.name} and ${input.accepted ? 'approved' : 'declined'} the replacement. Call notes: ${input.notes.trim()}`,
    });

    return JSON.parse(JSON.stringify(booking));
  }

  // Operations only – not used by Customer Care UI
  async offerCareToProvider(input: {
    bookingId: string;
    providerId: string;
    operatorName: string;
    proposedSlot?: string;
  }): Promise<ProviderOffer> {
    await sleep(250, 500);
    this.maybeFail();

    const booking = this.bookings.find((b) => b.id === input.bookingId);
    if (!booking) throw new Error('NOT_FOUND: Booking not found');

    const provider = apiProviders().find((p) => p.id === input.providerId);
    if (!provider) throw new Error('NOT_FOUND: Provider not found in directory');

    const recovery = booking.careRequest?.providerRecovery;
    if (!recovery || recovery.cancelledProviderType !== 'INDEPENDENT_DOCTOR') {
      throw new Error('INVALID_STATE: Provider offers are permitted only for an active doctor-cancellation replacement alert.');
    }
    if (recovery.customerDecision !== 'ACCEPTED' || recovery.proposedProviderId !== input.providerId) {
      throw new Error('CUSTOMER_APPROVAL_REQUIRED: A replacement provider can only be offered after explicit customer approval.');
    }

    // ENFORCE MANDATORY GATES (Verification + Recorded Consent)
    const hasConsent = Boolean(booking.careRequest?.consent?.hasExplicitConsent);
    if (!hasConsent) {
      throw new Error(
        'CONSENT_GATE_VIOLATION: Provider notification is prohibited until explicit recorded customer consent is on file.'
      );
    }

    const isVerified =
      booking.verification.patientConditionReviewed &&
      booking.verification.supportNeedsReviewed &&
      booking.verification.routeConfirmed;
    if (!isVerified) {
      throw new Error(
        'VERIFICATION_GATE_VIOLATION: Provider notification is prohibited until Operations intake and verification are completed.'
      );
    }

    const isRehab = booking.serviceType === 'REHABILITATION';
    const fee = provider.baseFee;
    const platformShare = isRehab ? 0 : Math.round(fee * 0.1); // 10% for home service, 0% for rehab
    const providerShare = fee - platformShare; // 90% for home service, 100% for rehab

    const offer: ProviderOffer = {
      id: `ofr-${Math.random().toString(36).substring(2, 9)}`,
      bookingId: booking.id,
      bookingReference: booking.reference,
      providerId: provider.id,
      providerName: provider.name,
      providerType: provider.type,
      serviceCategory: isRehab ? 'REHABILITATION' : 'HOME_SERVICE',
      serviceFee: fee,
      platformShare,
      providerShare,
      status: 'OFFERED',
      offeredAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      proposedSlot: input.proposedSlot || provider.availableSlots[0],
    };

    this.providerOffers.unshift(offer);
    saveStoredOffers(this.providerOffers);

    booking.status = 'CARE_OFFERED';
    if (!booking.careRequest) {
      booking.careRequest = {
        category: isRehab ? 'REHABILITATION' : 'HOME_SERVICE',
        consent: { hasExplicitConsent: true },
        status: 'OFFERED',
      };
    }
    booking.careRequest.selectedProviderId = provider.id;
    booking.careRequest.selectedProviderName = provider.name;
    booking.careRequest.status = 'OFFERED';
    booking.updatedAt = new Date().toISOString();
    saveStoredBookings(this.bookings);

    this.addTimelineEvent(booking.id, {
      stage: 'Care Offer Sent to Provider',
      actor: input.operatorName,
      actorRole: 'Care Coordinator',
      description: `Dispatched minimum necessary request preview to ${provider.name} (${provider.type}). Fee basis: ₹${fee} (Platform: ₹${platformShare}, Provider: ₹${providerShare}). Expiry: 60 mins.`,
    });

    return JSON.parse(JSON.stringify(offer));
  }

  async getProviderOffers(bookingId?: string): Promise<ProviderOffer[]> {
    await sleep(150, 300);
    let list = [...this.providerOffers];
    if (bookingId) {
      list = list.filter((o) => o.bookingId === bookingId);
    }
    return JSON.parse(JSON.stringify(list));
  }

  // -------------------------------------------------------------
  // OPERATIONS: UNIFIED EXCEPTIONS & ESCALATIONS (OPS-S41)
  // -------------------------------------------------------------
  async getUnifiedExceptions(): Promise<UnifiedException[]> {
    await sleep(150, 300);
    return JSON.parse(JSON.stringify(this.exceptions));
  }

  async resolveException(input: {
    exceptionId: string;
    resolutionNotes: string;
    operatorName: string;
    outcome?: 'CANCEL_BOOKING' | 'KEEP_BOOKING';
  }): Promise<UnifiedException> {
    await sleep(200, 400);
    const exc = this.exceptions.find((e) => e.id === input.exceptionId);
    if (!exc) throw new Error('NOT_FOUND: Exception not found');

    if (exc.category === 'CUSTOMER_CANCELLATION') {
      const booking = this.bookings.find((b) => b.id === exc.bookingId || b.reference === exc.bookingReference);
      if (input.outcome === 'KEEP_BOOKING') {
        // The customer changed their mind: take the request off the booking so the app shows its real status again.
        if (booking && busBooking(booking.id)?.cancellationReason) {
          updateBusBooking(booking.id, (b) => { b.cancellationReason = undefined; }, {
            type: 'CANCELLATION_WITHDRAWN', actorRole: 'OPERATOR', actorId: input.operatorName, note: input.resolutionNotes,
          });
        }
      } else if (booking && !['CANCELLED', 'COMPLETED', 'CARE_COMPLETED'].includes(booking.status)) {
        // Confirmed with the customer: the booking is cancelled (synced to the server after this call).
        booking.status = 'CANCELLED';
        booking.cancellationReason = exc.reason || input.resolutionNotes;
        booking.updatedAt = new Date().toISOString();
        saveStoredBookings(this.bookings);
        this.addTimelineEvent(booking.id, {
          stage: 'Booking Cancelled',
          actor: input.operatorName,
          actorRole: 'Operations Controller',
          description: `Cancelled at the customer's request. Reason: "${booking.cancellationReason}". Notes: "${input.resolutionNotes}".`,
        });
      }
    }

    exc.status = 'RESOLVED';
    exc.resolvedAt = new Date().toISOString();
    exc.resolutionNotes = input.resolutionNotes;
    saveStoredExceptions(this.exceptions);

    this.addTimelineEvent(exc.bookingId, {
      stage: 'Exception Resolved',
      actor: input.operatorName,
      actorRole: 'Operations Controller',
      description: `Operational exception resolved. Notes: "${input.resolutionNotes}".`,
    });

    return JSON.parse(JSON.stringify(exc));
  }

  // -------------------------------------------------------------
  // OPERATIONS: TELEPHONE INTAKE & DRAFTS (OPS-S12, S13)
  // -------------------------------------------------------------
  async createTelephoneIntake(
    payload: TelephoneIntakePayload,
    operatorName: string
  ): Promise<CustomerCareBooking> {
    await sleep(300, 600);
    this.maybeFail();

    // Atomic duplicate check: within 24 hours
    const duplicate = await this.checkDuplicateBooking(payload.callerPhone, payload.pickupAddress);
    if (duplicate) {
      throw new Error(
        `DUPLICATE_DETECTED: An active booking (${duplicate.reference}) already exists for this phone number and address.`
      );
    }

    const saved = await createBusBooking(intakeToAf(payload), {
      type: 'TELEPHONE_INTAKE',
      note: `Phone intake by ${operatorName}`,
    });
    const reference = saved.reference;
    const newId = saved.id;

    const newBooking: CustomerCareBooking = {
      id: newId,
      reference,
      status: saved.status as BookingStatus,
      priority: payload.oxygenRequired || payload.ventilatorRequired ? 'CRITICAL' : 'HIGH',
      prioritySource: 'STAFF_ENTERED',
      intakeSource: 'TELEPHONE_INTAKE',
      serviceType: payload.serviceType,
      caller: {
        name: payload.callerName,
        phone: payload.callerPhone,
        relationship: payload.relationship,
      },
      patient: {
        name: payload.patientName,
        age: payload.patientAge,
        gender: payload.patientGender,
        conditionSummary: payload.conditionSummary,
        consciousState: 'Alert',
        breathingDifficulty: payload.oxygenRequired || payload.ventilatorRequired,
        mobilityStatus: 'Stretcher Required',
      },
      route: {
        pickupAddress: payload.pickupAddress,
        pickupCity: payload.pickupCity,
        destinationHospital: payload.destinationHospital,
        destinationCity: payload.destinationCity,
        distanceKm: 0,
      },
      timing: {
        isImmediate: payload.isImmediate,
        scheduledTime: payload.scheduledTime,
        requestedAt: new Date().toISOString(),
      },
      requirements: {
        oxygenRequired: payload.oxygenRequired,
        ventilatorRequired: payload.ventilatorRequired,
        doctorRequired: payload.doctorRequired,
        paramedicRequired: true,
        receivingBedStatus: 'In Process',
        routePriorityClearance: 'Not Required',
      },
      flags: {
        isUrgent: payload.oxygenRequired || payload.ventilatorRequired,
        icuRequired: payload.ventilatorRequired,
        ventilatorRequired: payload.ventilatorRequired,
        oxygenRequired: payload.oxygenRequired,
        isPediatric: payload.patientAge < 16,
      },
      callAttemptsCount: 1,
      lastCallAt: new Date().toISOString(),
      lastCallOutcome: 'REACHED',
      verification: {
        patientConditionReviewed: true,
        supportNeedsReviewed: true,
        routeConfirmed: true,
        timingConfirmed: true,
        patientCondition: 'CONFIRMED',
        oxygenTherapy: payload.oxygenRequired ? 'CONFIRMED' : 'NOT_APPLICABLE',
        ventilatorReadiness: payload.ventilatorRequired ? 'CONFIRMED' : 'NOT_APPLICABLE',
        doctorRequirement: payload.doctorRequired ? 'CONFIRMED' : 'NOT_APPLICABLE',
        receivingBedSecured: 'PENDING',
        routePriorityCleared: 'NOT_APPLICABLE',
        verifiedAt: new Date().toISOString(),
        verifiedBy: operatorName,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.bookings.unshift(newBooking);
    saveStoredBookings(this.bookings);

    this.addTimelineEvent(newBooking.id, {
      stage: 'Telephone Intake Registered',
      actor: operatorName,
      actorRole: 'Operations Staff',
      description: `Inbound emergency phone call intake created by ${operatorName} for ${payload.patientName} (${payload.serviceType}).`,
    });

    return JSON.parse(JSON.stringify(newBooking));
  }

  async getDrafts(): Promise<DraftBooking[]> {
    await sleep(150, 300);
    return JSON.parse(JSON.stringify(this.drafts));
  }

  async convertDraftToBooking(draftId: string, operatorName: string): Promise<CustomerCareBooking> {
    await sleep(250, 500);
    const draftIndex = this.drafts.findIndex((d) => d.id === draftId);
    if (draftIndex === -1) throw new Error('NOT_FOUND: Draft not found');

    const draft = this.drafts[draftIndex];
    if (!draft.callerPhone) throw new Error('VALIDATION: The draft has no phone number. Call the person and use Telephone intake.');
    const saved = await createBusBooking(
      intakeToAf({
        callerName: draft.callerName || 'Caller',
        callerPhone: draft.callerPhone,
        relationship: 'Requester',
        patientName: draft.callerName || 'To be confirmed on call',
        patientAge: 0,
        patientGender: 'Other',
        conditionSummary: draft.notes || 'To be confirmed on call',
        pickupAddress: draft.pickupAddress || 'To be confirmed on call',
        pickupCity: '',
        destinationHospital: '',
        destinationCity: '',
        serviceType: 'PATIENT_TRANSPORT',
        isImmediate: true,
        oxygenRequired: false,
        ventilatorRequired: false,
        doctorRequired: false,
      }),
      { type: 'DRAFT_CONVERTED', note: `Draft converted by ${operatorName}` }
    );
    const newBooking: CustomerCareBooking = afToOpsBooking(saved);

    // Remove draft
    await deleteOpsDraft(draft.id);
    this.drafts = this.drafts.filter((d) => d.id !== draft.id);

    this.bookings.unshift(newBooking);
    saveStoredBookings(this.bookings);

    this.addTimelineEvent(newBooking.id, {
      stage: 'Draft Converted to Active Request',
      actor: operatorName,
      actorRole: 'Operations Staff',
      description: `Abandoned web draft (${draft.callerPhone}) converted to active contact pending request.`,
    });

    return JSON.parse(JSON.stringify(newBooking));
  }
}

// Wrapped so Customer-app bookings appear here and Operations' work reaches
// the Customer, Driver and Provider apps (src/shared/opsBusAdapter.ts).
export const customerCareApi: CustomerCareApi = connectRepositoryToBus(new CustomerCareRepository());
