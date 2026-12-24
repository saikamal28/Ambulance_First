import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:http/http.dart' as http;
import 'package:maplibre_platform_interface/maplibre_platform_interface.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:ambulance_first_unified/driver_role/main.dart';
import 'package:ambulance_first_unified/driver_role/models/models.dart';
import 'package:ambulance_first_unified/driver_role/screens/active_trip_screen.dart';
import 'package:ambulance_first_unified/driver_role/screens/assignment_detail_screen.dart';
import 'package:ambulance_first_unified/driver_role/screens/gps_freshness_screen.dart';
import 'package:ambulance_first_unified/driver_role/screens/handover_screen.dart';
import 'package:ambulance_first_unified/driver_role/screens/inventory_screen.dart';
import 'package:ambulance_first_unified/driver_role/screens/trip_history_screen.dart';
import 'package:ambulance_first_unified/driver_role/services/directions_service.dart';
import 'package:ambulance_first_unified/driver_role/services/assignment_repository.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_location_service.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_state.dart';
import 'package:ambulance_first_unified/driver_role/services/navigation_links.dart';
import 'package:ambulance_first_unified/driver_role/services/trip_persistence.dart';
import 'package:ambulance_first_unified/driver_role/services/trip_history_persistence.dart';

import 'support/driver_fixtures.dart';

class _TestMapLibrePlatform extends MapLibrePlatform {
  @override
  MapLibreMapState createWidgetState() => _TestMapLibreMapState();
}

class _TestMapLibreMapState extends MapLibreMapState {
  @override
  StyleController? get style => null;

  @override
  Widget buildPlatformWidget(BuildContext context) => const SizedBox.expand();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class MemoryTripPersistence implements TripPersistence {
  String? _savedTrip;

  @override
  Future<void> clear() async => _savedTrip = null;

  @override
  Future<ActiveTrip?> load() async {
    final savedTrip = _savedTrip;
    return savedTrip == null
        ? null
        : ActiveTrip.fromJson(jsonDecode(savedTrip) as Map<String, dynamic>);
  }

  @override
  Future<void> save(ActiveTrip trip) async {
    _savedTrip = jsonEncode(trip.toJson());
  }

  Future<void> saveLegacyJson(Map<String, Object?> json) async {
    _savedTrip = jsonEncode(json);
  }
}

class MemoryTripHistoryPersistence implements TripHistoryPersistence {
  final List<TripHistoryEntry> entries = [];

  @override
  Future<List<TripHistoryEntry>> load() async => List.of(entries);

  @override
  Future<void> save(TripHistoryEntry entry) async {
    entries.removeWhere(
      (existing) =>
          existing.bookingId == entry.bookingId &&
          existing.driverSessionId == entry.driverSessionId,
    );
    entries.insert(0, entry);
  }
}

Finder _navigationItem(String label) => find.descendant(
  of: find.byType(BottomNavigationBar),
  matching: find.text(label),
);

class FakeDriverLocationService implements DriverLocationService {
  FakeDriverLocationService({
    this.location = const GeoCoordinate(latitude: 17.01, longitude: 78.02),
    this.error,
  });

  GeoCoordinate location;
  final Object? error;
  int requestCount = 0;
  final List<bool> permissionRequests = [];

  @override
  Future<GeoCoordinate> getCurrentLocation({
    bool requestPermission = true,
  }) async {
    requestCount++;
    permissionRequests.add(requestPermission);
    if (error != null) throw error!;
    return location;
  }

  @override
  Stream<GeoCoordinate> positionStream() => const Stream<GeoCoordinate>.empty();
}

class FakeDirectionsService implements DirectionsService {
  GeoCoordinate? lastOrigin;
  GeoCoordinate? lastDestination;

  @override
  Future<DrivingRoute> getDrivingRoute({
    required GeoCoordinate origin,
    required GeoCoordinate destination,
  }) async {
    lastOrigin = origin;
    lastDestination = destination;
    return DrivingRoute(
      points: [origin, destination],
      distanceMeters: 1200,
      durationSeconds: 240,
    );
  }
}

Assignment makeAssignment({
  String id = 'booking-db-123',
  double? pickupLatitude = 17.12345,
  double? pickupLongitude = 78.23456,
  double? destinationLatitude = 18.34567,
  double? destinationLongitude = 79.45678,
  String serviceType = 'Inter-facility transfer',
  RehabilitationConnectionStatus rehabilitationConnection =
      RehabilitationConnectionStatus.notApplicable,
  RehabilitationCentreResponse rehabilitationCentreResponse =
      RehabilitationCentreResponse.notApplicable,
  RehabilitationConfirmationStatus rehabilitationConfirmation =
      RehabilitationConfirmationStatus.notApplicable,
  VehicleReadiness vehicleReadiness = VehicleReadiness.ready,
}) => Assignment(
  id: id,
  bookingRef: 'AF-123',
  priority: 'Urgent',
  serviceType: serviceType,
  pickup: LocationPoint(
    name: 'Assigned pickup',
    address: 'Pickup address',
    lat: pickupLatitude,
    lng: pickupLongitude,
  ),
  destination: LocationPoint(
    name: 'Assigned facility',
    address: 'Facility address',
    lat: destinationLatitude,
    lng: destinationLongitude,
  ),
  rehabilitationConnection: rehabilitationConnection,
  rehabilitationCentreResponse: rehabilitationCentreResponse,
  rehabilitationConfirmation: rehabilitationConfirmation,
  vehicleReadiness: vehicleReadiness,
);

DriverState makeState({
  required Assignment assignment,
  required MemoryTripPersistence persistence,
  TripHistoryPersistence? historyPersistence,
  FakeDriverLocationService? location,
  FakeDirectionsService? directions,
  AssignmentRepository? assignmentRepository,
}) => DriverState(
  assignments: [assignment],
  assignmentRepository: assignmentRepository,
  tripPersistence: persistence,
  tripHistoryPersistence: historyPersistence,
  locationService: location ?? FakeDriverLocationService(),
  directionsService: directions ?? FakeDirectionsService(),
);

void main() {
  const flutterTtsChannel = MethodChannel('flutter_tts');
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });
  setUpAll(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(flutterTtsChannel, (_) async => 1);
  });

  test(
    'default driver state has no fabricated trip or dispatch records',
    () async {
      final state = DriverState(
        tripPersistence: MemoryTripPersistence(),
        locationService: FakeDriverLocationService(),
        directionsService: FakeDirectionsService(),
      );
      await state.ready;

      expect(state.assignments, isEmpty);
      expect(state.activeTrip, isNull);
      state.dispose();
    },
  );

  test('previously persisted simulated trip is cleared on restore', () async {
    final persistence = MemoryTripPersistence();
    final legacyTrip = makeAssignment().toActiveTrip(medicalCrew: 'Crew');
    final legacyJson = legacyTrip.toJson()..['isDemo'] = true;
    await persistence.saveLegacyJson(legacyJson);

    final state = DriverState(
      tripPersistence: persistence,
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await state.ready;

    expect(state.activeTrip, isNull);
    expect(await persistence.load(), isNull);
    state.dispose();
  });

  test('legacy demo booking is cleared even without its demo flag', () async {
    final persistence = MemoryTripPersistence();
    final legacyTrip = makeAssignment().toActiveTrip(medicalCrew: 'Crew');
    final legacyJson = legacyTrip.toJson()..['bookingRef'] = 'DEMO-HYD-001';
    await persistence.saveLegacyJson(legacyJson);

    final state = DriverState(
      tripPersistence: persistence,
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await state.ready;

    expect(state.activeTrip, isNull);
    expect(await persistence.load(), isNull);
    state.dispose();
  });

  test('driver GPS is refreshed every configured interval', () async {
    final location = FakeDriverLocationService();
    final assignment = makeAssignment();
    final state = DriverState(
      assignments: [assignment],
      tripPersistence: MemoryTripPersistence(),
      locationService: location,
      directionsService: FakeDirectionsService(),
      gpsRefreshInterval: const Duration(milliseconds: 25),
    );
    await state.ready;
    await state.acceptAssignment(assignment);
    await state.startNavigationUpdates();
    final requestCountAfterStart = location.requestCount;

    location.location = const GeoCoordinate(latitude: 17.02, longitude: 78.03);
    await Future<void>.delayed(const Duration(milliseconds: 80));

    expect(location.requestCount, greaterThan(requestCountAfterStart));
    expect(state.activeTrip?.driverLocation, location.location);
    state.dispose();
  });

  test('accepting a booking preserves its exact location data', () async {
    final assignment = makeAssignment();
    final persistence = MemoryTripPersistence();
    final state = makeState(assignment: assignment, persistence: persistence);
    await state.ready;

    await state.acceptAssignment(assignment);
    final trip = state.activeTrip!;

    expect(trip.bookingId, assignment.id);
    expect(trip.bookingRef, assignment.bookingRef);
    expect(trip.pickup.coordinate, assignment.pickup.coordinate);
    expect(trip.destination.coordinate, assignment.destination.coordinate);
    expect(trip.navigationPhase, NavigationPhase.toPickup);
    expect(state.dutyStatus, DutyStatus.onTrip);
    expect(state.assignments, isEmpty);
    state.dispose();
  });

  test(
    'rehabilitation requires centre connection and response before confirm',
    () async {
      final booking = makeAssignment(
        serviceType: 'Rehabilitation transfer',
        rehabilitationConnection: RehabilitationConnectionStatus.pending,
        rehabilitationCentreResponse: RehabilitationCentreResponse.pending,
        rehabilitationConfirmation: RehabilitationConfirmationStatus.pending,
      );
      final repository = LocalAssignmentRepository.forDriver('__unselected__', [
        booking,
      ]);
      final state = makeState(
        assignment: booking,
        persistence: MemoryTripPersistence(),
        assignmentRepository: repository,
      );
      await state.ready;

      expect(
        () => state.recordRehabilitationCentreResponse(
          booking.id,
          accepted: true,
        ),
        throwsStateError,
      );
      state.connectRehabilitationCentre(booking.id);
      state.recordRehabilitationCentreResponse(booking.id, accepted: true);
      state.recordRehabilitationConfirmation(booking.id, confirmed: true);

      final current = state.assignmentForCurrentDriver(booking.id)!;
      expect(
        current.rehabilitationConnection,
        RehabilitationConnectionStatus.connected,
      );
      expect(
        current.rehabilitationCentreResponse,
        RehabilitationCentreResponse.accepted,
      );
      expect(
        current.rehabilitationConfirmation,
        RehabilitationConfirmationStatus.confirmed,
      );
      state.dispose();
    },
  );

  test('rehabilitation trip cannot start before all confirmations', () async {
    final booking = makeAssignment(
      serviceType: 'Rehabilitation transfer',
      rehabilitationConnection: RehabilitationConnectionStatus.pending,
      rehabilitationCentreResponse: RehabilitationCentreResponse.pending,
      rehabilitationConfirmation: RehabilitationConfirmationStatus.pending,
    );
    final state = makeState(
      assignment: booking,
      persistence: MemoryTripPersistence(),
    );
    await state.ready;

    await expectLater(state.acceptAssignment(booking), throwsStateError);
    expect(state.activeTrip, isNull);

    state.connectRehabilitationCentre(booking.id);
    state.recordRehabilitationCentreResponse(booking.id, accepted: true);
    state.recordRehabilitationConfirmation(booking.id, confirmed: true);
    await state.acceptAssignment(booking);
    expect(state.activeTrip?.bookingId, booking.id);
    state.dispose();
  });

  test('restoring a trip does not fabricate driver acceptance', () async {
    final repository = seededAssignmentRepository();
    final assignment = DriverSessions.byId('liam').assignments.first;
    final trip = assignment.toActiveTrip(
      medicalCrew: 'Crew',
      driverSessionId: 'liam',
    );
    final persistence = MemoryTripPersistence();
    await persistence.save(trip);
    final state = DriverState(
      assignmentRepository: repository,
      tripPersistence: persistence,
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await state.ready;
    await state.startSession(DriverSessions.byId('liam'));

    expect(state.activeTrip, isNull);
    expect(
      state.assignmentForCurrentDriver(assignment.id)?.status,
      AssignmentStatus.assigned,
    );
    expect(await persistence.load(), isNull);

    state.dispose();
    repository.dispose();
  });

  test(
    'trip milestones publish in order and restore from shared simulator',
    () async {
      final assignment = makeAssignment();
      final repository = LocalAssignmentRepository.forDriver('__unselected__', [
        assignment,
      ]);
      final persistence = MemoryTripPersistence();
      final state = makeState(
        assignment: assignment,
        persistence: persistence,
        assignmentRepository: repository,
      );
      await state.ready;
      await state.acceptAssignment(assignment);
      await state.advanceTrip();
      await state.advanceTrip();

      final published = repository.tripUpdateForBooking(assignment.id)!;
      expect(published.stage, TripStage.patientLoaded);
      expect(published.milestones.map((milestone) => milestone.label), [
        'Trip Accepted',
        'Arrived at Pickup',
        'Patient Loaded',
      ]);
      expect(
        published.milestones.map((milestone) => milestone.occurredAt).toList()
          ..sort(),
        published.milestones.map((milestone) => milestone.occurredAt).toList(),
      );

      final staleLocalCopy = assignment.toActiveTrip(medicalCrew: 'Crew');
      final stalePersistence = MemoryTripPersistence();
      await stalePersistence.save(staleLocalCopy);
      final reopenedState = DriverState(
        assignmentRepository: repository,
        tripPersistence: stalePersistence,
        locationService: FakeDriverLocationService(),
        directionsService: FakeDirectionsService(),
      );
      await reopenedState.ready;

      expect(reopenedState.activeTrip?.stage, TripStage.patientLoaded);
      expect(
        reopenedState.activeTrip?.milestones.map(
          (milestone) => milestone.label,
        ),
        published.milestones.map((milestone) => milestone.label),
      );

      state.dispose();
      reopenedState.dispose();
      repository.dispose();
    },
  );

  test(
    'demo handover closes the trip locally after facility arrival',
    () async {
      final assignment = makeAssignment();
      final repository = LocalAssignmentRepository.forDriver('liam', [
        assignment,
      ]);
      final persistence = MemoryTripPersistence();
      final historyPersistence = MemoryTripHistoryPersistence();
      final state = makeState(
        assignment: assignment,
        persistence: persistence,
        historyPersistence: historyPersistence,
        assignmentRepository: repository,
      );
      await state.ready;
      await state.startSession(DriverSessions.byId('liam'));
      await state.acceptAssignment(assignment);
      for (var index = 0; index < 4; index++) {
        await state.advanceTrip();
      }

      expect(state.activeTrip?.stage, TripStage.arrivedAtHospital);
      await state.completeHandover();

      expect(state.activeTrip, isNull);
      expect(state.dutyStatus, DutyStatus.available);
      expect(await persistence.load(), isNull);
      expect(
        repository.tripUpdateForBooking(assignment.id)?.stage,
        TripStage.handoverCompleted,
      );
      expect(
        repository.assignmentForDriver('liam', assignment.id)?.dispatchStatus,
        DispatchStatus.completed,
      );
      expect(state.tripHistory, hasLength(1));
      expect(state.tripHistory.single.bookingRef, assignment.bookingRef);
      expect(state.tripHistory.single.status, TripHistoryStatus.completed);
      expect(historyPersistence.entries, hasLength(1));
      state.dispose();
      repository.dispose();
    },
  );

  testWidgets('handover requires checked checklist and closes trip', (
    tester,
  ) async {
    final assignment = makeAssignment();
    final repository = LocalAssignmentRepository.forDriver('liam', [assignment]);
    final historyPersistence = MemoryTripHistoryPersistence();
    final state = makeState(
      assignment: assignment,
      persistence: MemoryTripPersistence(),
      historyPersistence: historyPersistence,
      assignmentRepository: repository,
    );
    await state.ready;
    await state.startSession(DriverSessions.byId('liam'));
    await state.acceptAssignment(assignment);
    for (var index = 0; index < 4; index++) {
      await state.advanceTrip();
    }

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const HandoverScreen(),
                  ),
                ),
                child: const Text('Open handover'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open handover'));
    await tester.pumpAndSettle();

    expect(find.textContaining('marks the trip complete on the server'), findsOneWidget);
    final completeButton = find.widgetWithText(
      FilledButton,
      'Complete handover',
    );
    // Nothing is pre-filled or pre-ticked: the crew enters the receiving staff and ticks every item.
    expect(tester.widget<FilledButton>(completeButton).onPressed, isNull);
    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Sister Anita, RN');
    await tester.enterText(fields.at(1), 'Emergency bay 2');
    await tester.pump();
    for (final item in [
      'En route ECG telemetry transferred',
      'Patient personal belongings accounted for',
      'Oxygen supply transferred to wall supply',
    ]) {
      await tester.ensureVisible(find.text(item));
      await tester.pumpAndSettle();
      await tester.tap(find.text(item));
      await tester.pump();
    }
    expect(tester.widget<FilledButton>(completeButton).onPressed, isNotNull);

    final oxygenChecklist = find.text(
      'Oxygen supply transferred to wall supply',
    );
    await tester.ensureVisible(oxygenChecklist);
    await tester.pumpAndSettle();
    await tester.tap(oxygenChecklist);
    await tester.pump();
    expect(tester.widget<FilledButton>(completeButton).onPressed, isNull);
    await tester.tap(oxygenChecklist);
    await tester.pump();
    expect(tester.widget<FilledButton>(completeButton).onPressed, isNotNull);

    await tester.ensureVisible(completeButton);
    await tester.pumpAndSettle();
    await tester.tap(completeButton);
    await tester.pumpAndSettle();
    expect(state.activeTrip, isNull);
    expect(find.text('Open handover'), findsOneWidget);
    expect(
      find.textContaining('Operations and the customer can see'),
      findsOneWidget,
    );

    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
    repository.dispose();
  });

  test(
    'device GPS publishes timestamp and freshness to the simulator',
    () async {
      final assignment = makeAssignment();
      final repository = LocalAssignmentRepository.forDriver('__unselected__', [
        assignment,
      ]);
      final location = FakeDriverLocationService();
      final persistence = MemoryTripPersistence();
      final state = makeState(
        assignment: assignment,
        persistence: persistence,
        location: location,
        assignmentRepository: repository,
      );
      await state.ready;
      await state.acceptAssignment(assignment);
      await state.startNavigationUpdates();

      final observedAt = DateTime.now().toUtc();
      const nextLocation = GeoCoordinate(latitude: 17.22, longitude: 78.33);
      location.location = nextLocation;
      await state.recordDeviceGpsObservation(
        nextLocation,
        observedAt: observedAt,
      );

      final observation = repository.latestGpsForBooking(assignment.id)!;
      expect(observation.coordinate, nextLocation);
      expect(observation.source, GpsObservationSource.device);
      expect(observation.observedAt, observedAt);
      expect(observation.freshnessLabelAt(DateTime.now().toUtc()), 'Fresh');
      expect(
        observation.freshnessLabelAt(
          observedAt.add(const Duration(seconds: 16)),
        ),
        'Stale',
      );
      expect(observation.freshnessLabel, 'Fresh');

      final reopenedState = DriverState(
        assignmentRepository: repository,
        tripPersistence: persistence,
        locationService: FakeDriverLocationService(),
        directionsService: FakeDirectionsService(),
      );
      await reopenedState.ready;
      expect(reopenedState.latestGpsObservation?.coordinate, nextLocation);
      expect(reopenedState.latestGpsObservation?.observedAt, observedAt);
      expect(
        reopenedState.latestGpsObservation?.source,
        GpsObservationSource.device,
      );

      state.dispose();
      reopenedState.dispose();
      repository.dispose();
    },
  );

  test('assignment lifecycle is shared and reservations are unique', () {
    final repository = seededAssignmentRepository();
    final first = repository.assignmentForDriver('liam', 'liam-demo-001')!;

    expect(first.allocatedVehicleId, 'DEMO-049');
    expect(first.driverResponse, isNull);
    expect(first.vehicleReadiness, VehicleReadiness.ready);
    expect(first.dispatchStatus, DispatchStatus.allocated);
    expect(
      repository
          .assignmentsForOperations()
          .singleWhere((item) => item.id == first.id)
          .driverResponse,
      isNull,
    );

    repository.recordDriverResponse(
      driverId: 'liam',
      bookingId: first.id,
      response: DriverResponse.accepted,
    );
    final accepted = repository.assignmentForCustomer(first.id)!;
    expect(accepted.driverResponse, DriverResponse.accepted);
    expect(accepted.driverResponseAt, isNotNull);
    expect(accepted.dispatchStatus, DispatchStatus.allocated);

    final trip = accepted.toActiveTrip(
      medicalCrew: accepted.allocatedCrewName,
      driverSessionId: 'liam',
    );
    repository.publishTripUpdate(driverId: 'liam', trip: trip);
    expect(
      repository
          .assignmentsForOperations()
          .singleWhere((item) => item.id == first.id)
          .dispatchStatus,
      DispatchStatus.dispatched,
    );
    expect(repository.tripUpdateForBooking(first.id)?.milestones, isNotEmpty);

    final second = repository.assignmentForDriver('liam', 'liam-demo-002')!;
    expect(repository.isVehicleReserved('DEMO-049'), isTrue);
    expect(
      () => repository.recordDriverResponse(
        driverId: 'liam',
        bookingId: second.id,
        response: DriverResponse.accepted,
      ),
      throwsStateError,
    );
    repository.dispose();
  });

  test('upstream assignment revocation clears the old active trip', () async {
    final repository = seededAssignmentRepository();
    final historyPersistence = MemoryTripHistoryPersistence();
    final driver = DriverState(
      assignmentRepository: repository,
      tripPersistence: MemoryTripPersistence(),
      tripHistoryPersistence: historyPersistence,
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await driver.ready;
    await driver.startSession(DriverSessions.byId('liam'));
    final assignment = driver.assignments.first;
    await driver.acceptAssignment(assignment);

    // This represents an Operations-side update arriving through the shared
    // repository. The Driver app has no reassignment method of its own.
    repository.cancelAssignment(
      bookingId: assignment.id,
      message: 'Assignment replaced by Operations.',
    );
    await Future<void>.delayed(Duration.zero);
    expect(driver.activeTrip, isNull);
    expect(driver.dutyStatus, DutyStatus.available);
    expect(driver.tripHistory, hasLength(1));
    expect(driver.tripHistory.single.status, TripHistoryStatus.cancelled);
    expect(
      driver.navigationError,
      contains('Assignment replaced by Operations'),
    );

    driver.dispose();
    repository.dispose();
  });

  testWidgets('trip history screen displays closed trips', (
    tester,
  ) async {
    final historyPersistence = MemoryTripHistoryPersistence()
      ..entries.add(
        TripHistoryEntry(
          bookingId: 'history-001',
          bookingRef: 'AF-HISTORY-001',
          driverSessionId: 'liam',
          status: TripHistoryStatus.completed,
          closedAt: DateTime.utc(2026, 11, 12, 8),
        ),
      );
    final state = DriverState(
      tripPersistence: MemoryTripPersistence(),
      tripHistoryPersistence: historyPersistence,
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await state.ready;
    await state.startSession(DriverSessions.byId('liam'));

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: TripHistoryScreen()),
      ),
    );

    expect(find.text('AF-HISTORY-001'), findsOneWidget);
    expect(find.text('Completed'), findsOneWidget);
    expect(find.textContaining('now completed or cancelled'), findsOneWidget);
    expect(tester.takeException(), isNull);
    state.dispose();
  });

  testWidgets('driver assignment detail has no reassignment controls', (
    tester,
  ) async {
    final repository = seededAssignmentRepository();
    final driver = DriverState(
      assignmentRepository: repository,
      tripPersistence: MemoryTripPersistence(),
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await driver.ready;
    await driver.startSession(DriverSessions.byId('liam'));
    final assignment = driver.assignments.first;

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: driver,
        child: MaterialApp(
          home: AssignmentDetailScreen(assignment: assignment),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('Accept & Navigate'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Accept & Navigate'), findsOneWidget);
    expect(find.textContaining('Reassign'), findsNothing);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    driver.dispose();
    repository.dispose();
  });

  test('Google Maps navigation follows the active booking phase', () async {
    final assignment = makeAssignment();
    final directions = FakeDirectionsService();
    final state = makeState(
      assignment: assignment,
      persistence: MemoryTripPersistence(),
      directions: directions,
    );
    await state.ready;
    await state.acceptAssignment(assignment);

    final pickupUri = await state.prepareNavigation();
    expect(pickupUri.host, 'www.google.com');
    expect(pickupUri.path, '/maps/dir/');
    expect(pickupUri.queryParameters['api'], '1');
    expect(pickupUri.queryParameters['origin'], '17.01,78.02');
    expect(
      pickupUri.queryParameters['destination'],
      '${assignment.pickup.lat},${assignment.pickup.lng}',
    );
    expect(pickupUri.queryParameters['travelmode'], 'driving');
    expect(
      directions.lastOrigin,
      const GeoCoordinate(latitude: 17.01, longitude: 78.02),
    );
    expect(directions.lastDestination, assignment.pickup.coordinate);

    await state.advanceTrip();
    await state.advanceTrip();
    expect(state.activeTrip!.navigationPhase, NavigationPhase.toPickup);
    await state.advanceTrip();
    expect(state.activeTrip!.navigationPhase, NavigationPhase.toFacility);

    final facilityUri = await state.prepareNavigation();
    expect(facilityUri.queryParameters['origin'], '17.01,78.02');
    expect(
      facilityUri.queryParameters['destination'],
      '${assignment.destination.lat},${assignment.destination.lng}',
    );
    expect(directions.lastDestination, assignment.destination.coordinate);
    state.dispose();
  });

  test(
    'active booking and navigation phase restore without coordinate drift',
    () async {
      final assignment = makeAssignment();
      final persistence = MemoryTripPersistence();
      final firstState = makeState(
        assignment: assignment,
        persistence: persistence,
      );
      await firstState.ready;
      await firstState.acceptAssignment(assignment);
      await firstState.prepareNavigation();
      await firstState.advanceTrip();
      await firstState.advanceTrip();
      await firstState.advanceTrip();

      final restoredState = makeState(
        assignment: assignment,
        persistence: persistence,
      );
      await restoredState.ready;

      expect(restoredState.activeTrip?.bookingId, assignment.id);
      expect(
        restoredState.activeTrip?.navigationPhase,
        NavigationPhase.toFacility,
      );
      expect(
        restoredState.activeTrip?.pickup.coordinate,
        assignment.pickup.coordinate,
      );
      expect(
        restoredState.activeTrip?.destination.coordinate,
        assignment.destination.coordinate,
      );
      expect(
        restoredState.activeTrip?.driverLocation,
        const GeoCoordinate(latitude: 17.01, longitude: 78.02),
      );
      firstState.dispose();
      restoredState.dispose();
    },
  );

  test(
    'invalid assigned coordinates are rejected before trip creation',
    () async {
      final assignment = makeAssignment(pickupLatitude: 91);
      final state = makeState(
        assignment: assignment,
        persistence: MemoryTripPersistence(),
      );
      await state.ready;

      await expectLater(
        state.acceptAssignment(assignment),
        throwsA(isA<FormatException>()),
      );
      expect(state.activeTrip, isNull);
      state.dispose();
    },
  );

  test('GPS permission or location errors block external navigation', () async {
    final assignment = makeAssignment();
    final state = makeState(
      assignment: assignment,
      persistence: MemoryTripPersistence(),
      location: FakeDriverLocationService(
        error: const DriverLocationException('Location permission was denied.'),
      ),
    );
    await state.ready;
    await state.acceptAssignment(assignment);

    await expectLater(
      state.prepareNavigation(),
      throwsA(isA<DriverLocationException>()),
    );
    state.dispose();
  });

  test(
    'missing destination coordinates are rejected before trip creation',
    () async {
      final assignment = makeAssignment(destinationLongitude: null);
      final state = makeState(
        assignment: assignment,
        persistence: MemoryTripPersistence(),
      );
      await state.ready;

      await expectLater(
        state.acceptAssignment(assignment),
        throwsA(isA<FormatException>()),
      );
      expect(state.activeTrip, isNull);
      state.dispose();
    },
  );

  test('Google Maps links reject invalid coordinates', () {
    expect(
      () => NavigationLinks.googleMapsDirections(
        origin: const GeoCoordinate(latitude: 91, longitude: 0),
        destination: const GeoCoordinate(latitude: 0, longitude: 0),
      ),
      throwsFormatException,
    );
  });

  test('OSRM route response is parsed into geometry and metrics', () async {
    final service = OsrmDirectionsService(
      client: MockClient((request) async {
        expect(request.url.host, 'router.project-osrm.org');
        expect(request.url.path, contains('/route/v1/driving/'));
        return http.Response(
          jsonEncode({
            'code': 'Ok',
            'routes': [
              {
                'distance': 1250.5,
                'duration': 240.4,
                'geometry': {
                  'coordinates': [
                    [78.0, 17.0],
                    [78.5, 17.5],
                    [79.0, 18.0],
                  ],
                },
              },
            ],
          }),
          200,
        );
      }),
    );
    final route = await service.getDrivingRoute(
      origin: const GeoCoordinate(latitude: 17, longitude: 78),
      destination: const GeoCoordinate(latitude: 18, longitude: 79),
    );
    expect(route.distanceMeters, 1251);
    expect(route.durationSeconds, 240);
    expect(route.points, const [
      GeoCoordinate(latitude: 17, longitude: 78),
      GeoCoordinate(latitude: 17.5, longitude: 78.5),
      GeoCoordinate(latitude: 18, longitude: 79),
    ]);
  });

  test('OSRM route failures are reported clearly', () async {
    final service = OsrmDirectionsService(
      client: MockClient(
        (_) async => http.Response(
          jsonEncode({'code': 'NoRoute', 'message': 'No route found.'}),
          200,
        ),
      ),
    );
    await expectLater(
      service.getDrivingRoute(
        origin: const GeoCoordinate(latitude: 17, longitude: 78),
        destination: const GeoCoordinate(latitude: 18, longitude: 79),
      ),
      throwsA(
        isA<DirectionsException>().having(
          (error) => error.message,
          'message',
          contains('OSRM could not calculate this route'),
        ),
      ),
    );
  });

  test('OSRM HTTP errors are reported clearly', () async {
    final service = OsrmDirectionsService(
      client: MockClient((_) async => http.Response('Unavailable', 503)),
    );
    await expectLater(
      service.getDrivingRoute(
        origin: const GeoCoordinate(latitude: 17, longitude: 78),
        destination: const GeoCoordinate(latitude: 18, longitude: 79),
      ),
      throwsA(
        isA<DirectionsException>().having(
          (error) => error.message,
          'message',
          contains('OSRM routing request failed (503)'),
        ),
      ),
    );
  });

  testWidgets('dashboard has no fabricated dispatch assignments', (
    tester,
  ) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));
    expect(find.text('No Active Trip'), findsOneWidget);
    expect(find.text('Quick actions'), findsOneWidget);
    expect(find.text('Home'), findsOneWidget);
    expect(_navigationItem('Assignments'), findsOneWidget);
    expect(find.text('History'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);

    await tester.tap(_navigationItem('Assignments'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('No bookings are assigned to you yet'),
      findsOneWidget,
    );
    expect(find.textContaining('DEMO'), findsNothing);
  });

  testWidgets('driver gate asks for a real sign-in when nobody is signed in', (tester) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          assignmentRepository: LocalAssignmentRepository.empty(),
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sign in with your driver account to see your assignments.'), findsOneWidget);
    expect(_navigationItem('Assignments'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('empty dispatch screen scales and fits phone widths', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 800);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));
    final layoutError = tester.takeException();
    expect(layoutError, isNull);
    await tester.tap(_navigationItem('Assignments'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);

    final title = tester.widget<Text>(find.text('Dispatches & Missions'));
    expect(title.style!.fontSize, closeTo(18, 0.01));
    expect(
      find.textContaining('No bookings are assigned to you yet'),
      findsOneWidget,
    );

    tester.view.physicalSize = const Size(800, 800);
    await tester.pumpAndSettle();

    final wideTitle = tester.widget<Text>(find.text('Dispatches & Missions'));
    expect(wideTitle.style!.fontSize, closeTo(24, 0.01));
    expect(tester.takeException(), isNull);
  });

  testWidgets('home dashboard uses readable fonts and fits phone width', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 720);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));
    expect(tester.takeException(), isNull);

    final brandText = tester.widget<Text>(find.text('Ambulance First'));
    final noTripText = tester.widget<Text>(find.text('No Active Trip'));
    final quickActionsText = tester.widget<Text>(
      find.text('Quick actions').first,
    );
    final brandSpan = brandText.textSpan! as TextSpan;
    final brandName = brandSpan.children!.first as TextSpan;
    expect(brandName.style!.fontSize, greaterThanOrEqualTo(19));
    expect(noTripText.style!.fontSize, greaterThanOrEqualTo(19));
    expect(quickActionsText.style!.fontSize, greaterThanOrEqualTo(17));
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'dashboard shows unavailable GPS without fabricating coordinates',
    (tester) async {
      await tester.pumpWidget(
        ChangeNotifierProvider(
          create: (_) => DriverState(
            tripPersistence: MemoryTripPersistence(),
            locationService: FakeDriverLocationService(
              error: const DriverLocationException(
                'Location permission denied.',
              ),
            ),
            directionsService: FakeDirectionsService(),
          ),
          child: const AmbulanceFirstApp(showSessionSelection: false),
        ),
      );
      await tester.pumpAndSettle(const Duration(seconds: 2));
      expect(find.text('No current GPS fix'), findsOneWidget);
      expect(find.text('Unavailable'), findsOneWidget);
      expect(find.text('Demo data'), findsNothing);
      final locationSharing = find.text('Location sharing');
      await tester.ensureVisible(locationSharing);
      await tester.pumpAndSettle();
      await tester.tap(locationSharing);
      await tester.pumpAndSettle();

      expect(find.text('Location Sharing'), findsOneWidget);
      expect(find.text('Refresh location'), findsOneWidget);
      expect(find.textContaining('17.420000'), findsNothing);
    },
  );

  testWidgets('dashboard refreshes device GPS every nine seconds', (
    tester,
  ) async {
    final location = FakeDriverLocationService();
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: location,
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pumpAndSettle();

    final initialRequestCount = location.requestCount;
    expect(initialRequestCount, greaterThan(0));
    expect(find.text('17.01000, 78.02000'), findsOneWidget);

    await tester.pump(const Duration(seconds: 9));
    await tester.pump();

    expect(location.requestCount, greaterThan(initialRequestCount));
    expect(location.permissionRequests.last, isFalse);
    expect(tester.takeException(), isNull);
  });

  testWidgets('GPS freshness screen refreshes every nine seconds', (
    tester,
  ) async {
    var refreshCount = 0;
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: MaterialApp(
          home: GpsFreshnessScreen(
            refreshForTesting: () async {
              refreshCount++;
            },
          ),
        ),
      ),
    );
    await tester.pump();

    expect(refreshCount, 1);
    expect(find.textContaining('Next refresh in 9 seconds'), findsOneWidget);

    await tester.pump(const Duration(seconds: 9));

    expect(refreshCount, 2);
    expect(find.textContaining('Next refresh in 9 seconds'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('location sharing opens the active booking map', (tester) async {
    final previousMapPlatform = MapLibrePlatform.instance;
    MapLibrePlatform.instance = _TestMapLibrePlatform();
    addTearDown(() => MapLibrePlatform.instance = previousMapPlatform);

    final assignment = makeAssignment();
    final state = makeState(
      assignment: assignment,
      persistence: MemoryTripPersistence(),
    );
    await state.ready;
    await state.acceptAssignment(assignment);
    final observedAt = DateTime.now().toUtc();
    const coordinate = GeoCoordinate(latitude: 17.22, longitude: 78.33);
    await state.recordDeviceGpsObservation(coordinate, observedAt: observedAt);

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pumpAndSettle();
    final locationSharing = find.text('Location sharing');
    await tester.ensureVisible(locationSharing);
    await tester.pumpAndSettle();
    await tester.tap(locationSharing);
    await tester.pumpAndSettle(const Duration(seconds: 2));

    expect(find.text('AF-123'), findsOneWidget);
    expect(find.text('Pickup Location'), findsOneWidget);
    expect(find.text('Destination Facility'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });

  testWidgets('GPS freshness opens live telemetry diagnostics', (tester) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));
    final gpsFreshness = find.text('GPS freshness');
    await tester.ensureVisible(gpsFreshness);
    await tester.pumpAndSettle();
    await tester.tap(gpsFreshness);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));

    expect(find.text('Live Location Telemetry'), findsOneWidget);
    expect(find.text('GPS FIX FRESHNESS'), findsOneWidget);
    expect(find.text('Device GPS'), findsOneWidget);
    expect(find.text('SIMULATED'), findsNothing);
    expect(find.byType(FilledButton), findsOneWidget);
    expect(find.textContaining('LATITUDE / LONGITUDE'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('vehicle readiness opens the categorized inventory screen', (
    tester,
  ) async {
    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => DriverState(
          tripPersistence: MemoryTripPersistence(),
          locationService: FakeDriverLocationService(),
          directionsService: FakeDirectionsService(),
        ),
        child: const AmbulanceFirstApp(showSessionSelection: false),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));
    final vehicleReadiness = find.text('Vehicle readiness');
    await tester.ensureVisible(vehicleReadiness);
    await tester.pumpAndSettle();
    await tester.tap(vehicleReadiness);
    await tester.pumpAndSettle();

    expect(find.text('Vehicle Readiness & Inventory'), findsOneWidget);
    expect(find.text('ALS Drug & Medicine Formulary Audit'), findsOneWidget);
    expect(find.text('Portable O2 Cylinder (Size D)'), findsOneWidget);

    await tester.tap(find.text('Medications'));
    await tester.pumpAndSettle();
    expect(find.text('Emergency ALS Medication Safe'), findsOneWidget);
    expect(find.text('Portable O2 Cylinder (Size D)'), findsNothing);

    await tester.tap(find.text('Audit Checklist  ›'));
    await tester.pumpAndSettle();
    expect(find.text('ALS Drug Formulary Audit'), findsOneWidget);
    // Nothing is pre-filled: every drug starts unchecked.
    expect(find.text('0 / 42'), findsOneWidget);
    expect(find.text('Verify All 42 Mandatory'), findsOneWidget);
    expect(find.text('Commit ALS Drug Audit'), findsOneWidget);
    await tester.ensureVisible(find.text('Transfer Only (T)'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Transfer Only (T)'));
    await tester.pumpAndSettle();
    expect(find.text('Showing 8 of 54 drugs'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('readiness review requires a description for unavailable items', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const MaterialApp(home: InventoryScreen()));
    await tester.tap(find.text('Pre-shift checklist'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Review readiness'));
    await tester.pumpAndSettle();

    expect(find.text('Items marked unavailable:'), findsOneWidget);
    final submitButton = find.widgetWithText(FilledButton, 'Submit readiness');
    expect(tester.widget<FilledButton>(submitButton).onPressed, isNull);

    await tester.enterText(
      find.byKey(const Key('readiness-review-description')),
      'Replace the missing medical supplies before dispatch.',
    );
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(submitButton).onPressed, isNotNull);
    await tester.tap(submitButton);
    await tester.pumpAndSettle();

    // The review is sent to the server; the test has none, so the driver is told it was not sent.
    expect(find.byType(SnackBar), findsOneWidget);
    expect(find.textContaining('ot sent'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('external navigation mode shows route details', (tester) async {
    final assignment = makeAssignment();
    final state = DriverState(
      assignments: [assignment],
      tripPersistence: MemoryTripPersistence(),
      locationService: FakeDriverLocationService(),
      directionsService: FakeDirectionsService(),
    );
    await state.ready;
    await state.acceptAssignment(assignment);

    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: ActiveTripScreen(useExternalMap: true)),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.text('Route map'), findsOneWidget);
    expect(find.textContaining('To pickup:'), findsOneWidget);
    expect(find.textContaining('GPS Fresh · device'), findsOneWidget);
    expect(
      find.textContaining('GPS Fresh · device · 17.01000, 78.02000'),
      findsOneWidget,
    );
    expect(find.text('Open navigation app'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
}
