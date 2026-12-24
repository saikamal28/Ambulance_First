import 'package:flutter/foundation.dart';
import '../models/models.dart';
import '../../shared/af_bus.dart';
import '../../shared/af_contract.dart';

abstract class AssignmentRepository extends ChangeNotifier {
  List<Assignment> assignmentsForDriver(String driverId);

  List<Assignment> assignmentsForOperations();

  Assignment? assignmentForCustomer(String bookingId);

  bool isVehicleReserved(String vehicleId, {String? exceptBookingId});

  Assignment? assignmentForDriver(String driverId, String bookingId);

  ActiveTrip? tripUpdateForBooking(String bookingId);

  GpsObservation? latestGpsForBooking(String bookingId);

  /// The trip this driver has accepted and not finished, as the server holds it. It brings the trip back
  /// after the app was closed or the driver signed in on another phone.
  ActiveTrip? runningTrip(String driverId) => null;

  // The futures below complete once the change is stored, and fail with the reason when it was refused.

  Future<void> publishTripUpdate({
    required String driverId,
    required ActiveTrip trip,
  });

  Future<void> recordDriverResponse({
    required String driverId,
    required String bookingId,
    required DriverResponse response,
  });

  Future<void> connectRehabilitationCentre(String bookingId);

  Future<void> recordRehabilitationCentreResponse(
    String bookingId, {
    required bool accepted,
  });

  Future<void> recordRehabilitationConfirmation(
    String bookingId, {
    required bool confirmed,
  });
}

class LocalAssignmentRepository extends AssignmentRepository {
  final Map<String, List<Assignment>> _assignmentsByDriver;
  final Map<String, ActiveTrip> _tripUpdatesByBooking = {};

  LocalAssignmentRepository.empty() : _assignmentsByDriver = {};

  /// Starts with the given assignments per driver id (used by tests).
  LocalAssignmentRepository.withAssignments(Map<String, List<Assignment>> byDriver)
      : _assignmentsByDriver = {for (final e in byDriver.entries) e.key: List.of(e.value)};

  LocalAssignmentRepository.forDriver(
    String driverId,
    List<Assignment> assignments,
  ) : _assignmentsByDriver = {
          driverId: [
            for (final assignment in assignments)
              assignment.copyWith(assignedDriverId: driverId),
          ],
        };

  @override
  List<Assignment> assignmentsForDriver(String driverId) =>
      List.unmodifiable(_assignmentsByDriver[driverId] ?? const []);

  @override
  List<Assignment> assignmentsForOperations() => List.unmodifiable(
        _assignmentsByDriver.values.expand((assignments) => assignments).where(
            (assignment) => assignment.status != AssignmentStatus.reassigned),
      );

  @override
  Assignment? assignmentForCustomer(String bookingId) {
    for (final assignment
        in _assignmentsByDriver.values.expand((items) => items)) {
      if (assignment.id == bookingId &&
          assignment.status != AssignmentStatus.reassigned) {
        return assignment;
      }
    }
    return null;
  }

  @override
  bool isVehicleReserved(String vehicleId, {String? exceptBookingId}) =>
      _tripUpdatesByBooking.values.any((trip) =>
          trip.bookingId != exceptBookingId &&
          trip.allocatedVehicleId == vehicleId &&
          trip.navigationPhase != NavigationPhase.completed);

  @override
  Assignment? assignmentForDriver(String driverId, String bookingId) {
    for (final assignment
        in _assignmentsByDriver[driverId] ?? const <Assignment>[]) {
      if (assignment.id == bookingId) return assignment;
    }
    return null;
  }

  @override
  ActiveTrip? tripUpdateForBooking(String bookingId) {
    final trip = _tripUpdatesByBooking[bookingId];
    return trip == null ? null : ActiveTrip.fromJson(trip.toJson());
  }

  @override
  GpsObservation? latestGpsForBooking(String bookingId) =>
      tripUpdateForBooking(bookingId)?.driverGpsObservation;

  @override
  Future<void> publishTripUpdate({
    required String driverId,
    required ActiveTrip trip,
  }) async {
    final assignment = assignmentForDriver(driverId, trip.bookingId);
    if (assignment == null ||
        assignment.assignedDriverId != driverId ||
        assignment.driverResponse != DriverResponse.accepted ||
        assignment.vehicleReadiness != VehicleReadiness.ready ||
        assignment.status == AssignmentStatus.cancelled ||
        assignment.status == AssignmentStatus.reassigned ||
        (trip.driverSessionId != null && trip.driverSessionId != driverId)) {
      throw StateError(
        'This trip is no longer assigned to the publishing driver.',
      );
    }
    if (isVehicleReserved(
      assignment.allocatedVehicleId,
      exceptBookingId: trip.bookingId,
    )) {
      throw StateError('This vehicle is already reserved for another trip.');
    }
    trip.validate();
    _tripUpdatesByBooking[trip.bookingId] = ActiveTrip.fromJson(trip.toJson());
    _replaceAssignment(
      assignment.copyWith(
        dispatchStatus: trip.stage == TripStage.handoverCompleted
            ? DispatchStatus.completed
            : trip.stage == TripStage.enRouteToPickup
                ? DispatchStatus.dispatched
                : DispatchStatus.inProgress,
      ),
    );
    notifyListeners();
  }

  @override
  Future<void> recordDriverResponse({
    required String driverId,
    required String bookingId,
    required DriverResponse response,
  }) async {
    final assignments = _assignmentsByDriver[driverId];
    if (assignments == null) {
      throw StateError('No current assignments are available for this driver.');
    }
    final index = assignments.indexWhere((item) => item.id == bookingId);
    if (index < 0 ||
        assignments[index].status != AssignmentStatus.assigned ||
        assignments[index].driverResponse != null) {
      throw StateError(
          'This assignment is no longer current. Refresh before responding.');
    }
    if (response == DriverResponse.accepted &&
        assignments[index].vehicleReadiness != VehicleReadiness.ready) {
      throw StateError('The allocated vehicle is not marked ready.');
    }
    if (response == DriverResponse.accepted &&
        isVehicleReserved(assignments[index].allocatedVehicleId)) {
      throw StateError('The allocated vehicle is already reserved.');
    }
    assignments[index] = assignments[index].copyWith(
      driverResponse: response,
      driverResponseAt: DateTime.now().toUtc(),
    );
    notifyListeners();
  }

  @override
  Future<void> connectRehabilitationCentre(String bookingId) async {
    final match = _findRehabilitationAssignment(bookingId);
    if (match.rehabilitationConnection !=
        RehabilitationConnectionStatus.pending) {
      throw StateError(
          'Rehabilitation centre connection is no longer pending.');
    }
    _replaceRehabilitationAssignment(
      match.copyWith(
        rehabilitationConnection: RehabilitationConnectionStatus.connected,
      ),
    );
  }

  @override
  Future<void> recordRehabilitationCentreResponse(
    String bookingId, {
    required bool accepted,
  }) async {
    final match = _findRehabilitationAssignment(bookingId);
    if (match.rehabilitationConnection !=
            RehabilitationConnectionStatus.connected ||
        match.rehabilitationCentreResponse !=
            RehabilitationCentreResponse.pending) {
      throw StateError('The centre cannot respond before connection.');
    }
    _replaceRehabilitationAssignment(
      match.copyWith(
        rehabilitationCentreResponse: accepted
            ? RehabilitationCentreResponse.accepted
            : RehabilitationCentreResponse.declined,
      ),
    );
  }

  @override
  Future<void> recordRehabilitationConfirmation(
    String bookingId, {
    required bool confirmed,
  }) async {
    final match = _findRehabilitationAssignment(bookingId);
    if (match.rehabilitationCentreResponse !=
            RehabilitationCentreResponse.accepted ||
        match.rehabilitationConfirmation !=
            RehabilitationConfirmationStatus.pending) {
      throw StateError('Customer confirmation requires centre acceptance.');
    }
    _replaceRehabilitationAssignment(
      match.copyWith(
        rehabilitationConfirmation: confirmed
            ? RehabilitationConfirmationStatus.confirmed
            : RehabilitationConfirmationStatus.declined,
      ),
    );
  }

  void cancelAssignment({
    required String bookingId,
    String message = 'Cancelled by Operations.',
  }) {
    final match = _findCurrentAssignment(bookingId);
    final driverAssignments = _assignmentsByDriver[match.assignedDriverId]!;
    final index = driverAssignments.indexWhere((item) => item.id == bookingId);
    driverAssignments[index] = match.copyWith(
      status: AssignmentStatus.cancelled,
      dispatchStatus: DispatchStatus.cancelled,
      statusMessage: message,
    );
    _tripUpdatesByBooking.remove(bookingId);
    notifyListeners();
  }

  Assignment _findCurrentAssignment(String bookingId) {
    for (final assignments in _assignmentsByDriver.values) {
      for (final assignment in assignments) {
        if (assignment.id == bookingId &&
            assignment.status != AssignmentStatus.cancelled &&
            assignment.status != AssignmentStatus.reassigned) {
          return assignment;
        }
      }
    }
    throw StateError('Booking $bookingId is no longer current.');
  }

  Assignment _findRehabilitationAssignment(String bookingId) {
    for (final assignments in _assignmentsByDriver.values) {
      for (final assignment in assignments) {
        if (assignment.id == bookingId && assignment.isRehabilitation) {
          return assignment;
        }
      }
    }
    throw StateError('Rehabilitation booking $bookingId is no longer current.');
  }

  void _replaceRehabilitationAssignment(Assignment updated) {
    for (final assignments in _assignmentsByDriver.values) {
      final index = assignments.indexWhere((item) => item.id == updated.id);
      if (index >= 0) {
        assignments[index] = updated;
        notifyListeners();
        return;
      }
    }
    throw StateError('Rehabilitation booking is no longer assigned.');
  }

  void _replaceAssignment(Assignment updated) {
    for (final assignments in _assignmentsByDriver.values) {
      final index = assignments.indexWhere((item) => item.id == updated.id);
      if (index >= 0) {
        assignments[index] = updated;
        return;
      }
    }
    throw StateError('Assignment is no longer available.');
  }
}

/// Assignments from the server, through the shared bus (lib/shared/af_bus.dart): when
/// Operations allocates a vehicle to this driver, the assignment appears here; the driver's accept /
/// decline and every trip stage + GPS fix are written back so Operations,
/// Admin and the Customer see them.
class SharedBusAssignmentRepository extends LocalAssignmentRepository {
  /// Only the bookings Operations allocated to this driver on the server.
  SharedBusAssignmentRepository({AfBus? bus})
      : _bus = bus ?? AfBus.instance,
        super.empty() {
    _attach();
  }

  void _attach() {
    _bus.addListener(_syncFromBus);
    _bus.ready.then((_) => _syncFromBus());
  }

  final AfBus _bus;
  final Set<String> _busBookingIds = {};

  /// The server revision each assignment was read at.
  final Map<String, int> _revisions = {};

  /// Trip stages on their way to the server, so a GPS fix does not send the same stage again.
  final Map<String, Future<void>> _publishing = {};

  bool isSharedBooking(String bookingId) => _busBookingIds.contains(bookingId);

  @override
  void dispose() {
    _bus.removeListener(_syncFromBus);
    super.dispose();
  }

  void _syncFromBus() {
    var changed = false;
    for (final booking in _bus.bookings) {
      final allocation = booking.allocation;
      if (allocation == null || !booking.isTransport) continue;
      final sessionId = allocation.driverId;
      final list = _assignmentsByDriver.putIfAbsent(sessionId, () => []);
      final index = list.indexWhere((a) => a.id == booking.id);
      final cancelled = booking.status == AfStatus.cancelled;
      if (index == -1) {
        if (cancelled || booking.status == AfStatus.completed) continue;
        list.insert(0, assignmentFromAf(booking, sessionId));
        _busBookingIds.add(booking.id);
        _revisions[booking.id] = booking.revision;
        changed = true;
      } else if (!cancelled && _revisions[booking.id] != booking.revision) {
        list[index] = assignmentFromAf(booking, sessionId);
        _busBookingIds.add(booking.id);
        _revisions[booking.id] = booking.revision;
        changed = true;
      } else if (cancelled && list[index].status != AssignmentStatus.cancelled) {
        list[index] = list[index].copyWith(
          status: AssignmentStatus.cancelled,
          dispatchStatus: DispatchStatus.cancelled,
          statusMessage: booking.cancellationReason ?? 'Cancelled by Operations.',
        );
        _tripUpdatesByBooking.remove(booking.id);
        changed = true;
      }
    }
    // A booking reassigned to another driver disappears from this driver.
    for (final entry in _assignmentsByDriver.entries) {
      for (var i = 0; i < entry.value.length; i++) {
        final a = entry.value[i];
        if (!_busBookingIds.contains(a.id) || a.status == AssignmentStatus.reassigned) continue;
        final booking = _bus.byId(a.id);
        final current = booking?.allocation;
        final owner = current?.driverId;
        // With the API the server stops showing a booking once it is no longer this driver's
        // (cancelled or given to someone else); one that is not finished here is then taken away.
        final goneFromServer = booking == null &&
            _bus.remote &&
            _bus.remoteLoaded &&
            a.status == AssignmentStatus.assigned &&
            a.dispatchStatus != DispatchStatus.completed &&
            a.driverResponse != DriverResponse.declined;
        if (goneFromServer) {
          entry.value[i] = a.copyWith(
            status: AssignmentStatus.cancelled,
            dispatchStatus: DispatchStatus.cancelled,
            statusMessage: 'No longer assigned to you. Operations cancelled or reassigned it.',
          );
          _tripUpdatesByBooking.remove(a.id);
          changed = true;
        } else if (owner != null && owner != entry.key) {
          entry.value[i] = a.copyWith(
            status: AssignmentStatus.reassigned,
            statusMessage: 'Reassigned by Operations.',
          );
          changed = true;
        }
      }
    }
    if (changed) notifyListeners();
  }

  @override
  Future<void> recordDriverResponse({
    required String driverId,
    required String bookingId,
    required DriverResponse response,
  }) async {
    final before = assignmentForDriver(driverId, bookingId);
    await super.recordDriverResponse(driverId: driverId, bookingId: bookingId, response: response);
    if (!isSharedBooking(bookingId)) return;
    final accepted = response == DriverResponse.accepted;
    await _send(
      bookingId,
      (b) {
        b.allocation = b.allocation?.copyWith(
          driverResponse: accepted ? 'ACCEPTED' : 'DECLINED',
          driverResponseAt: DateTime.now().toUtc().toIso8601String(),
        );
        // Declined: back to Operations for a new allocation.
        b.status = accepted ? AfStatus.driverAssigned : AfStatus.allocationPending;
      },
      AfEvent(
        type: accepted ? 'DRIVER_ACCEPTED' : 'DRIVER_DECLINED',
        actorRole: 'DRIVER',
        actorId: driverId,
      ),
      restore: before,
    );
  }

  /// Sends one change. When the server refuses it, the assignment goes back to [restore] and the reason is thrown.
  Future<void> _send(String bookingId, void Function(AfBooking b) mutate, AfEvent event, {Assignment? restore}) async {
    final saved = await _bus.update(bookingId, mutate, event: event);
    if (saved != null) return;
    if (restore != null && _bus.byId(bookingId)?.revision == _revisions[bookingId]) {
      _replaceAssignment(restore);
      notifyListeners();
    }
    throw StateError(_bus.lastError.value ?? 'This booking is no longer available. Refresh and try again.');
  }

  // Rehabilitation transfer steps go to the server as booking events, so Operations sees the
  // centre's answer and the customer's confirmation on the booking timeline.
  Future<void> _rehabStep(String bookingId, String type, Future<void> Function() apply) async {
    final before = assignmentForCustomer(bookingId);
    await apply();
    if (!isSharedBooking(bookingId)) return;
    await _send(bookingId, (_) {}, AfEvent(type: type, actorRole: 'DRIVER'), restore: before);
  }

  @override
  Future<void> connectRehabilitationCentre(String bookingId) =>
      _rehabStep(bookingId, 'REHAB_CENTRE_CONNECTED', () => super.connectRehabilitationCentre(bookingId));

  @override
  Future<void> recordRehabilitationCentreResponse(String bookingId, {required bool accepted}) => _rehabStep(
      bookingId,
      accepted ? 'REHAB_CENTRE_ACCEPTED' : 'REHAB_CENTRE_DECLINED',
      () => super.recordRehabilitationCentreResponse(bookingId, accepted: accepted));

  @override
  Future<void> recordRehabilitationConfirmation(String bookingId, {required bool confirmed}) => _rehabStep(
      bookingId,
      confirmed ? 'REHAB_CUSTOMER_CONFIRMED' : 'REHAB_CUSTOMER_DECLINED',
      () => super.recordRehabilitationConfirmation(bookingId, confirmed: confirmed));

  @override
  ActiveTrip? runningTrip(String driverId) {
    for (final a in assignmentsForDriver(driverId)) {
      if (a.status != AssignmentStatus.assigned ||
          a.driverResponse != DriverResponse.accepted ||
          a.dispatchStatus == DispatchStatus.completed) {
        continue;
      }
      final booking = _bus.byId(a.id);
      if (booking == null) continue;
      final trip = a.toActiveTrip(medicalCrew: a.allocatedCrewName, driverSessionId: driverId);
      trip.stage = _tripStageFromAf(booking.trip?.stage);
      for (final m in booking.trip?.milestones ?? const <Map<String, dynamic>>[]) {
        final at = DateTime.tryParse('${m['at']}');
        if (at == null) continue;
        trip.milestones.add(Milestone(
          label: _milestoneLabel('${m['label']}'),
          note: m['note'] as String?,
          timestamp: at.toIso8601String(),
          occurredAt: at,
        ));
      }
      return trip;
    }
    return null;
  }

  @override
  Future<void> publishTripUpdate({required String driverId, required ActiveTrip trip}) async {
    final before = assignmentForDriver(driverId, trip.bookingId);
    await super.publishTripUpdate(driverId: driverId, trip: trip);
    if (!isSharedBooking(trip.bookingId)) return;
    final stage = afTripStageFor(trip.stage);
    final status = afStatusForTripStage(trip.stage);
    final held = _bus.byId(trip.bookingId);
    // Only a new stage changes the booking. GPS fixes have their own endpoint (POST /drivers/me/location);
    // sending the booking with each one would add a timeline entry every few seconds.
    if (_bus.remote && held?.trip?.stage == stage && held?.status == status) return;
    final key = '${trip.bookingId}/$stage';
    final onItsWay = _publishing[key];
    if (onItsWay != null) return onItsWay;
    final gps = trip.driverGpsObservation;
    final sending = _send(
      trip.bookingId,
      (b) {
        final previous = b.trip;
        b.status = status;
        b.trip = AfTrip(
          stage: stage,
          etaMinutes: previous?.etaMinutes,
          lastLat: gps?.coordinate.latitude ?? previous?.lastLat,
          lastLng: gps?.coordinate.longitude ?? previous?.lastLng,
          lastObservedAt: gps?.observedAt.toUtc().toIso8601String() ?? previous?.lastObservedAt,
          locationSource: gps == null
              ? previous?.locationSource
              : (gps.source == GpsObservationSource.device ? 'DEVICE' : 'SIMULATED'),
          milestones: [
            for (final m in trip.milestones)
              {'label': m.label, 'at': m.occurredAt.toUtc().toIso8601String(), if (m.note != null) 'note': m.note},
          ],
        );
      },
      // The latest milestone's note (e.g. who received the patient at handover) goes on the booking timeline.
      AfEvent(
        type: 'TRIP_$stage',
        actorRole: 'DRIVER',
        actorId: driverId,
        note: trip.milestones.isEmpty ? null : trip.milestones.last.note,
      ),
      restore: before,
    );
    _publishing[key] = sending;
    try {
      await sending;
    } finally {
      _publishing.remove(key);
    }
  }
}

TripStage _tripStageFromAf(String? stage) => switch (stage) {
      AfTripStage.atPickup => TripStage.arrivedAtPickup,
      AfTripStage.patientOnBoard => TripStage.patientLoaded,
      AfTripStage.inTransit => TripStage.inTransit,
      AfTripStage.arrivedDestination => TripStage.arrivedAtHospital,
      AfTripStage.handoverComplete => TripStage.handoverCompleted,
      _ => TripStage.enRouteToPickup,
    };

String _milestoneLabel(String stage) => switch (stage) {
      AfTripStage.enRoutePickup => 'On the way to pickup',
      AfTripStage.atPickup => 'Arrived at Pickup',
      AfTripStage.patientOnBoard => 'Patient Loaded',
      AfTripStage.inTransit => 'In Transit to Bay',
      AfTripStage.arrivedDestination => 'Arrived at Hospital',
      AfTripStage.handoverComplete => 'Handover Completed',
      AfTripStage.dispatched => 'Dispatched',
      _ => stage,
    };

String afTripStageFor(TripStage stage) => switch (stage) {
      TripStage.enRouteToPickup => AfTripStage.enRoutePickup,
      TripStage.arrivedAtPickup => AfTripStage.atPickup,
      TripStage.patientLoaded => AfTripStage.patientOnBoard,
      TripStage.inTransit => AfTripStage.inTransit,
      TripStage.arrivedAtHospital => AfTripStage.arrivedDestination,
      TripStage.handoverCompleted => AfTripStage.handoverComplete,
    };

String afStatusForTripStage(TripStage stage) => switch (stage) {
      TripStage.enRouteToPickup || TripStage.arrivedAtPickup => AfStatus.enRoutePickup,
      TripStage.patientLoaded || TripStage.inTransit => AfStatus.patientOnBoard,
      TripStage.arrivedAtHospital => AfStatus.arrivedDestination,
      TripStage.handoverCompleted => AfStatus.completed,
    };

String _priorityLabel(AfBooking b) => switch (b.priority) {
      'CRITICAL' => 'Critical',
      'HIGH' => 'Urgent',
      _ => b.isUrgent ? 'Urgent' : 'Standard',
    };

/// Canonical booking -> the Driver app's Assignment.
Assignment assignmentFromAf(AfBooking b, String sessionId) {
  final a = b.allocation!;
  final dest = b.destination ?? b.pickup;
  final p = b.patient;
  final rehab = rehabStateFromAf(b);
  return Assignment(
    id: b.id,
    bookingRef: b.reference,
    priority: _priorityLabel(b),
    serviceType: [
      switch (b.serviceType) {
        'MORTUARY' => 'Transfer after death',
        'PEDIATRIC' => 'Pediatric transfer',
        _ => b.serviceLine == 'REHABILITATION' ? 'Rehabilitation transfer' : 'Patient transport',
      },
      a.tier,
      if (b.support.oxygenRequired) 'O2',
      if (b.support.ventilatorRequired) 'Ventilator',
      if (p.mobility != 'UNKNOWN') p.mobility,
    ].join(' · '),
    pickup: LocationPoint(
      name: b.pickup.name ?? 'Pickup',
      address: [b.pickup.address, if (b.pickup.landmark != null) 'Landmark: ${b.pickup.landmark}'].join(' · '),
      lat: b.pickup.lat,
      lng: b.pickup.lng,
      contactPhone: b.pickup.contactPhone ?? b.caller?.phone,
    ),
    destination: LocationPoint(
      name: dest.name ?? 'Destination',
      address: dest.address,
      lat: dest.lat,
      lng: dest.lng,
      contactPhone: dest.contactPhone,
    ),
    requestedAtUtc: DateTime.tryParse(b.createdAt),
    allocatedAtUtc: DateTime.tryParse(a.allocatedAt),
    assignedDriverId: sessionId,
    allocatedVehicleId: a.vehicleNumber,
    allocatedVehicleName: a.vehicleName ?? '${a.tier} ambulance',
    allocatedCrewName: a.crewName ?? '',
    patient: PatientInfo(
      firstName: p.name.isEmpty || p.name == '(hidden)' ? 'Patient' : p.name.split(' ').first,
      age: p.age,
      gender: p.gender,
      mobilityNeeds: p.mobility == 'UNKNOWN' ? '' : p.mobility,
      condition: [
        if (p.conditionSummary.trim().isNotEmpty) p.conditionSummary.trim(),
        if (p.consciousState != 'Unknown') p.consciousState,
        if (p.breathingDifficulty) 'Breathing difficulty',
      ].join(' · '),
    ),
    vehicleReadiness: VehicleReadiness.ready,
    driverResponse: switch (a.driverResponse) {
      'ACCEPTED' => DriverResponse.accepted,
      'DECLINED' => DriverResponse.declined,
      _ => null,
    },
    driverResponseAt: DateTime.tryParse(a.driverResponseAt ?? ''),
    dispatchStatus: switch (b.status) {
      AfStatus.completed => DispatchStatus.completed,
      AfStatus.enRoutePickup =>
        b.trip?.stage == AfTripStage.atPickup ? DispatchStatus.inProgress : DispatchStatus.dispatched,
      AfStatus.patientOnBoard || AfStatus.arrivedDestination => DispatchStatus.inProgress,
      _ => DispatchStatus.allocated,
    },
    rehabilitationConnection: rehab.$1,
    rehabilitationCentreResponse: rehab.$2,
    rehabilitationConfirmation: rehab.$3,
  );
}

/// The rehabilitation coordination steps, read from the booking's timeline events.
(RehabilitationConnectionStatus, RehabilitationCentreResponse, RehabilitationConfirmationStatus) rehabStateFromAf(
    AfBooking b) {
  if (b.serviceLine != 'REHABILITATION') {
    return (
      RehabilitationConnectionStatus.notApplicable,
      RehabilitationCentreResponse.notApplicable,
      RehabilitationConfirmationStatus.notApplicable,
    );
  }
  final types = {for (final e in b.events) e.type};
  final connected = types.contains('REHAB_CENTRE_CONNECTED');
  final response = types.contains('REHAB_CENTRE_ACCEPTED')
      ? RehabilitationCentreResponse.accepted
      : types.contains('REHAB_CENTRE_DECLINED')
          ? RehabilitationCentreResponse.declined
          : RehabilitationCentreResponse.pending;
  final confirmation = types.contains('REHAB_CUSTOMER_CONFIRMED')
      ? RehabilitationConfirmationStatus.confirmed
      : types.contains('REHAB_CUSTOMER_DECLINED')
          ? RehabilitationConfirmationStatus.declined
          : RehabilitationConfirmationStatus.pending;
  return (
    connected ? RehabilitationConnectionStatus.connected : RehabilitationConnectionStatus.pending,
    response,
    confirmation,
  );
}
