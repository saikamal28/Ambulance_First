// Canonical booking contract shared by all five Ambulance First frontends.
//
// The TypeScript twin lives in apps/dashboard/src/shared/afContract.ts and the
// JSON Schema in shared/contracts/booking.schema.json. Keep the three in step:
// the backend phase implements exactly this shape as its booking resource.
//
// Rules for this file:
// * Field names are camelCase and identical to the TypeScript twin.
// * Enum values are SCREAMING_SNAKE strings on the wire.
// * Every timestamp is an ISO-8601 UTC string.
// * Each app keeps its own UI models and maps to/from this contract in an
//   adapter; no screen reads this class directly.

/// Lifecycle status. Operations' status list is the canonical one because it
/// is the most complete; the other apps map onto it (see docs/FIELD_MAPPING.md).
class AfStatus {
  static const newRequest = 'NEW';
  static const contactPending = 'CUSTOMER_CARE_CONTACT_PENDING';
  static const contacted = 'CUSTOMER_CARE_CONTACTED';
  static const verificationPending = 'VERIFICATION_PENDING';
  static const readyForQuote = 'READY_FOR_QUOTE';
  static const quoteDraft = 'QUOTE_DRAFT';
  static const quoteSent = 'QUOTE_SENT';
  static const customerAccepted = 'CUSTOMER_ACCEPTED';
  static const customerRejected = 'CUSTOMER_REJECTED';
  static const expired = 'EXPIRED';
  static const allocationPending = 'ALLOCATION_PENDING';
  static const allocated = 'ALLOCATED';
  static const driverAssigned = 'DRIVER_ASSIGNED';
  static const enRoutePickup = 'EN_ROUTE_PICKUP';
  static const patientOnBoard = 'PATIENT_ON_BOARD';
  static const arrivedDestination = 'ARRIVED_DESTINATION';
  static const completed = 'COMPLETED';
  static const cancelled = 'CANCELLED';
  static const escalated = 'ESCALATED';
  static const careCoordinationPending = 'CARE_COORDINATION_PENDING';
  static const careOffered = 'CARE_OFFERED';
  static const careScheduled = 'CARE_SCHEDULED';
  static const careVisitInProgress = 'CARE_VISIT_IN_PROGRESS';
  static const careCompleted = 'CARE_COMPLETED';
  static const careException = 'CARE_EXCEPTION';
}

class AfTripStage {
  static const dispatched = 'DISPATCHED';
  static const enRoutePickup = 'EN_ROUTE_PICKUP';
  static const atPickup = 'AT_PICKUP';
  static const patientOnBoard = 'PATIENT_ON_BOARD';
  static const inTransit = 'IN_TRANSIT';
  static const arrivedDestination = 'ARRIVED_DESTINATION';
  static const handoverComplete = 'HANDOVER_COMPLETE';
}

String _nowIso() => DateTime.now().toUtc().toIso8601String();

T? _opt<T>(Map<String, dynamic> j, String k) => j[k] as T?;
double? _num(Object? v) => v == null ? null : (v as num).toDouble();
Map<String, dynamic>? _map(Object? v) =>
    v == null ? null : Map<String, dynamic>.from(v as Map);
Map<String, dynamic> _dropNulls(Map<String, dynamic> m) =>
    m..removeWhere((_, v) => v == null);

class AfPerson {
  const AfPerson({required this.name, required this.phone, this.email, this.id, this.relationship});
  final String? id;
  final String name;
  final String phone;
  final String? email;
  final String? relationship;

  Map<String, dynamic> toJson() => _dropNulls({
        'id': id,
        'name': name,
        'phone': phone,
        'email': email,
        'relationship': relationship,
      });

  factory AfPerson.fromJson(Map<String, dynamic> j) => AfPerson(
        id: _opt(j, 'id'),
        name: j['name'] as String? ?? '',
        phone: j['phone'] as String? ?? '',
        email: _opt(j, 'email'),
        relationship: _opt(j, 'relationship'),
      );
}

class AfPatient {
  const AfPatient({
    required this.name,
    required this.age,
    required this.gender,
    this.relationshipToCustomer = '',
    this.conditionSummary = '',
    this.mobility = 'UNKNOWN',
    this.consciousState = 'Unknown',
    this.breathingDifficulty = false,
  });

  final String name;
  final int age;
  final String gender; // Male | Female | Other
  final String relationshipToCustomer;
  final String conditionSummary;
  final String mobility; // Walking | Wheelchair | Bedridden | Stretcher Required | UNKNOWN
  final String consciousState; // Alert | Drowsy | Unconscious | Unknown
  final bool breathingDifficulty;

  Map<String, dynamic> toJson() => {
        'name': name,
        'age': age,
        'gender': gender,
        'relationshipToCustomer': relationshipToCustomer,
        'conditionSummary': conditionSummary,
        'mobility': mobility,
        'consciousState': consciousState,
        'breathingDifficulty': breathingDifficulty,
      };

  factory AfPatient.fromJson(Map<String, dynamic> j) => AfPatient(
        name: j['name'] as String? ?? '',
        age: (j['age'] as num?)?.toInt() ?? 0,
        gender: j['gender'] as String? ?? 'Other',
        relationshipToCustomer: j['relationshipToCustomer'] as String? ?? '',
        conditionSummary: j['conditionSummary'] as String? ?? '',
        mobility: j['mobility'] as String? ?? 'UNKNOWN',
        consciousState: j['consciousState'] as String? ?? 'Unknown',
        breathingDifficulty: j['breathingDifficulty'] as bool? ?? false,
      );
}

class AfPlace {
  const AfPlace({
    required this.address,
    required this.city,
    this.name,
    this.pincode,
    this.landmark,
    this.lat,
    this.lng,
    this.contactPhone,
  });

  /// Facility or place name (hospital, clinic, "Home").
  final String? name;
  final String address;
  final String city;
  final String? pincode;
  final String? landmark;
  final double? lat;
  final double? lng;
  final String? contactPhone;

  bool get hasCoordinates => lat != null && lng != null;

  AfPlace copyWith({String? landmark}) => AfPlace(
        name: name,
        address: address,
        city: city,
        pincode: pincode,
        landmark: landmark ?? this.landmark,
        lat: lat,
        lng: lng,
        contactPhone: contactPhone,
      );

  Map<String, dynamic> toJson() => _dropNulls({
        'name': name,
        'address': address,
        'city': city,
        'pincode': pincode,
        'landmark': landmark,
        'lat': lat,
        'lng': lng,
        'contactPhone': contactPhone,
      });

  factory AfPlace.fromJson(Map<String, dynamic> j) => AfPlace(
        name: _opt(j, 'name'),
        address: j['address'] as String? ?? '',
        city: j['city'] as String? ?? '',
        pincode: _opt(j, 'pincode'),
        landmark: _opt(j, 'landmark'),
        lat: _num(j['lat']),
        lng: _num(j['lng']),
        contactPhone: _opt(j, 'contactPhone'),
      );
}

class AfSupport {
  const AfSupport({
    this.oxygenRequired = false,
    this.oxygenMethod,
    this.ventilatorRequired = false,
    this.doctorRequired = false,
    this.paramedicRequired = false,
  });
  final bool oxygenRequired;
  final String? oxygenMethod; // NASAL | MASK | UNSURE
  final bool ventilatorRequired;
  final bool doctorRequired;
  final bool paramedicRequired;

  Map<String, dynamic> toJson() => _dropNulls({
        'oxygenRequired': oxygenRequired,
        'oxygenMethod': oxygenMethod,
        'ventilatorRequired': ventilatorRequired,
        'doctorRequired': doctorRequired,
        'paramedicRequired': paramedicRequired,
      });

  factory AfSupport.fromJson(Map<String, dynamic> j) => AfSupport(
        oxygenRequired: j['oxygenRequired'] as bool? ?? false,
        oxygenMethod: _opt(j, 'oxygenMethod'),
        ventilatorRequired: j['ventilatorRequired'] as bool? ?? false,
        doctorRequired: j['doctorRequired'] as bool? ?? false,
        paramedicRequired: j['paramedicRequired'] as bool? ?? false,
      );
}

/// Commercial quote. Amounts are whole rupees (INR).
class AfQuote {
  const AfQuote({
    required this.id,
    required this.version,
    required this.status,
    required this.tier,
    required this.subtotal,
    required this.taxPercent,
    required this.taxAmount,
    required this.total,
    required this.validUntil,
    this.distanceKm,
    this.baseFare,
    this.distanceFare,
    this.equipmentFare,
    this.sentAt,
    this.decision,
    this.decisionAt,
    this.rejectionReason,
  });
  final String id;
  final int version;
  final String status; // DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED | SUPERSEDED | WITHDRAWN
  final String tier; // BASIC | BLS | ALS | ICU | VENTILATOR | NEONATAL
  final double? distanceKm;
  final int? baseFare;
  final int? distanceFare;
  final int? equipmentFare;
  final int subtotal;
  final num taxPercent;
  final int taxAmount;
  final int total;
  final String validUntil;
  final String? sentAt;
  final String? decision; // ACCEPTED | REJECTED
  final String? decisionAt;
  final String? rejectionReason;

  AfQuote copyWith({String? status, String? decision, String? decisionAt, String? rejectionReason}) => AfQuote(
        id: id,
        version: version,
        status: status ?? this.status,
        tier: tier,
        distanceKm: distanceKm,
        baseFare: baseFare,
        distanceFare: distanceFare,
        equipmentFare: equipmentFare,
        subtotal: subtotal,
        taxPercent: taxPercent,
        taxAmount: taxAmount,
        total: total,
        validUntil: validUntil,
        sentAt: sentAt,
        decision: decision ?? this.decision,
        decisionAt: decisionAt ?? this.decisionAt,
        rejectionReason: rejectionReason ?? this.rejectionReason,
      );

  Map<String, dynamic> toJson() => _dropNulls({
        'id': id,
        'version': version,
        'status': status,
        'tier': tier,
        'distanceKm': distanceKm,
        'baseFare': baseFare,
        'distanceFare': distanceFare,
        'equipmentFare': equipmentFare,
        'subtotal': subtotal,
        'taxPercent': taxPercent,
        'taxAmount': taxAmount,
        'total': total,
        'currency': 'INR',
        'validUntil': validUntil,
        'sentAt': sentAt,
        'decision': decision,
        'decisionAt': decisionAt,
        'rejectionReason': rejectionReason,
      });

  factory AfQuote.fromJson(Map<String, dynamic> j) => AfQuote(
        id: j['id'] as String,
        version: (j['version'] as num?)?.toInt() ?? 1,
        status: j['status'] as String? ?? 'SENT',
        tier: j['tier'] as String? ?? 'BLS',
        distanceKm: _num(j['distanceKm']),
        baseFare: (j['baseFare'] as num?)?.toInt(),
        distanceFare: (j['distanceFare'] as num?)?.toInt(),
        equipmentFare: (j['equipmentFare'] as num?)?.toInt(),
        subtotal: (j['subtotal'] as num?)?.toInt() ?? 0,
        taxPercent: j['taxPercent'] as num? ?? 0,
        taxAmount: (j['taxAmount'] as num?)?.toInt() ?? 0,
        total: (j['total'] as num?)?.toInt() ?? 0,
        validUntil: j['validUntil'] as String? ?? '',
        sentAt: _opt(j, 'sentAt'),
        decision: _opt(j, 'decision'),
        decisionAt: _opt(j, 'decisionAt'),
        rejectionReason: _opt(j, 'rejectionReason'),
      );
}

/// Vehicle + crew allocation made by Operations, answered by the Driver.
class AfAllocation {
  const AfAllocation({
    required this.id,
    required this.vehicleId,
    required this.vehicleNumber,
    required this.tier,
    required this.driverId,
    required this.driverName,
    required this.allocatedAt,
    required this.allocatedBy,
    this.vehicleName,
    this.driverPhone,
    this.crewName,
    this.driverResponse,
    this.driverResponseAt,
    this.driverRating,
    this.driverRatingCount,
    this.driverCompletedTrips,
  });
  final String id;
  final String vehicleId;
  final String vehicleNumber;
  final String? vehicleName;
  final String tier;
  final String driverId;
  final String driverName;
  final String? driverPhone;
  final String? crewName;
  final String allocatedAt;
  final String allocatedBy;
  final String? driverResponse; // ACCEPTED | DECLINED
  final String? driverResponseAt;
  /// Server: average of customers' ratings of this driver; null until someone rates them.
  final double? driverRating;
  final int? driverRatingCount;
  /// Server: trips this driver has completed; null from a server that does not send it.
  final int? driverCompletedTrips;

  AfAllocation copyWith({String? driverResponse, String? driverResponseAt}) => AfAllocation(
        id: id,
        vehicleId: vehicleId,
        vehicleNumber: vehicleNumber,
        vehicleName: vehicleName,
        tier: tier,
        driverId: driverId,
        driverName: driverName,
        driverPhone: driverPhone,
        crewName: crewName,
        allocatedAt: allocatedAt,
        allocatedBy: allocatedBy,
        driverResponse: driverResponse ?? this.driverResponse,
        driverResponseAt: driverResponseAt ?? this.driverResponseAt,
        driverRating: driverRating,
        driverRatingCount: driverRatingCount,
        driverCompletedTrips: driverCompletedTrips,
      );

  Map<String, dynamic> toJson() => _dropNulls({
        'id': id,
        'vehicleId': vehicleId,
        'vehicleNumber': vehicleNumber,
        'vehicleName': vehicleName,
        'tier': tier,
        'driverId': driverId,
        'driverName': driverName,
        'driverPhone': driverPhone,
        'crewName': crewName,
        'allocatedAt': allocatedAt,
        'allocatedBy': allocatedBy,
        'driverResponse': driverResponse,
        'driverResponseAt': driverResponseAt,
      });

  factory AfAllocation.fromJson(Map<String, dynamic> j) => AfAllocation(
        id: j['id'] as String,
        vehicleId: j['vehicleId'] as String? ?? '',
        vehicleNumber: j['vehicleNumber'] as String? ?? '',
        vehicleName: _opt(j, 'vehicleName'),
        tier: j['tier'] as String? ?? 'BLS',
        driverId: j['driverId'] as String? ?? '',
        driverName: j['driverName'] as String? ?? '',
        driverPhone: _opt(j, 'driverPhone'),
        crewName: _opt(j, 'crewName'),
        allocatedAt: j['allocatedAt'] as String? ?? '',
        allocatedBy: j['allocatedBy'] as String? ?? '',
        driverResponse: _opt(j, 'driverResponse'),
        driverResponseAt: _opt(j, 'driverResponseAt'),
        driverRating: (j['driverRating'] as num?)?.toDouble(),
        driverRatingCount: (j['driverRatingCount'] as num?)?.toInt(),
        driverCompletedTrips: (j['driverCompletedTrips'] as num?)?.toInt(),
      );
}

class AfTrip {
  const AfTrip({
    required this.stage,
    this.etaMinutes,
    this.lastLat,
    this.lastLng,
    this.lastObservedAt,
    this.locationSource,
    this.milestones = const [],
  });
  final String stage;
  final int? etaMinutes;
  final double? lastLat;
  final double? lastLng;
  final String? lastObservedAt;
  final String? locationSource; // DEVICE | SIMULATED
  final List<Map<String, dynamic>> milestones; // {stage, at, note}

  Map<String, dynamic> toJson() => _dropNulls({
        'stage': stage,
        'etaMinutes': etaMinutes,
        'lastLocation': lastLat == null
            ? null
            : _dropNulls({
                'lat': lastLat,
                'lng': lastLng,
                'observedAt': lastObservedAt,
                'source': locationSource,
              }),
        'milestones': milestones,
      });

  factory AfTrip.fromJson(Map<String, dynamic> j) {
    final loc = _map(j['lastLocation']);
    return AfTrip(
      stage: j['stage'] as String? ?? AfTripStage.dispatched,
      etaMinutes: (j['etaMinutes'] as num?)?.toInt(),
      lastLat: _num(loc?['lat']),
      lastLng: _num(loc?['lng']),
      lastObservedAt: loc?['observedAt'] as String?,
      locationSource: loc?['source'] as String?,
      milestones: ((j['milestones'] as List?) ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList(),
    );
  }
}

/// The customer's rating of the driver after a COMPLETED trip (one per booking).
class AfReview {
  AfReview({required this.rating, this.tags = const [], this.comment, String? createdAt, this.hidden = false})
      : createdAt = createdAt ?? _nowIso();
  final int rating; // 1..5
  final List<String> tags; // AfReviewTag values
  final String? comment;
  final String createdAt;
  final bool hidden; // set by Operations; hidden reviews are not shown to the driver

  Map<String, dynamic> toJson() => _dropNulls({
        'rating': rating,
        'tags': tags,
        'comment': (comment == null || comment!.isEmpty) ? null : comment,
        'createdAt': createdAt,
        'hidden': hidden ? true : null,
      });

  factory AfReview.fromJson(Map<String, dynamic> j) => AfReview(
        rating: (j['rating'] as num?)?.toInt() ?? 0,
        tags: ((j['tags'] as List?) ?? const []).map((e) => e.toString()).toList(),
        comment: _opt(j, 'comment'),
        createdAt: _opt(j, 'createdAt'),
        hidden: j['hidden'] == true,
      );
}

/// Review tags, the same list the API accepts. Positive ones are offered for 4-5 stars, the rest for 1-3.
class AfReviewTag {
  static const positive = <String, String>{
    'ON_TIME': 'On time',
    'SAFE_DRIVING': 'Safe driving',
    'CARING_CREW': 'Caring crew',
    'CLEAN_AMBULANCE': 'Clean ambulance',
    'GOOD_COMMUNICATION': 'Kept us informed',
    'KNEW_THE_ROUTE': 'Knew the route',
  };
  static const negative = <String, String>{
    'LATE': 'Arrived late',
    'ROUGH_DRIVING': 'Rough driving',
    'RUDE_OR_UNHELPFUL': 'Rude or unhelpful',
    'UNCLEAN_AMBULANCE': 'Ambulance not clean',
    'POOR_COMMUNICATION': 'Poor communication',
  };
  static String label(String tag) => positive[tag] ?? negative[tag] ?? tag;
}

/// Home Care / Rehabilitation coordination block.
class AfCare {
  const AfCare({
    required this.category,
    required this.serviceName,
    required this.routing,
    this.providerGroup,
    this.providerId,
    this.providerName,
    this.clinicianId,
    this.clinicianName,
    this.clinicianType,
    this.rehabCentreId,
    this.rehabCentreName,
    this.visitDate,
    this.visitSlot,
    this.visitHours,
    this.consentStatus = 'NOT_REQUESTED',
    this.consentVersion,
    this.consentScope = const [],
    this.consentRecordedAt,
    this.providerResponse = 'PENDING',
    this.providerResponseAt,
    this.providerDeclineReason,
    this.customerVisibleSummary,
    this.fee,
  });
  final String category; // HOME_SERVICE | REHABILITATION
  final String serviceName;
  final String routing; // PROVIDER_POOL | CUSTOMER_SELECTED | CENTRE_DIRECT
  final String? providerGroup; // doctor | nurse | lab | attendant | dietitian | equipment | rehabilitation
  final String? providerId;
  final String? providerName;
  /// Server-owned: the doctor or nurse the customer chose, or who accepted the visit.
  final String? clinicianId;
  final String? clinicianName;
  final String? clinicianType; // doctor | nurse | ...
  final String? rehabCentreId;
  final String? rehabCentreName;
  final String? visitDate;
  final String? visitSlot;
  /// Hours booked; the fare is the provider's first-hour fare + each extra hour (server works it out).
  final int? visitHours;
  final String consentStatus; // NOT_REQUESTED | REQUESTED | GRANTED | DECLINED
  final String? consentVersion;
  final List<String> consentScope;
  final String? consentRecordedAt;
  final String providerResponse; // PENDING | ACCEPTED | DECLINED
  final String? providerResponseAt;
  final String? providerDeclineReason;
  final String? customerVisibleSummary;
  final int? fee;

  AfCare copyWith({
    String? providerId,
    String? providerName,
    String? providerResponse,
    String? providerResponseAt,
    String? providerDeclineReason,
    String? consentStatus,
    String? consentRecordedAt,
    String? visitSlot,
    int? visitHours,
    int? fee,
  }) =>
      AfCare(
        category: category,
        serviceName: serviceName,
        routing: routing,
        providerGroup: providerGroup,
        providerId: providerId ?? this.providerId,
        providerName: providerName ?? this.providerName,
        clinicianId: clinicianId,
        clinicianName: clinicianName,
        clinicianType: clinicianType,
        rehabCentreId: rehabCentreId,
        rehabCentreName: rehabCentreName,
        visitDate: visitDate,
        visitSlot: visitSlot ?? this.visitSlot,
        visitHours: visitHours ?? this.visitHours,
        consentStatus: consentStatus ?? this.consentStatus,
        consentVersion: consentVersion,
        consentScope: consentScope,
        consentRecordedAt: consentRecordedAt ?? this.consentRecordedAt,
        providerResponse: providerResponse ?? this.providerResponse,
        providerResponseAt: providerResponseAt ?? this.providerResponseAt,
        providerDeclineReason: providerDeclineReason ?? this.providerDeclineReason,
        customerVisibleSummary: customerVisibleSummary,
        fee: fee ?? this.fee,
      );

  Map<String, dynamic> toJson() => _dropNulls({
        'category': category,
        'serviceName': serviceName,
        'routing': routing,
        'providerGroup': providerGroup,
        'providerId': providerId,
        'providerName': providerName,
        'clinicianId': clinicianId,
        'clinicianName': clinicianName,
        'clinicianType': clinicianType,
        'rehabCentreId': rehabCentreId,
        'rehabCentreName': rehabCentreName,
        'visitDate': visitDate,
        'visitSlot': visitSlot,
        'visitHours': visitHours,
        'consent': _dropNulls({
          'status': consentStatus,
          'version': consentVersion,
          'scope': consentScope,
          'recordedAt': consentRecordedAt,
        }),
        'providerResponse': providerResponse,
        'providerResponseAt': providerResponseAt,
        'providerDeclineReason': providerDeclineReason,
        'customerVisibleSummary': customerVisibleSummary,
        'fee': fee,
      });

  factory AfCare.fromJson(Map<String, dynamic> j) {
    final consent = _map(j['consent']) ?? const <String, dynamic>{};
    return AfCare(
      category: j['category'] as String? ?? 'HOME_SERVICE',
      serviceName: j['serviceName'] as String? ?? '',
      routing: j['routing'] as String? ?? 'PROVIDER_POOL',
      providerGroup: _opt(j, 'providerGroup'),
      providerId: _opt(j, 'providerId'),
      providerName: _opt(j, 'providerName'),
      clinicianId: _opt(j, 'clinicianId'),
      clinicianName: _opt(j, 'clinicianName'),
      clinicianType: _opt(j, 'clinicianType'),
      rehabCentreId: _opt(j, 'rehabCentreId'),
      rehabCentreName: _opt(j, 'rehabCentreName'),
      visitDate: _opt(j, 'visitDate'),
      visitSlot: _opt(j, 'visitSlot'),
      visitHours: (j['visitHours'] as num?)?.toInt(),
      consentStatus: consent['status'] as String? ?? 'NOT_REQUESTED',
      consentVersion: consent['version'] as String?,
      consentScope: ((consent['scope'] as List?) ?? const []).cast<String>(),
      consentRecordedAt: consent['recordedAt'] as String?,
      providerResponse: j['providerResponse'] as String? ?? 'PENDING',
      providerResponseAt: _opt(j, 'providerResponseAt'),
      providerDeclineReason: _opt(j, 'providerDeclineReason'),
      customerVisibleSummary: _opt(j, 'customerVisibleSummary'),
      fee: (j['fee'] as num?)?.toInt(),
    );
  }
}

class AfEvent {
  AfEvent({required this.type, required this.actorRole, this.actorId, this.note, String? at})
      : at = at ?? _nowIso();
  final String at;
  final String type;
  final String actorRole; // CUSTOMER | DRIVER | PROVIDER | OPERATOR | SUPERVISOR | ADMIN | SYSTEM
  final String? actorId;
  final String? note;

  Map<String, dynamic> toJson() =>
      _dropNulls({'at': at, 'type': type, 'actorRole': actorRole, 'actorId': actorId, 'note': note});

  factory AfEvent.fromJson(Map<String, dynamic> j) => AfEvent(
        at: j['at'] as String?,
        type: j['type'] as String? ?? '',
        actorRole: j['actorRole'] as String? ?? 'SYSTEM',
        actorId: _opt(j, 'actorId'),
        note: _opt(j, 'note'),
      );
}

/// The canonical booking resource.
class AfBooking {
  AfBooking({
    required this.id,
    required this.reference,
    required this.serviceLine,
    required this.serviceType,
    required this.status,
    required this.customer,
    required this.patient,
    required this.pickup,
    this.destination,
    this.requestedTier = 'UNSURE',
    this.confirmedTier,
    this.priority = 'MEDIUM',
    this.isUrgent = false,
    this.scheduledAt,
    this.intakeSource = 'CUSTOMER_APP',
    this.caller,
    this.support = const AfSupport(),
    this.care,
    this.quote,
    this.allocation,
    this.trip,
    this.review,
    this.cancellationReason,
    List<AfEvent>? events,
    String? createdAt,
    String? updatedAt,
    this.revision = 1,
  })  : events = events ?? [],
        createdAt = createdAt ?? _nowIso(),
        updatedAt = updatedAt ?? _nowIso();

  final String id;
  final String reference; // AF-2026-XXXXXX, the one reference every app shows
  final String serviceLine; // TRANSPORT | HOME_CARE | REHABILITATION
  final String serviceType; // ROAD | AIR | TRAIN | PEDIATRIC | MORTUARY | HOME_CARE | REHABILITATION
  String status;
  final String requestedTier; // BLS | ALS | ICU | NEONATAL | UNSURE
  String? confirmedTier;
  final String priority; // LOW | MEDIUM | HIGH | CRITICAL
  final bool isUrgent;
  final String? scheduledAt;
  final String intakeSource;
  final AfPerson customer;
  final AfPerson? caller;
  final AfPatient patient;
  AfPlace pickup;
  final AfPlace? destination;
  final AfSupport support;
  AfCare? care;
  AfQuote? quote;
  AfAllocation? allocation;
  AfTrip? trip;
  AfReview? review;
  String? cancellationReason;
  final List<AfEvent> events;
  final String createdAt;
  String updatedAt;

  /// Incremented on every write; the backend uses it for optimistic locking.
  int revision;

  bool get isTransport => serviceLine == 'TRANSPORT';

  void touch(AfEvent event) {
    events.add(event);
    updatedAt = event.at;
    revision += 1;
  }

  Map<String, dynamic> toJson() => _dropNulls({
        'id': id,
        'reference': reference,
        'serviceLine': serviceLine,
        'serviceType': serviceType,
        'status': status,
        'requestedTier': requestedTier,
        'confirmedTier': confirmedTier,
        'priority': priority,
        'isUrgent': isUrgent,
        'scheduledAt': scheduledAt,
        'intakeSource': intakeSource,
        'customer': customer.toJson(),
        'caller': caller?.toJson(),
        'patient': patient.toJson(),
        'pickup': pickup.toJson(),
        'destination': destination?.toJson(),
        'support': support.toJson(),
        'care': care?.toJson(),
        'quote': quote?.toJson(),
        'allocation': allocation?.toJson(),
        'trip': trip?.toJson(),
        'review': review?.toJson(),
        'cancellationReason': cancellationReason,
        'events': events.map((e) => e.toJson()).toList(),
        'createdAt': createdAt,
        'updatedAt': updatedAt,
        'revision': revision,
      });

  factory AfBooking.fromJson(Map<String, dynamic> j) => AfBooking(
        id: j['id'] as String,
        reference: j['reference'] as String,
        serviceLine: j['serviceLine'] as String? ?? 'TRANSPORT',
        serviceType: j['serviceType'] as String? ?? 'ROAD',
        status: j['status'] as String? ?? AfStatus.newRequest,
        requestedTier: j['requestedTier'] as String? ?? 'UNSURE',
        confirmedTier: _opt(j, 'confirmedTier'),
        priority: j['priority'] as String? ?? 'MEDIUM',
        isUrgent: j['isUrgent'] as bool? ?? false,
        scheduledAt: _opt(j, 'scheduledAt'),
        intakeSource: j['intakeSource'] as String? ?? 'CUSTOMER_APP',
        customer: AfPerson.fromJson(_map(j['customer']) ?? const {}),
        caller: _map(j['caller']) == null ? null : AfPerson.fromJson(_map(j['caller'])!),
        patient: AfPatient.fromJson(_map(j['patient']) ?? const {}),
        pickup: AfPlace.fromJson(_map(j['pickup']) ?? const {}),
        destination:
            _map(j['destination']) == null ? null : AfPlace.fromJson(_map(j['destination'])!),
        support: AfSupport.fromJson(_map(j['support']) ?? const {}),
        care: _map(j['care']) == null ? null : AfCare.fromJson(_map(j['care'])!),
        quote: _map(j['quote']) == null ? null : AfQuote.fromJson(_map(j['quote'])!),
        allocation:
            _map(j['allocation']) == null ? null : AfAllocation.fromJson(_map(j['allocation'])!),
        trip: _map(j['trip']) == null ? null : AfTrip.fromJson(_map(j['trip'])!),
        review: _map(j['review']) == null ? null : AfReview.fromJson(_map(j['review'])!),
        cancellationReason: _opt(j, 'cancellationReason'),
        events: ((j['events'] as List?) ?? const [])
            .map((e) => AfEvent.fromJson(Map<String, dynamic>.from(e as Map)))
            .toList(),
        createdAt: _opt(j, 'createdAt'),
        updatedAt: _opt(j, 'updatedAt'),
        revision: (j['revision'] as num?)?.toInt() ?? 1,
      );
}

/// Single reference format used by every app: AF-YYYY-NNNNNN.
String afNewReference([DateTime? now]) {
  final t = (now ?? DateTime.now()).toUtc();
  final serial = (t.millisecondsSinceEpoch % 1000000).toString().padLeft(6, '0');
  return 'AF-${t.year}-$serial';
}
