// Connects the Operations repository to the bookings API (the shared booking bus).
//
// Customer-app bookings appear in every Operations queue; Operations' work
// (verification, quote, allocation, cancellation) is written back so the
// Customer, Driver and Provider apps see it; customer decisions and driver
// trip progress flow back into Operations. Field-by-field mapping is in
// docs/FIELD_MAPPING.md.
//
// The repository class is left as supplied: this module wraps its public
// methods (sync before reads, publish after writes). In the backend phase the
// repository is replaced by API calls and this file is deleted.

import type {
  ActiveTrip,
  AmbulanceAllocation,
  AmbulanceFleetResource,
  BookingStatus,
  CustomerCareBooking,
  LifecycleEvent,
  Quote,
  ServiceType,
  UnifiedException,
} from '../features/customer-care/domain/types';
import type { AfAllocation, AfBooking, AfQuote, AfStatus, AfTier } from './afContract';
import type { TelephoneIntakePayload } from '../features/customer-care/domain/types';
import { busBooking, busReady, confirmBusUpdates, readBus, updateBusBooking, updateBusBookingNow } from './afBus';
import { confirmOpsRecords, holdOpsRecords, loadOpsRecords, opsRecordsVersion } from './opsRecords';
import { apiDirectory, loadOpsServer, opsServerVersion } from './opsServer';

// ---------------------------------------------------------------------------
// Canonical -> Operations
// ---------------------------------------------------------------------------

const toOpsServiceType = (b: AfBooking): ServiceType => {
  switch (b.serviceType) {
    case 'MORTUARY': return 'MORTUARY';
    case 'PEDIATRIC': return 'PEDIATRIC';
    case 'HOME_CARE': return 'HOME_SERVICE';
    case 'REHABILITATION': return 'REHABILITATION';
    default:
      if (b.requestedTier === 'ALS' || b.requestedTier === 'ICU') return 'ALS';
      if (b.requestedTier === 'BLS') return 'BLS';
      if (b.requestedTier === 'NEONATAL') return 'PEDIATRIC';
      return 'PATIENT_TRANSPORT';
  }
};

const toRad = (d: number) => (d * Math.PI) / 180;

/** Road distance from the server (worked out from the coordinates when the booking was saved). Until the
 *  server has answered, the straight line x 1.3; 0 when either point has no coordinates. */
export function estimateRoadKm(b: AfBooking): number {
  if (b.route?.distanceKm != null) return Math.round(b.route.distanceKm * 10) / 10;
  const p = b.pickup;
  const d = b.destination;
  if (p?.lat == null || p?.lng == null || d?.lat == null || d?.lng == null) return 0;
  const dLat = toRad(d.lat - p.lat);
  const dLng = toRad(d.lng - p.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(p.lat)) * Math.cos(toRad(d.lat)) * Math.sin(dLng / 2) ** 2;
  const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.ceil(km * 1.3);
}

const careStatus = (b: AfBooking): NonNullable<CustomerCareBooking['careRequest']>['status'] => {
  switch (b.status) {
    case 'CARE_OFFERED': return 'OFFERED';
    case 'CARE_SCHEDULED':
    case 'CARE_VISIT_IN_PROGRESS': return 'SCHEDULED';
    case 'CARE_COMPLETED': return 'COMPLETED';
    case 'CARE_EXCEPTION': return 'EXCEPTION';
    default: return 'PENDING_VERIFICATION';
  }
};

const REDACTED = '(hidden)';
const blank = (v: unknown) => v === undefined || v === null || v === '' || v === REDACTED;

/**
 * An Operations copy saved earlier keeps the Ops-only fields, but patient, caller and route always come from the
 * server booking wherever the saved copy is blank or a redacted "(hidden)" value (for example a copy saved while
 * another role's view was cached).
 */
/** Worked out by the server from the customer's locations: always the server's value. */
const SERVER_ROUTE_KEYS = ['distanceKm', 'distanceSource', 'durationMinutes', 'destinationCity'];

export function healOpsBooking(saved: CustomerCareBooking, fresh: CustomerCareBooking): CustomerCareBooking {
  const out = { ...saved };
  for (const section of ['patient', 'caller', 'route'] as const) {
    const s = { ...(saved[section] as unknown as Record<string, unknown>) };
    const f = fresh[section] as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(f)) {
      if (blank(s[k]) || (k === 'destinationHospital' && (s[k] === 'Home visit' || s[k] === 'Destination not given'))
          || (section === 'route' && SERVER_ROUTE_KEYS.includes(k) && !blank(v) && v !== 0)) {
        s[k] = v;
      }
    }
    (out as Record<string, unknown>)[section] = s;
  }
  return out;
}

/** The server gives quotes its own id; Operations' copy matches it by booking and version. */
export const sameQuote = (local: { id: string; version: number }, server?: { id: string; version: number } | null) =>
  Boolean(server) && (local.id === server!.id || local.version === server!.version);

export function afToOpsBooking(b: AfBooking): CustomerCareBooking {
  const isPediatric = b.serviceType === 'PEDIATRIC' || b.requestedTier === 'NEONATAL' || (b.patient.age > 0 && b.patient.age < 16);
  return {
    id: b.id,
    reference: b.reference,
    status: b.status as BookingStatus,
    priority: b.priority,
    prioritySource: 'CUSTOMER_REPORTED',
    intakeSource: b.intakeSource,
    serviceType: toOpsServiceType(b),
    caller: {
      name: b.caller?.name || b.customer.name,
      phone: b.caller?.phone || b.customer.phone,
      relationship: b.caller?.relationship || b.patient.relationshipToCustomer || 'Self',
      alternatePhone: b.customer.phone !== b.caller?.phone ? b.customer.phone : undefined,
    },
    patient: {
      name: b.patient.name,
      age: b.patient.age,
      gender: b.patient.gender,
      conditionSummary: b.patient.conditionSummary || 'Not described by the customer. Confirm on the first call.',
      consciousState: b.patient.consciousState,
      breathingDifficulty: b.patient.breathingDifficulty,
      mobilityStatus: b.patient.mobility === 'UNKNOWN' ? 'Unknown' : b.patient.mobility,
    },
    route: {
      pickupAddress: b.pickup.address,
      pickupLandmark: b.pickup.landmark,
      pickupCity: b.pickup.city,
      destinationHospital: b.destination?.name || b.destination?.address || b.care?.rehabCentreName
        || (b.serviceLine === 'TRANSPORT' ? 'Destination not given' : 'Home visit'),
      destinationCity: b.destination?.city || b.pickup.city,
      distanceKm: estimateRoadKm(b),
      distanceSource: b.route?.source,
      durationMinutes: b.route?.durationMinutes,
    },
    timing: {
      isImmediate: b.isUrgent,
      scheduledTime: b.scheduledAt,
      requestedAt: b.createdAt,
    },
    requirements: {
      oxygenRequired: b.support.oxygenRequired,
      ventilatorRequired: b.support.ventilatorRequired,
      doctorRequired: b.support.doctorRequired,
      paramedicRequired: b.support.paramedicRequired,
      receivingBedStatus: b.serviceLine === 'TRANSPORT' ? 'Unconfirmed' : 'Not Required',
      routePriorityClearance: 'Unconfirmed',
    },
    flags: {
      isUrgent: b.isUrgent,
      icuRequired: b.requestedTier === 'ICU',
      ventilatorRequired: b.support.ventilatorRequired,
      oxygenRequired: b.support.oxygenRequired,
      isPediatric,
    },
    callAttemptsCount: 0,
    verification: {
      patientConditionReviewed: false,
      supportNeedsReviewed: false,
      routeConfirmed: false,
      timingConfirmed: false,
      patientCondition: 'PENDING',
      oxygenTherapy: b.support.oxygenRequired ? 'PENDING' : 'NOT_APPLICABLE',
      ventilatorReadiness: b.support.ventilatorRequired ? 'PENDING' : 'NOT_APPLICABLE',
      doctorRequirement: b.support.doctorRequired ? 'PENDING' : 'NOT_APPLICABLE',
      receivingBedSecured: 'PENDING',
      routePriorityCleared: 'NOT_APPLICABLE',
    },
    careRequest: b.care
      ? {
          category: b.care.category,
          consent: {
            hasExplicitConsent: b.care.consent?.status === 'GRANTED',
            recordedAt: b.care.consent?.recordedAt,
            consentScope: b.care.consent?.scope?.join(', '),
            consentVersion: b.care.consent?.version,
            customerName: b.customer.name,
            dataAllowlistConfirmed: b.care.consent?.status === 'GRANTED',
          },
          preferredSpecialty: b.care.serviceName,
          selectedProviderId: b.care.providerId,
          selectedProviderName: b.care.providerName,
          clinicianName: b.care.clinicianName,
          clinicianType: b.care.clinicianType,
          visitHours: b.care.visitHours,
          status: careStatus(b),
          visitDate: b.care.visitDate,
          visitSlot: b.care.visitSlot,
          customerVisibleSummary: b.care.customerVisibleSummary,
        }
      : undefined,
    cancellationReason: b.cancellationReason,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    // Present on bookings that came from the shared contract.
    ...({ sharedContract: true } as object),
  } as CustomerCareBooking;
}

// ---------------------------------------------------------------------------
// Operations -> canonical
// ---------------------------------------------------------------------------

const toAfQuote = (q: Quote): AfQuote => {
  // The contract keeps money in whole rupees.
  const sum = (category: string) =>
    Math.round(q.lineItems.filter((li) => li.category === category).reduce((acc, li) => acc + li.amount, 0)) || undefined;
  return {
    id: q.id,
    version: q.version,
    status: q.status,
    tier: q.ambulanceType as AfTier,
    distanceKm: q.distanceKm,
    baseFare: sum('BASE_FARE'),
    distanceFare: sum('DISTANCE'),
    equipmentFare: (sum('EQUIPMENT') ?? 0) + (sum('STAFF') ?? 0) || undefined,
    subtotal: Math.round(q.subtotal),
    taxPercent: q.taxPercent,
    taxAmount: Math.round(q.taxAmount),
    total: Math.round(q.total),
    currency: 'INR',
    validUntil: q.expiresAt,
    sentAt: q.sentAt,
    decision: q.decision === 'QUESTION' ? undefined : q.decision,
    decisionAt: q.decisionAt,
    rejectionReason: q.rejectionReason,
  };
};

const toAfAllocation = (a: AmbulanceAllocation, resource?: AmbulanceFleetResource): AfAllocation => {
  const vehicle = apiDirectory().vehicles?.find((v) => v.id === a.vehicleId);
  return {
    id: a.id,
    vehicleId: a.vehicleId,
    vehicleNumber: a.vehicleNumber,
    vehicleName: vehicle?.name ?? `${a.tier} ambulance`,
    tier: a.tier as AfTier,
    driverId: a.driverId,
    driverName: a.driverName,
    driverPhone: a.driverPhone,
    crewName: a.paramedicName ?? resource?.paramedicName,
    allocatedAt: a.allocatedAt,
    allocatedBy: a.allocatedBy,
  };
};

/** Statuses only the Driver or the Customer may set; Operations never overwrites them. */
const FIELD_OWNED: AfStatus[] = [
  'CUSTOMER_ACCEPTED', 'CUSTOMER_REJECTED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP',
  'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION', 'COMPLETED', 'CARE_SCHEDULED',
];

/** A phone booking as the af.booking/v1 contract expects it (the server assigns id and reference). */
export function intakeToAf(p: TelephoneIntakePayload) {
  const care = p.serviceType === 'HOME_SERVICE' || p.serviceType === 'REHABILITATION';
  const tier: AfBooking['requestedTier'] = p.ventilatorRequired ? 'ICU' : p.serviceType === 'ALS' ? 'ALS'
    : p.serviceType === 'PEDIATRIC' ? 'NEONATAL' : p.serviceType === 'BLS' ? 'BLS' : 'UNSURE';
  const urgent = p.oxygenRequired || p.ventilatorRequired;
  return {
    serviceLine: (p.serviceType === 'HOME_SERVICE' ? 'HOME_CARE' : p.serviceType === 'REHABILITATION' ? 'REHABILITATION' : 'TRANSPORT') as AfBooking['serviceLine'],
    serviceType: (p.serviceType === 'MORTUARY' ? 'MORTUARY' : p.serviceType === 'PEDIATRIC' ? 'PEDIATRIC'
      : p.serviceType === 'HOME_SERVICE' ? 'HOME_CARE' : p.serviceType === 'REHABILITATION' ? 'REHABILITATION' : 'ROAD') as AfBooking['serviceType'],
    status: (p.serviceType === 'HOME_SERVICE' ? 'CARE_OFFERED' : care ? 'CARE_COORDINATION_PENDING' : 'NEW') as AfStatus,
    care: care ? {
      category: (p.serviceType === 'HOME_SERVICE' ? 'HOME_SERVICE' : 'REHABILITATION') as 'HOME_SERVICE' | 'REHABILITATION',
      serviceName: p.conditionSummary || (p.serviceType === 'HOME_SERVICE' ? 'Home care' : 'Rehabilitation'),
      routing: (p.serviceType === 'HOME_SERVICE' ? 'PROVIDER_POOL' : 'CENTRE_DIRECT') as 'PROVIDER_POOL' | 'CENTRE_DIRECT',
      providerResponse: 'PENDING' as const,
    } : undefined,
    requestedTier: tier,
    priority: (urgent ? 'CRITICAL' : 'HIGH') as AfBooking['priority'],
    isUrgent: urgent,
    scheduledAt: p.isImmediate ? undefined : p.scheduledTime,
    intakeSource: 'TELEPHONE_INTAKE' as const,
    customer: { name: p.callerName, phone: p.callerPhone, relationship: p.relationship },
    caller: { name: p.callerName, phone: p.callerPhone, relationship: p.relationship },
    patient: {
      name: p.patientName, age: p.patientAge, gender: p.patientGender, relationshipToCustomer: p.relationship,
      conditionSummary: p.conditionSummary, mobility: 'UNKNOWN' as const, consciousState: 'Unknown' as const,
      breathingDifficulty: urgent,
    },
    pickup: { address: p.pickupAddress, city: p.pickupCity, contactPhone: p.callerPhone },
    destination: p.destinationHospital ? { name: p.destinationHospital, address: p.destinationHospital, city: p.destinationCity } : undefined,
    support: { oxygenRequired: p.oxygenRequired, ventilatorRequired: p.ventilatorRequired, doctorRequired: p.doctorRequired, paramedicRequired: true },
  };
}

// ---------------------------------------------------------------------------
// Directory fleet -> Operations fleet
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Repository wiring
// ---------------------------------------------------------------------------

interface RepoInternals {
  bookings: CustomerCareBooking[];
  quotes: Quote[];
  allocations: Record<string, AmbulanceAllocation>;
  fleetResources: AmbulanceFleetResource[];
  exceptions: UnifiedException[];
  timeline: Record<string, LifecycleEvent[]>;
}

const seenRevision = new Map<string, number>();

const fromAfAllocation = (af: AfBooking, a: AfAllocation): AmbulanceAllocation => ({
  id: a.id,
  bookingId: af.id,
  bookingReference: af.reference,
  vehicleId: a.vehicleId,
  vehicleNumber: a.vehicleNumber,
  tier: a.tier as AmbulanceAllocation['tier'],
  driverId: a.driverId,
  driverName: a.driverName,
  driverPhone: a.driverPhone ?? '',
  paramedicName: a.crewName,
  status: a.driverResponse === 'ACCEPTED' ? 'DISPATCHED' : 'ASSIGNED',
  allocatedAt: a.allocatedAt,
  allocatedBy: a.allocatedBy,
  driverAcceptedAt: a.driverResponse === 'ACCEPTED' ? a.driverResponseAt : undefined,
});

/**
 * The server holds the only real allocation. An Operations copy that the server never accepted (for example
 * one saved before the server refused it) is dropped; one made elsewhere is picked up.
 */
function healAllocation(repo: RepoInternals, existing: CustomerCareBooking, af: AfBooking) {
  const local = repo.allocations[af.id];
  const server = af.allocation;
  if (local && !server) {
    if (af.status === 'ALLOCATED' || af.status === 'DRIVER_ASSIGNED') return; // just sent, answer on its way
    delete repo.allocations[af.id];
    existing.allocation = undefined;
    existing.status = af.status as BookingStatus;
    return;
  }
  if (server && (!local || local.vehicleId !== server.vehicleId || local.driverId !== server.driverId || !local.driverId)) {
    repo.allocations[af.id] = { ...fromAfAllocation(af, server), notes: local?.notes };
    existing.allocation = repo.allocations[af.id];
  }
}

/**
 * Allocates on the server and waits: refused allocations (no driver, driver offline, not a supervisor...)
 * throw the server's reason, and nothing is kept on the Operations side.
 */
export async function sendAllocation(allocation: AmbulanceAllocation, resource: AmbulanceFleetResource | undefined,
  actorName: string, note?: string): Promise<AfBooking> {
  const next = toAfAllocation(allocation, resource);
  const saved = await updateBusBookingNow(
    allocation.bookingId,
    (b) => {
      b.status = 'ALLOCATED';
      b.allocation = next;
    },
    { type: 'ALLOCATED', actorRole: 'OPERATOR', actorId: actorName, ...(note ? { note } : {}) }
  );
  seenRevision.set(saved.id, saved.revision);
  return saved;
}

/** Pull: new customer bookings and customer / driver / provider changes. */
export function syncShared(repoAny: unknown) {
  const repo = repoAny as RepoInternals;
  for (const af of readBus()) {
    const existing = repo.bookings.find((b) => b.id === af.id);
    if (!existing) {
      repo.bookings.unshift(afToOpsBooking(af));
      seenRevision.set(af.id, af.revision);
      continue;
    }
    healAllocation(repo, existing, af);
    if ((seenRevision.get(af.id) ?? 0) >= af.revision) continue;
    seenRevision.set(af.id, af.revision);

    existing.status = af.status as BookingStatus;
    existing.updatedAt = af.updatedAt;
    Object.assign(existing, healOpsBooking(existing, afToOpsBooking(af)));
    existing.cancellationReason = af.cancellationReason ?? existing.cancellationReason;

    // Customer quote decision
    if (af.quote?.decision) {
      const quote = repo.quotes.find((q) => q.bookingId === af.id && sameQuote(q, af.quote));
      if (quote) {
        quote.status = af.quote.decision === 'ACCEPTED' ? 'ACCEPTED' : 'REJECTED';
        quote.decision = af.quote.decision;
        quote.decisionAt = af.quote.decisionAt;
        quote.rejectionReason = af.quote.rejectionReason;
      }
      if (af.quote.decision === 'REJECTED') existing.customerRejectionReason = af.quote.rejectionReason;
      existing.quoteSummary = { ...existing.quoteSummary, status: quote?.status ?? existing.quoteSummary?.status };
    }

    // Driver response and trip progress
    const allocation = repo.allocations[af.id];
    if (allocation) {
      if (!af.allocation) {
        // Driver declined: Operations must allocate again.
        allocation.status = 'CANCELLED';
        allocation.notes = 'Driver declined the assignment.';
        delete repo.allocations[af.id];
        existing.allocation = undefined;
        const resource = repo.fleetResources.find((r) => r.id === allocation.vehicleId);
        if (resource) resource.currentStatus = 'AVAILABLE';
      } else {
        if (af.allocation.driverResponse === 'ACCEPTED') allocation.driverAcceptedAt = af.allocation.driverResponseAt;
        const stage = af.trip?.stage;
        const at = af.updatedAt;
        if (stage === 'EN_ROUTE_PICKUP' && !allocation.pickupStartedAt) allocation.pickupStartedAt = at;
        if ((stage === 'PATIENT_ON_BOARD' || stage === 'IN_TRANSIT') && !allocation.patientBoardedAt) allocation.patientBoardedAt = at;
        if ((stage === 'ARRIVED_DESTINATION' || stage === 'HANDOVER_COMPLETE') && !allocation.destinationReachedAt) allocation.destinationReachedAt = at;
        allocation.status = af.allocation.driverResponse === 'ACCEPTED' ? 'DISPATCHED' : 'ASSIGNED';
        existing.allocation = allocation;
        if (af.status === 'COMPLETED') {
          existing.completionDetails = {
            completedAt: af.updatedAt,
            ambulanceNumber: allocation.vehicleNumber,
            crewName: allocation.paramedicName,
            billedAmount: af.quote?.total,
            paymentStatus: af.events.some((e) => e.type === 'PAYMENT_CONFIRMED') ? 'PAID' : 'DUE',
          };
          const resource = repo.fleetResources.find((r) => r.id === allocation.vehicleId);
          if (resource) resource.currentStatus = 'AVAILABLE';
        }
      }
    }

    // Provider response
    if (af.care && existing.careRequest) {
      existing.careRequest.status = careStatus(af);
      existing.careRequest.selectedProviderId = af.care.providerId;
      existing.careRequest.selectedProviderName = af.care.providerName;
      existing.careRequest.clinicianName = af.care.clinicianName;
      existing.careRequest.clinicianType = af.care.clinicianType;
      existing.careRequest.visitHours = af.care.visitHours;
      existing.careRequest.visitSlot = af.care.visitSlot ?? existing.careRequest.visitSlot;
    }

    // A customer's cancellation request is raised into the exceptions queue by the server (one per booking).
  }
}

/** Push: Operations' changes on shared bookings. */
export function publishShared(repoAny: unknown, actorName = 'Operations') {
  const repo = repoAny as RepoInternals;
  for (const booking of repo.bookings) {
    const af = busBooking(booking.id);
    if (!af) continue;

    // Operations must not invent the driver's acceptance: an allocation on a
    // shared booking waits for the Driver app.
    const allocation = repo.allocations[booking.id];
    if (booking.status === 'DRIVER_ASSIGNED' && allocation && af.allocation?.driverResponse !== 'ACCEPTED') {
      booking.status = 'ALLOCATED';
      allocation.driverAcceptedAt = undefined;
    }

    const opsStatus = (booking.status === 'VERIFIED' ? 'READY_FOR_QUOTE' : booking.status) as AfStatus;
    const quote = booking.quoteSummary?.activeQuoteId
      ? repo.quotes.find((q) => q.id === booking.quoteSummary!.activeQuoteId)
      : undefined;
    const nextQuote = quote && quote.status !== 'DRAFT' ? toAfQuote(quote) : undefined;
    // ALLOCATED is only ever sent together with its allocation, by sendAllocation.
    const statusChanged = opsStatus !== af.status && !FIELD_OWNED.includes(opsStatus) && opsStatus !== 'ALLOCATED';
    const sameAsServer = nextQuote ? sameQuote(nextQuote, af.quote) : false;
    // A quote the customer has answered is final: Operations never overwrites the decision.
    const quoteChanged = nextQuote && !(sameAsServer && af.quote?.decision)
      && (!sameAsServer || af.quote?.status !== nextQuote.status || af.quote?.total !== nextQuote.total);
    if (!statusChanged && !quoteChanged) continue;

    const updated = updateBusBooking(
      booking.id,
      (b) => {
        if (statusChanged) b.status = opsStatus;
        if (quoteChanged) {
          b.quote = { ...nextQuote!, ...(sameAsServer ? { id: af.quote!.id } : {}),
            decision: sameAsServer ? af.quote?.decision : undefined };
          b.confirmedTier = nextQuote!.tier;
        }
        if (opsStatus === 'CANCELLED') b.cancellationReason = booking.cancellationReason ?? b.cancellationReason;
      },
      {
        type: quoteChanged ? 'QUOTE_SENT' : `STATUS_${opsStatus}`,
        actorRole: 'OPERATOR',
        actorId: actorName,
      }
    );
    if (updated) seenRevision.set(updated.id, updated.revision);
  }
}

/** Live trip state from the Driver app for the Active Trips page. */
export function patchActiveTrips(trips: ActiveTrip[]): ActiveTrip[] {
  const bus = new Map(readBus().map((b) => [b.id, b]));
  return trips
    .map((trip) => {
      const af = bus.get(trip.bookingId);
      if (!af?.trip) return trip;
      if (af.status === 'COMPLETED' || af.status === 'CANCELLED') return null;
      const stage = af.trip.stage;
      const tripStatus: ActiveTrip['tripStatus'] =
        stage === 'AT_PICKUP' ? 'AT_PICKUP'
          : stage === 'EN_ROUTE_PICKUP' ? 'EN_ROUTE_PICKUP'
            : stage === 'PATIENT_ON_BOARD' || stage === 'IN_TRANSIT' ? 'PATIENT_ON_BOARD'
              : stage === 'ARRIVED_DESTINATION' || stage === 'HANDOVER_COMPLETE' ? 'ARRIVED_DESTINATION'
                : 'DISPATCHED';
      const loc = af.trip.lastLocation;
      return {
        ...trip,
        tripStatus,
        currentLocationName: loc ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}${loc.source === 'DEVICE' ? '' : ' (simulated)'}` : trip.currentLocationName,
        etaMinutes: af.trip.etaMinutes ?? trip.etaMinutes,
        lastTelemetryUpdate: loc?.observedAt ?? trip.lastTelemetryUpdate,
      };
    })
    .filter((trip): trip is ActiveTrip => trip !== null);
}

const REVIEW_TAGS: Record<string, string> = {
  ON_TIME: 'On time', SAFE_DRIVING: 'Safe driving', CARING_CREW: 'Caring crew', CLEAN_AMBULANCE: 'Clean ambulance',
  GOOD_COMMUNICATION: 'Kept us informed', KNEW_THE_ROUTE: 'Knew the route', LATE: 'Arrived late',
  ROUGH_DRIVING: 'Rough driving', RUDE_OR_UNHELPFUL: 'Rude or unhelpful', UNCLEAN_AMBULANCE: 'Ambulance not clean',
  POOR_COMMUNICATION: 'Poor communication',
};

/** "Customer rated Liam Scott 4/5: On time, Caring crew. "Calm and quick."" */
export function describeReview(af: AfBooking): string {
  const r = af.review!;
  const who = af.allocation?.driverName ?? 'the driver';
  const tags = (r.tags ?? []).map((t) => REVIEW_TAGS[t] ?? t).join(', ');
  return `Customer rated ${who} ${r.rating}/5${tags ? `: ${tags}` : ''}.${r.comment ? ` "${r.comment}"` : ''}${r.hidden ? ' (hidden from the driver)' : ''}`;
}

/** Shared-contract events (customer, driver, provider) in the booking history. */
export function sharedHistory(bookingId: string): LifecycleEvent[] {
  const af = busBooking(bookingId);
  if (!af) return [];
  return af.events.map((e, i) => ({
    id: `${bookingId}-bus-${i}`,
    bookingId,
    timestamp: e.at,
    stage: e.type.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()),
    actor: e.actorId ?? e.actorRole,
    actorRole: e.actorRole,
    description: e.type === 'TRIP_REVIEWED' && af.review ? describeReview(af) : e.note ?? e.type,
  }));
}

interface Hydratable {
  hydrate(recordsVersion: number, serverVersion: number): boolean;
}

/** Brings the repository up to date with the server before it answers. */
async function syncFromServer(repo: object) {
  await Promise.all([busReady(), loadOpsRecords(), loadOpsServer()]);
  if ((repo as Hydratable).hydrate?.(opsRecordsVersion(), opsServerVersion())) seenRevision.clear();
  syncShared(repo);
}

const WRITES = new Set(['updateBookingStatus', 'verifyBooking', 'saveQuoteDraft', 'sendQuote', 'reviseQuote', 'markReadyForQuote',
  'returnToVerification', 'allocateAmbulance', 'reassignAmbulance', 'escalateBooking', 'cancelBooking', 'offerCareToProvider',
  'recordCareProviderReplacementDecision', 'resolveException', 'saveCallLog', 'approveQuoteDiscount', 'sendQuoteReminder',
  'markFleetAlternativeReadyForAllocation', 'markFleetAlternativeCancellationPending', 'cancelFleetAlternativeCase',
  'prepareFleetAlternativeOffer', 'recordFleetAlternativeCall', 'escalateFleetAvailabilityCase', 'startFleetAlternativeSelection',
  'reportFleetUnavailability', 'createTelephoneIntake', 'createBookingFromChat', 'convertDraftToBooking']);

/** One change at a time, so a refused one never drops records that belong to another. */
let lastWrite: Promise<unknown> = Promise.resolve();

/**
 * Runs a change and resolves only when the database holds it: the booking goes first, then Operations' own
 * records. When the server refuses, its reason is thrown and the screen goes back to what the server holds.
 */
async function saved<T>(repo: object, change: () => Promise<T>): Promise<T> {
  const before = lastWrite;
  let finished!: () => void;
  lastWrite = new Promise<void>((resolve) => { finished = resolve; });
  await before;
  const release = holdOpsRecords();
  try {
    await syncFromServer(repo);
    const result = await change();
    publishShared(repo);
    await confirmBusUpdates();
    await release(true);
    await confirmOpsRecords();
    return result;
  } catch (error) {
    await release(false);
    throw error;
  } finally {
    finished();
  }
}

/**
 * Wraps every public async method of a repository: each call first syncs with the server
 * (bookings, Operations records, fleet, rate card); writes then publish booking changes.
 */
export function connectRepositoryToBus<T extends object>(repo: T): T {
  const target = repo as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const proto = Object.getPrototypeOf(repo) as Record<string, unknown>;
  for (const name of Object.getOwnPropertyNames(proto)) {
    const fn = proto[name];
    if (name === 'constructor' || typeof fn !== 'function' || fn.constructor.name !== 'AsyncFunction') continue;
    const original = (fn as (...args: unknown[]) => Promise<unknown>).bind(repo);
    target[name] = async (...args: unknown[]) => {
      if (WRITES.has(name)) return saved(repo, () => original(...args));
      await syncFromServer(repo);
      const result = await original(...args);
      if (name === 'getActiveTrips') return patchActiveTrips(result as ActiveTrip[]);
      if (name === 'getBookingHistory') {
        return [...(result as LifecycleEvent[]), ...sharedHistory(args[0] as string)]
          .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      }
      return result;
    };
  }
  return repo;
}
