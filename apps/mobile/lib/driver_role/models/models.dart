import 'package:intl/intl.dart';

enum DutyStatus { offDuty, available, onTrip }

enum TripStage {
  enRouteToPickup,
  arrivedAtPickup,
  patientLoaded,
  inTransit,
  arrivedAtHospital,
  handoverCompleted,
}

enum NavigationPhase { toPickup, toFacility, completed }

enum AssignmentStatus { assigned, cancelled, reassigned }

enum DriverResponse { accepted, declined }

enum VehicleReadiness { unknown, ready, notReady }

enum DispatchStatus {
  allocated,
  dispatched,
  inProgress,
  completed,
  cancelled,
  reassigned,
}

enum RehabilitationConnectionStatus { notApplicable, pending, connected }

enum RehabilitationCentreResponse { notApplicable, pending, accepted, declined }

enum RehabilitationConfirmationStatus {
  notApplicable,
  pending,
  confirmed,
  declined,
}

enum GpsObservationSource { device, simulated }

enum TripHistoryStatus { completed, cancelled }

class TripHistoryEntry {
  final String bookingId;
  final String bookingRef;
  final String driverSessionId;
  final TripHistoryStatus status;
  final DateTime closedAt;

  TripHistoryEntry({
    required this.bookingId,
    required this.bookingRef,
    required this.driverSessionId,
    required this.status,
    required DateTime closedAt,
  }) : closedAt = closedAt.toUtc() {
    if (bookingId.trim().isEmpty ||
        bookingRef.trim().isEmpty ||
        driverSessionId.trim().isEmpty) {
      throw const FormatException('Trip history identifiers are required.');
    }
  }

  Map<String, Object?> toJson() => {
    'bookingId': bookingId,
    'bookingRef': bookingRef,
    'driverSessionId': driverSessionId,
    'status': status.name,
    'closedAt': closedAt.toIso8601String(),
  };

  factory TripHistoryEntry.fromJson(Map<String, dynamic> json) =>
      TripHistoryEntry(
        bookingId: json['bookingId'] as String,
        bookingRef: json['bookingRef'] as String,
        driverSessionId: json['driverSessionId'] as String,
        status: TripHistoryStatus.values.byName(json['status'] as String),
        closedAt: DateTime.parse(json['closedAt'] as String),
      );
}

class GeoCoordinate {
  final double latitude;
  final double longitude;

  /// Optional motion data from the phone's GPS (not part of equality): speed, compass heading of travel
  /// (0 = north, clockwise; only when moving) and accuracy radius. Sent to the server so the customer's
  /// map turns the ambulance the way it is really driving.
  final double? speedKmh;
  final double? headingDegrees;
  final double? accuracyMeters;

  const GeoCoordinate({
    required this.latitude,
    required this.longitude,
    this.speedKmh,
    this.headingDegrees,
    this.accuracyMeters,
  });

  bool get isValid =>
      latitude.isFinite &&
      longitude.isFinite &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180;

  Map<String, double> toJson() => {
    'latitude': latitude,
    'longitude': longitude,
  };

  factory GeoCoordinate.fromJson(Map<String, dynamic> json) => GeoCoordinate(
    latitude: (json['latitude'] as num).toDouble(),
    longitude: (json['longitude'] as num).toDouble(),
  );

  @override
  bool operator ==(Object other) =>
      other is GeoCoordinate &&
      latitude == other.latitude &&
      longitude == other.longitude;

  @override
  int get hashCode => Object.hash(latitude, longitude);
}

class LocationPoint {
  final String name;
  final String address;
  final double? lat;
  final double? lng;
  final String? contactPhone;

  LocationPoint({
    required this.name,
    required this.address,
    this.lat,
    this.lng,
    this.contactPhone,
  });

  GeoCoordinate? get coordinate {
    final latitude = lat;
    final longitude = lng;
    if (latitude == null || longitude == null) return null;
    final value = GeoCoordinate(latitude: latitude, longitude: longitude);
    return value.isValid ? value : null;
  }

  Map<String, Object?> toJson() => {
    'name': name,
    'address': address,
    'lat': lat,
    'lng': lng,
    'contactPhone': contactPhone,
  };

  factory LocationPoint.fromJson(Map<String, dynamic> json) => LocationPoint(
    name: json['name'] as String,
    address: json['address'] as String,
    lat: (json['lat'] as num?)?.toDouble(),
    lng: (json['lng'] as num?)?.toDouble(),
    contactPhone: json['contactPhone'] as String?,
  );
}

class PatientInfo {
  final String firstName;
  final int age;
  final String gender;
  final String mobilityNeeds;

  /// What Operations recorded about the patient's condition (may be empty).
  final String condition;

  PatientInfo({
    required this.firstName,
    required this.age,
    required this.gender,
    required this.mobilityNeeds,
    this.condition = '',
  });
}

class Milestone {
  final String label;
  final String timestamp;
  final String? note;
  final DateTime occurredAt;

  Milestone({
    required this.label,
    required this.timestamp,
    this.note,
    DateTime? occurredAt,
  }) : occurredAt = occurredAt ?? DateTime.now();
}

class GpsObservation {
  static const freshnessThreshold = Duration(seconds: 15);

  final GeoCoordinate coordinate;
  final DateTime observedAt;
  final GpsObservationSource source;

  const GpsObservation({
    required this.coordinate,
    required this.observedAt,
    required this.source,
  });

  String freshnessLabelAt(DateTime now) {
    final age = now.toUtc().difference(observedAt.toUtc());
    return age >= Duration.zero && age <= freshnessThreshold
        ? 'Fresh'
        : 'Stale';
  }

  String get freshnessLabel => freshnessLabelAt(DateTime.now().toUtc());
}

class ActiveTrip {
  final String bookingId;
  final String? driverSessionId;
  final String bookingRef;
  final String serviceType;
  final LocationPoint pickup;
  final LocationPoint destination;
  final PatientInfo? patient;
  final String medicalCrew;
  final bool isLegacyDemo;
  final String? allocatedVehicleId;
  final String? allocatedVehicleName;
  final String? allocatedCrewName;
  TripStage stage;
  final List<Milestone> milestones;
  GeoCoordinate? driverLocation;
  DateTime? driverLocationObservedAt;
  GpsObservationSource? driverLocationSource;

  ActiveTrip({
    required this.bookingId,
    this.driverSessionId,
    required this.bookingRef,
    required this.serviceType,
    required this.pickup,
    required this.destination,
    this.patient,
    required this.medicalCrew,
    this.isLegacyDemo = false,
    this.allocatedVehicleId,
    this.allocatedVehicleName,
    this.allocatedCrewName,
    this.stage = TripStage.patientLoaded,
    required this.milestones,
    this.driverLocation,
    this.driverLocationObservedAt,
    this.driverLocationSource,
  });

  /// BLS, ALS and so on, as allocated by Operations: the second part of "Patient transport · ALS · O2".
  String get vehicleLevel => serviceType.split(' · ').elementAtOrNull(1) ?? '';

  GpsObservation? get driverGpsObservation {
    final location = driverLocation;
    final observedAt = driverLocationObservedAt;
    final source = driverLocationSource;
    if (location == null ||
        !location.isValid ||
        observedAt == null ||
        source == null) {
      return null;
    }
    return GpsObservation(
      coordinate: location,
      observedAt: observedAt,
      source: source,
    );
  }

  void recordDriverLocation(
    GeoCoordinate coordinate, {
    required GpsObservationSource source,
    required DateTime observedAt,
  }) {
    if (!coordinate.isValid) {
      throw const FormatException('The device GPS coordinates are invalid.');
    }
    driverLocation = coordinate;
    driverLocationObservedAt = observedAt.toUtc();
    driverLocationSource = source;
  }

  NavigationPhase get navigationPhase {
    if (stage == TripStage.handoverCompleted) {
      return NavigationPhase.completed;
    }
    if (stage == TripStage.enRouteToPickup ||
        stage == TripStage.arrivedAtPickup ||
        stage == TripStage.patientLoaded) {
      return NavigationPhase.toPickup;
    }
    return NavigationPhase.toFacility;
  }

  LocationPoint get navigationDestination {
    switch (navigationPhase) {
      case NavigationPhase.toPickup:
        return pickup;
      case NavigationPhase.toFacility:
        return destination;
      case NavigationPhase.completed:
        throw StateError('Navigation is unavailable after trip completion.');
    }
  }

  void validate() {
    if (bookingId.trim().isEmpty) {
      throw const FormatException('The assigned booking ID is missing.');
    }
    if (bookingRef.trim().isEmpty) {
      throw const FormatException('The assigned booking reference is missing.');
    }
    if (pickup.name.trim().isEmpty || pickup.address.trim().isEmpty) {
      throw const FormatException(
        'The booking pickup name or address is missing.',
      );
    }
    if (pickup.coordinate == null) {
      throw const FormatException(
        'The booking pickup coordinates are missing or invalid.',
      );
    }
    if (destination.name.trim().isEmpty || destination.address.trim().isEmpty) {
      throw const FormatException(
        'The destination facility name or address is missing.',
      );
    }
    if (destination.coordinate == null) {
      throw const FormatException(
        'The destination coordinates are missing or invalid.',
      );
    }
  }

  Map<String, Object?> toJson() => {
    'bookingId': bookingId,
    'driverSessionId': driverSessionId,
    'bookingRef': bookingRef,
    'serviceType': serviceType,
    'pickup': pickup.toJson(),
    'destination': destination.toJson(),
    'medicalCrew': medicalCrew,
    'allocatedVehicleId': allocatedVehicleId,
    'allocatedVehicleName': allocatedVehicleName,
    'allocatedCrewName': allocatedCrewName,
    'stage': stage.name,
    'milestones': milestones
        .map(
          (milestone) => {
            'label': milestone.label,
            'timestamp': milestone.timestamp,
            'note': milestone.note,
            'occurredAt': milestone.occurredAt.toIso8601String(),
          },
        )
        .toList(),
    'driverLocation': driverLocation?.toJson(),
    'driverLocationObservedAt': driverLocationObservedAt?.toIso8601String(),
    'driverLocationSource': driverLocationSource?.name,
  };

  factory ActiveTrip.fromJson(Map<String, dynamic> json) {
    final bookingId = json['bookingId'] as String;
    final bookingRef = json['bookingRef'] as String;
    final locationJson = json['driverLocation'] as Map<String, dynamic>?;
    final isLegacyDemo =
        json['isDemo'] == true ||
        bookingId.toUpperCase().startsWith('DEMO-') ||
        bookingRef.toUpperCase().startsWith('DEMO-');
    return ActiveTrip(
      bookingId: bookingId,
      driverSessionId: json['driverSessionId'] as String?,
      bookingRef: bookingRef,
      serviceType: json['serviceType'] as String,
      pickup: LocationPoint.fromJson(json['pickup'] as Map<String, dynamic>),
      destination: LocationPoint.fromJson(
        json['destination'] as Map<String, dynamic>,
      ),
      patient: null,
      medicalCrew: json['medicalCrew'] as String,
      allocatedVehicleId: json['allocatedVehicleId'] as String?,
      allocatedVehicleName: json['allocatedVehicleName'] as String?,
      allocatedCrewName: json['allocatedCrewName'] as String?,
      isLegacyDemo: isLegacyDemo,
      stage: TripStage.values.byName(json['stage'] as String),
      milestones: (json['milestones'] as List<dynamic>).map((entry) {
        final item = entry as Map<String, dynamic>;
        return Milestone(
          label: item['label'] as String,
          timestamp: item['timestamp'] as String,
          note: item['note'] as String?,
          occurredAt: item['occurredAt'] == null
              ? null
              : DateTime.parse(item['occurredAt'] as String),
        );
      }).toList(),
      driverLocation: locationJson == null
          ? null
          : GeoCoordinate.fromJson(locationJson),
      driverLocationObservedAt: json['driverLocationObservedAt'] == null
          ? null
          : DateTime.parse(json['driverLocationObservedAt'] as String),
      driverLocationSource: json['driverLocationSource'] == null
          ? null
          : GpsObservationSource.values.byName(
              json['driverLocationSource'] as String,
            ),
    );
  }

  String get stageLabel {
    switch (stage) {
      case TripStage.enRouteToPickup:
        return 'En Route to Pickup';
      case TripStage.arrivedAtPickup:
        return 'Arrived at Pickup';
      case TripStage.patientLoaded:
        return 'Patient Loaded';
      case TripStage.inTransit:
        return 'In Transit to Bay';
      case TripStage.arrivedAtHospital:
        return 'Arrived at Hospital';
      case TripStage.handoverCompleted:
        return 'Handover Completed';
    }
  }

  String get nextActionLabel {
    switch (stage) {
      case TripStage.enRouteToPickup:
        return 'Confirm Arrival at Pickup';
      case TripStage.arrivedAtPickup:
        return 'Confirm Patient Loaded';
      case TripStage.patientLoaded:
        return 'Begin Transit to Facility';
      case TripStage.inTransit:
        return 'Confirm Arrival at Bay';
      case TripStage.arrivedAtHospital:
        return 'Complete Clinical Handover';
      case TripStage.handoverCompleted:
        return 'Close Trip';
    }
  }
}

class Assignment {
  final String id;
  final String bookingRef;
  final String priority;
  final String serviceType;
  final LocationPoint pickup;
  final LocationPoint destination;
  final DateTime? requestedAtUtc;
  final DateTime? allocatedAtUtc;

  String get requestedTimeLabel => requestedAtUtc == null
      ? 'Not provided'
      : DateFormat('dd MMM yyyy, hh:mm a').format(requestedAtUtc!.toLocal());
  String get allocatedTimeLabel => allocatedAtUtc == null
      ? 'Not provided'
      : DateFormat('dd MMM yyyy, hh:mm a').format(allocatedAtUtc!.toLocal());
  final String assignedDriverId;
  final String allocatedVehicleId;
  final String allocatedVehicleName;
  final String allocatedCrewName;

  /// Clinical summary for the crew (the server hides the patient's name from drivers).
  final PatientInfo? patient;
  final AssignmentStatus status;
  final String? statusMessage;
  final DriverResponse? driverResponse;
  final DateTime? driverResponseAt;
  final VehicleReadiness vehicleReadiness;
  final DispatchStatus dispatchStatus;
  final RehabilitationConnectionStatus rehabilitationConnection;
  final RehabilitationCentreResponse rehabilitationCentreResponse;
  final RehabilitationConfirmationStatus rehabilitationConfirmation;

  bool get isRehabilitation => serviceType.toLowerCase().contains('rehab');

  Assignment({
    required this.id,
    required this.bookingRef,
    required this.priority,
    required this.serviceType,
    required this.pickup,
    required this.destination,
    DateTime? requestedAtUtc,
    DateTime? allocatedAtUtc,
    this.assignedDriverId = '',
    this.allocatedVehicleId = '',
    this.allocatedVehicleName = '',
    this.allocatedCrewName = '',
    this.patient,
    this.status = AssignmentStatus.assigned,
    this.statusMessage,
    this.driverResponse,
    this.driverResponseAt,
    this.vehicleReadiness = VehicleReadiness.unknown,
    this.dispatchStatus = DispatchStatus.allocated,
    this.rehabilitationConnection =
        RehabilitationConnectionStatus.notApplicable,
    this.rehabilitationCentreResponse =
        RehabilitationCentreResponse.notApplicable,
    this.rehabilitationConfirmation =
        RehabilitationConfirmationStatus.notApplicable,
  }) : requestedAtUtc = requestedAtUtc?.toUtc(),
       allocatedAtUtc = allocatedAtUtc?.toUtc();

  Assignment copyWith({
    String? assignedDriverId,
    String? allocatedVehicleId,
    String? allocatedVehicleName,
    String? allocatedCrewName,
    AssignmentStatus? status,
    String? statusMessage,
    DriverResponse? driverResponse,
    DateTime? driverResponseAt,
    VehicleReadiness? vehicleReadiness,
    DispatchStatus? dispatchStatus,
    bool clearDriverResponse = false,
    RehabilitationConnectionStatus? rehabilitationConnection,
    RehabilitationCentreResponse? rehabilitationCentreResponse,
    RehabilitationConfirmationStatus? rehabilitationConfirmation,
    bool clearStatusMessage = false,
  }) => Assignment(
    id: id,
    bookingRef: bookingRef,
    priority: priority,
    serviceType: serviceType,
    pickup: pickup,
    destination: destination,
    requestedAtUtc: requestedAtUtc,
    allocatedAtUtc: allocatedAtUtc,
    assignedDriverId: assignedDriverId ?? this.assignedDriverId,
    allocatedVehicleId: allocatedVehicleId ?? this.allocatedVehicleId,
    allocatedVehicleName: allocatedVehicleName ?? this.allocatedVehicleName,
    allocatedCrewName: allocatedCrewName ?? this.allocatedCrewName,
    patient: patient,
    status: status ?? this.status,
    statusMessage: clearStatusMessage
        ? null
        : statusMessage ?? this.statusMessage,
    driverResponse: clearDriverResponse
        ? null
        : driverResponse ?? this.driverResponse,
    driverResponseAt: clearDriverResponse
        ? null
        : driverResponseAt ?? this.driverResponseAt,
    vehicleReadiness: vehicleReadiness ?? this.vehicleReadiness,
    dispatchStatus: dispatchStatus ?? this.dispatchStatus,
    rehabilitationConnection:
        rehabilitationConnection ?? this.rehabilitationConnection,
    rehabilitationCentreResponse:
        rehabilitationCentreResponse ?? this.rehabilitationCentreResponse,
    rehabilitationConfirmation:
        rehabilitationConfirmation ?? this.rehabilitationConfirmation,
  );

  ActiveTrip toActiveTrip({
    required String medicalCrew,
    String? driverSessionId,
    String? allocatedVehicleId,
    String? allocatedVehicleName,
  }) {
    final acceptedAt = DateTime.now().toUtc();
    return ActiveTrip(
      bookingId: id,
      driverSessionId: driverSessionId,
      bookingRef: bookingRef,
      serviceType: serviceType,
      pickup: pickup,
      destination: destination,
      patient: patient,
      medicalCrew: medicalCrew,
      allocatedVehicleId: this.allocatedVehicleId.isEmpty
          ? allocatedVehicleId
          : this.allocatedVehicleId,
      allocatedVehicleName: this.allocatedVehicleName.isEmpty
          ? allocatedVehicleName
          : this.allocatedVehicleName,
      allocatedCrewName: allocatedCrewName,
      stage: TripStage.enRouteToPickup,
      milestones: [
        Milestone(
          label: 'Trip Accepted',
          timestamp: acceptedAt.toIso8601String(),
          occurredAt: acceptedAt,
        ),
      ],
    );
  }
}

class RatingSummary {
  final String tier;
  final double averageRating;
  final double acceptanceRate;
  final double cancellationRate;
  final int totalTrips;

  /// Every booking Operations has allocated to this driver (from the server).
  final int totalAssignments;

  RatingSummary({
    this.tier = '',
    this.averageRating = 0,
    this.acceptanceRate = 0,
    this.cancellationRate = 0,
    this.totalTrips = 0,
    this.totalAssignments = 0,
  });
}

class DriverProfile {
  final String name;
  final String driverId;
  final String title;
  final String avatarUrl;
  final String licenceNumber;
  final String licenceExpiry;
  final int yearsExperience;
  final String assignedAmbulance;
  final String ambulancePlate;
  final String primaryCrewPartner;
  final int completedTripsCount;
  final RatingSummary ratingSummary;

  // Contact and record details from GET /api/v1/drivers/me (empty until it answers).
  final String phone;
  final String email;
  final String providerName;
  final String verification;
  final String joinedOn;
  final String vehicleBase;

  DriverProfile({
    required this.name,
    required this.driverId,
    required this.title,
    required this.avatarUrl,
    required this.licenceNumber,
    required this.licenceExpiry,
    required this.yearsExperience,
    required this.assignedAmbulance,
    required this.ambulancePlate,
    required this.primaryCrewPartner,
    required this.completedTripsCount,
    required this.ratingSummary,
    this.phone = '',
    this.email = '',
    this.providerName = '',
    this.verification = '',
    this.joinedOn = '',
    this.vehicleBase = '',
  });
}
