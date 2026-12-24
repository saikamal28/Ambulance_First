import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/driver_role/models/models.dart';
import 'package:ambulance_first_unified/driver_role/services/assignment_repository.dart';
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

AfBooking booking({required String status, String? response, String? stage}) => AfBooking(
      id: 'srv-1',
      reference: 'AF-2026-000001',
      serviceLine: 'TRANSPORT',
      serviceType: 'ROAD',
      status: status,
      customer: const AfPerson(id: 'CUS-1', name: 'Asha', phone: '+91 90000 00000'),
      patient: const AfPatient(name: 'Ramesh', age: 68, gender: 'Male'),
      pickup: const AfPlace(address: 'Banjara Hills', city: 'Hyderabad', lat: 17.42, lng: 78.43),
      destination: const AfPlace(address: 'City Hospital', city: 'Hyderabad', lat: 17.41, lng: 78.41),
      allocation: AfAllocation(
        id: 'al-1',
        vehicleId: 'VEH-1', vehicleNumber: 'TS-1', tier: 'ALS', driverId: 'DRV-1', driverName: 'Dev',
        allocatedAt: '2026-12-23T05:00:00Z', allocatedBy: 'Ops', driverResponse: response),
      trip: stage == null ? null : AfTrip(stage: stage),
    );

Future<void> settle() async {
  for (var i = 0; i < 20; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Map<String, dynamic> server;
  late List<Map<String, dynamic>> patches;
  String? refuse;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    AfBus.connectSocket = (_) => null;
    AfSession.signOut();
    await AfBus.instance.resetForTest();
    patches = [];
    refuse = null;
    AfApi.baseUrl = 'https://api.test';
    AfSession.accessToken = 'access-1';
    AfSession.refreshToken = 'refresh-1';
    AfApi.client = MockClient((req) async {
      http.Response json(int status, Object body) =>
          http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});
      if (req.method == 'PATCH') {
        final body = jsonDecode(req.body) as Map<String, dynamic>;
        patches.add(body);
        if (refuse != null) return json(409, {'detail': refuse});
        final change = body['booking'] as Map<String, dynamic>;
        for (final e in change.entries) {
          server[e.key] = e.value is Map && server[e.key] is Map
              ? {...server[e.key] as Map, ...e.value as Map}
              : e.value;
        }
        server['revision'] = (server['revision'] as int) + 1;
        return json(200, server);
      }
      if (req.url.path == '/api/v1/bookings') return json(200, {'bookings': [server]});
      return json(200, server);
    });
  });

  tearDown(() {
    AfApi.baseUrl = '';
    AfApi.client = http.Client();
    AfSession.signOut();
  });

  Future<SharedBusAssignmentRepository> open(AfBooking b) async {
    server = jsonDecode(jsonEncode(b.toJson())) as Map<String, dynamic>;
    final repo = SharedBusAssignmentRepository();
    addTearDown(repo.dispose);
    await AfBus.instance.ready;
    await settle();
    return repo;
  }

  test('a trip under way comes back from the server at the stage it had reached', () async {
    final repo = await open(booking(status: AfStatus.patientOnBoard, response: 'ACCEPTED', stage: AfTripStage.inTransit));
    final trip = repo.runningTrip('DRV-1');
    expect(trip, isNotNull);
    expect(trip!.stage, TripStage.inTransit);
    expect(repo.runningTrip('DRV-2'), isNull);
  });

  test('a refused answer is not kept as accepted', () async {
    final repo = await open(booking(status: AfStatus.allocated));
    refuse = 'That trip was given to another driver';
    await expectLater(
      repo.recordDriverResponse(driverId: 'DRV-1', bookingId: 'srv-1', response: DriverResponse.accepted),
      throwsA(isA<StateError>().having((e) => e.message, 'message', refuse)),
    );
    expect(repo.assignmentForDriver('DRV-1', 'srv-1')!.driverResponse, isNull);
  });

  test('GPS fixes do not send the booking again, only a new stage does', () async {
    final repo = await open(booking(status: AfStatus.enRoutePickup, response: 'ACCEPTED', stage: AfTripStage.enRoutePickup));
    final trip = repo.runningTrip('DRV-1')!;
    for (var i = 0; i < 5; i++) {
      trip.recordDriverLocation(const GeoCoordinate(latitude: 17.42, longitude: 78.43),
          source: GpsObservationSource.device, observedAt: DateTime.now());
      await repo.publishTripUpdate(driverId: 'DRV-1', trip: trip);
    }
    expect(patches, isEmpty);
    trip.stage = TripStage.arrivedAtPickup;
    await repo.publishTripUpdate(driverId: 'DRV-1', trip: trip);
    expect(patches, hasLength(1));
  });
}
