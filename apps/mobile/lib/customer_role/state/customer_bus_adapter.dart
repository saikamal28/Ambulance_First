// Maps the Customer app's own models to and from the canonical contract.
// See docs/FIELD_MAPPING.md, section "Customer".

import '../../shared/af_contract.dart';
import '../models/booking.dart';

const _serviceType = <ServiceId, String>{
  ServiceId.road: 'ROAD',
  ServiceId.air: 'AIR',
  ServiceId.train: 'TRAIN',
  ServiceId.pediatric: 'PEDIATRIC',
  ServiceId.deadbody: 'MORTUARY',
  ServiceId.home: 'HOME_CARE',
  ServiceId.rehab: 'REHABILITATION',
};

const _tier = <CapabilityRequested, String>{
  CapabilityRequested.bls: 'BLS',
  CapabilityRequested.als: 'ALS',
  CapabilityRequested.icu: 'ICU',
  CapabilityRequested.nicu: 'NEONATAL',
  CapabilityRequested.unsure: 'UNSURE',
};

String afServiceTypeFor(ServiceId id) => _serviceType[id]!;

String afServiceLineFor(ServiceId id) => switch (id) {
      ServiceId.home => 'HOME_CARE',
      ServiceId.rehab => 'REHABILITATION',
      _ => 'TRANSPORT',
    };

String afTierFor(CapabilityRequested c) => _tier[c]!;

CapabilityRequested? capabilityFromAfTier(String? tier) => switch (tier) {
      'BLS' || 'BASIC' => CapabilityRequested.bls,
      'ALS' => CapabilityRequested.als,
      'ICU' || 'VENTILATOR' => CapabilityRequested.icu,
      'NEONATAL' => CapabilityRequested.nicu,
      _ => null,
    };

/// "68 Years", "68", "68 yrs" -> 68. Operations and Driver need a number.
int parseAge(String raw) => int.tryParse(RegExp(r'\d+').firstMatch(raw)?.group(0) ?? '') ?? 0;

String normalizeGender(String raw) {
  final g = raw.trim().toLowerCase();
  if (g.startsWith('m')) return 'Male';
  if (g.startsWith('f')) return 'Female';
  return 'Other';
}

/// Free-text mobility answer -> the Operations / Driver mobility enum.
String normalizeMobility(String? raw) {
  final m = (raw ?? '').toLowerCase();
  if (m.contains('stretcher')) return 'Stretcher Required';
  if (m.contains('bed')) return 'Bedridden';
  if (m.contains('wheel')) return 'Wheelchair';
  if (m.contains('walk')) return 'Walking';
  return 'UNKNOWN';
}

/// Splits "+91 98765 43210 (Ashok - Son)" into phone and label.
({String phone, String label}) splitContact(String raw) {
  final m = RegExp(r'^\s*([+\d][\d\s-]{6,})\s*(?:\((.*)\))?').firstMatch(raw);
  if (m == null) return (phone: raw.trim(), label: '');
  return (phone: m.group(1)!.trim(), label: (m.group(2) ?? '').trim());
}

/// Canonical status -> what the customer sees.
BookingStatus customerStatusFor(AfBooking b) {
  final stage = b.trip?.stage;
  // Asked to cancel, waiting for Operations to confirm (they cancel the booking or keep it).
  if ((b.cancellationReason ?? '').trim().isNotEmpty &&
      b.status != AfStatus.cancelled && b.status != AfStatus.completed && b.status != AfStatus.careCompleted) {
    return BookingStatus.cancellationPending;
  }
  switch (b.status) {
    case AfStatus.newRequest:
    case AfStatus.contactPending:
    case AfStatus.contacted:
    case AfStatus.customerRejected:
    case AfStatus.expired:
      return BookingStatus.pendingReview;
    case AfStatus.verificationPending:
    case AfStatus.readyForQuote:
    case AfStatus.quoteDraft:
    case AfStatus.escalated:
    case AfStatus.careCoordinationPending:
      return BookingStatus.inReview;
    case AfStatus.quoteSent:
      return BookingStatus.quoteReady;
    case AfStatus.customerAccepted:
    case AfStatus.allocationPending:
      return BookingStatus.quoteAccepted;
    case AfStatus.allocated:
    case AfStatus.driverAssigned:
    case AfStatus.careScheduled:
      return BookingStatus.scheduled;
    case AfStatus.careOffered:
      return BookingStatus.awaitingAcceptance;
    case AfStatus.enRoutePickup:
      return stage == AfTripStage.atPickup ? BookingStatus.arrived : BookingStatus.enRoute;
    case AfStatus.patientOnBoard:
      return stage == AfTripStage.inTransit ? BookingStatus.inTransit : BookingStatus.pickedUp;
    case AfStatus.arrivedDestination:
      return BookingStatus.inTransit;
    case AfStatus.careVisitInProgress:
      return BookingStatus.enRoute;
    case AfStatus.completed:
    case AfStatus.careCompleted:
      return BookingStatus.completed;
    case AfStatus.cancelled:
      return BookingStatus.cancelled;
    case AfStatus.careException:
      return BookingStatus.inReview;
    default:
      return BookingStatus.inReview;
  }
}

String _two(int n) => n.toString().padLeft(2, '0');

String friendlyTime(String? iso) {
  if (iso == null || iso.isEmpty) return '';
  final t = DateTime.tryParse(iso)?.toLocal();
  if (t == null) return iso;
  final h = t.hour % 12 == 0 ? 12 : t.hour % 12;
  return '${t.day}/${_two(t.month)} $h:${_two(t.minute)} ${t.hour < 12 ? 'AM' : 'PM'}';
}

LocationInfo _location(AfPlace p) => LocationInfo(
      address: p.name != null && !p.address.startsWith(p.name!) ? '${p.name}, ${p.address}' : p.address,
      city: p.city,
      pincode: p.pincode ?? '',
      landmark: p.landmark,
      lat: p.lat,
      lng: p.lng,
    );

/// Canonical booking -> the Customer app's BookingData, so every existing
/// customer screen (bookings list, detail, quote, tracker) shows shared data.
BookingData bookingDataFromAf(AfBooking b) {
  final serviceId = _serviceType.entries
      .firstWhere((e) => e.value == b.serviceType, orElse: () => const MapEntry(ServiceId.road, 'ROAD'))
      .key;
  final requested = CapabilityRequested.values.firstWhere(
    (c) => _tier[c] == b.requestedTier,
    orElse: () => CapabilityRequested.unsure,
  );
  final q = b.quote;
  final a = b.allocation;
  final care = b.care;
  return BookingData(
    id: b.id,
    reference: b.reference,
    createdAt: friendlyTime(b.createdAt),
    lastUpdated: friendlyTime(b.updatedAt),
    serviceType: serviceId,
    serviceName: care?.serviceName ?? serviceId.displayName,
    capabilityRequested: requested,
    confirmedTier: capabilityFromAfTier(b.confirmedTier ?? q?.tier),
    oxygenThroughout: b.support.oxygenRequired,
    oxygenMethod: OxygenMethod.values.where((m) => m.name.toUpperCase() == b.support.oxygenMethod).firstOrNull,
    selectedCapability: requested.displayName,
    isUrgent: b.isUrgent,
    scheduledTime: b.scheduledAt ?? care?.visitSlot,
    status: customerStatusFor(b),
    patient: PatientInfo(
      name: b.patient.name,
      age: b.patient.age > 0 ? '${b.patient.age} Years' : '',
      gender: b.patient.gender,
      relationship: b.patient.relationshipToCustomer,
      medicalNeeds: b.patient.conditionSummary,
      emergencyContact: b.caller == null ? '' : '${b.caller!.phone} (${b.caller!.name})',
    ),
    pickup: _location(b.pickup),
    destination: b.destination == null
        ? LocationInfo(address: care?.rehabCentreName ?? 'Home Visit', city: b.pickup.city, pincode: b.pickup.pincode ?? '')
        : _location(b.destination!),
    quote: q == null
        ? null
        : BookingQuoteSummary(
            revision: 'v${q.version}',
            validUntil: friendlyTime(q.validUntil),
            baseFare: q.baseFare ?? q.subtotal,
            distanceKm: q.distanceKm?.round(),
            distanceFare: q.distanceFare,
            equipmentFare: q.equipmentFare,
            subtotal: q.subtotal,
            tax: q.taxAmount,
            total: q.total,
          ),
    assignment: a == null
        ? null
        : DriverAssignment(
            driverName: a.driverName,
            driverRating: a.driverRating ?? 0,
            completedTrips: a.driverCompletedTrips,
            vehiclePlate: a.vehicleNumber,
            supportType: a.tier,
            etaMinutes: b.trip?.etaMinutes ?? 0,
            lastUpdated: friendlyTime(b.trip?.lastObservedAt ?? b.updatedAt),
            accepted: a.driverResponse == 'ACCEPTED',
          ),
    provider: care?.providerId == null
        ? null
        : BookingProviderSummary(
            id: care!.providerId!,
            // The doctor or nurse by name when the server knows them, else the provider organisation.
            name: care.clinicianName ?? care.providerName ?? '',
            providerType: ProviderType.independentClinician,
            category: ProviderCategory.doctorVisit,
            phone: '',
            area: b.pickup.city,
            city: b.pickup.city,
            homeVisits: true,
          ),
    rehabCenter: (care?.rehabCentreName ?? '').isEmpty
        ? null
        : BookingRehabCenterSummary(id: care!.rehabCentreId ?? '', name: care.rehabCentreName!, area: '', phone: ''),
    consent: _consent(care),
    careVisit: _visit(b),
  );
}

ConsentRecord? _consent(AfCare? care) {
  final status = switch (care?.consentStatus) {
    'REQUESTED' => ConsentStatus.requested,
    'GRANTED' => ConsentStatus.granted,
    'DECLINED' => ConsentStatus.declined,
    _ => null,
  };
  if (care == null || status == null) return null;
  return ConsentRecord(
    status: status,
    version: care.consentVersion ?? 'v1.0-2026',
    updatedAt: friendlyTime(care.consentRecordedAt),
    providerId: care.providerId,
    providerName: care.providerName,
    purpose: 'To coordinate clinical home services with the verified provider.',
    dataScope: care.consentScope,
  );
}

/// The visit a provider accepted, for the "Clinician Visit Details" screen.
CareVisitInfo? _visit(AfBooking b) {
  final care = b.care;
  final status = switch (b.status) {
    AfStatus.careScheduled => CareVisitStatus.scheduled,
    AfStatus.careVisitInProgress => CareVisitStatus.inProgress,
    AfStatus.careCompleted => CareVisitStatus.completed,
    _ => null,
  };
  if (care == null || status == null) return null;
  return CareVisitInfo(
    id: b.id,
    providerId: care.providerId ?? '',
    providerName: care.providerName ?? care.rehabCentreName ?? care.clinicianName ?? '',
    providerType: ProviderType.independentClinician,
    clinicianName: care.clinicianName == care.providerName ? null : care.clinicianName,
    status: status,
    scheduledDate: care.visitDate ?? friendlyTime(b.scheduledAt),
    scheduledTimeWindow: care.visitSlot ?? '',
    serviceAddress: b.pickup.address,
    permittedContactPhone: '',
    lastUpdated: friendlyTime(b.updatedAt),
  );
}

/// The canonical quote as the Customer's quote list shows it.
QuoteData? quoteDataFromAf(AfBooking b) {
  final q = b.quote;
  if (q == null) return null;
  final serviceId = _serviceType.entries
      .firstWhere((e) => e.value == b.serviceType, orElse: () => const MapEntry(ServiceId.road, 'ROAD'))
      .key;
  return QuoteData(
    id: q.id,
    bookingRef: b.reference,
    revision: 'v${q.version}',
    serviceTitle: '${serviceId.displayName} (${q.tier})',
    serviceType: serviceId,
    status: switch (q.status) {
      'SENT' => 'pending',
      'ACCEPTED' => 'accepted',
      'REJECTED' => 'declined',
      'EXPIRED' => 'expired',
      _ => 'superseded',
    },
    issuedAt: friendlyTime(q.sentAt),
    validUntil: friendlyTime(q.validUntil),
    baseFare: q.baseFare ?? q.subtotal,
    distanceKm: q.distanceKm?.round(),
    distanceFare: q.distanceFare,
    equipmentFare: q.equipmentFare,
    subtotal: q.subtotal,
    tax: q.taxAmount,
    total: q.total,
    terms: 'Official quote from Ambulance First Operations.',
  );
}
