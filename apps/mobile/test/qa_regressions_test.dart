// Bugs found while testing the whole app by hand (December 2026).
import 'dart:async';
import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/customer_role/state/app_state.dart' as customer;
import 'package:ambulance_first_unified/driver_role/models/models.dart';
import 'package:ambulance_first_unified/driver_role/services/assignment_repository.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_location_service.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_session.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_state.dart';
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

AfBooking booking({String status = AfStatus.allocated, String driver = 'DRV-1', String? response, int revision = 1}) =>
    AfBooking.fromJson({
      ...AfBooking(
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
            id: 'al-1', vehicleId: 'VEH-1', vehicleNumber: 'TS-1', tier: 'ALS', driverId: driver, driverName: 'Dev',
            allocatedAt: '2026-12-23T05:00:00Z', allocatedBy: 'Ops', driverResponse: response),
      ).toJson(),
      'revision': revision,
    });

/// The phone's GPS: [current] answers a single request, [moves] is the running stream.
class FakeGps implements DriverLocationService {
  Future<GeoCoordinate> Function() current =
      () async => const GeoCoordinate(latitude: 17.40, longitude: 78.40);
  final moves = StreamController<GeoCoordinate>.broadcast();
  @override
  Future<GeoCoordinate> getCurrentLocation({bool requestPermission = true}) => current();
  @override
  Stream<GeoCoordinate> positionStream() => moves.stream;
}

Future<void> settle() async {
  for (var i = 0; i < 40; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late List<http.Request> sent;
  late FutureOr<http.Response> Function(http.Request) answer;
  late List<Map<String, dynamic>> onServer;

  http.Response json(int status, Object body, {Map<String, String> headers = const {}}) =>
      http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json', ...headers});

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    AfBus.connectSocket = (_) => null;
    AfApi.serverAhead = Duration.zero;
    AfSession.signOut();
    await AfBus.instance.resetForTest();
    sent = [];
    onServer = [];
    answer = (req) => req.url.path == '/api/v1/bookings' ? json(200, {'bookings': onServer}) : json(200, {});
    AfApi.baseUrl = 'https://api.test';
    AfSession.accessToken = 'access-1';
    AfSession.refreshToken = 'refresh-1';
    AfApi.client = MockClient((req) async {
      sent.add(req);
      return answer(req);
    });
  });

  tearDown(() {
    AfApi.onSessionEnded = null;
    AfApi.baseUrl = '';
    AfApi.client = http.Client();
    AfSession.signOut();
  });

  test('declining sends "declined", not an emptied allocation (the server refused that)', () async {
    onServer = [booking().toJson()];
    final repo = SharedBusAssignmentRepository();
    addTearDown(repo.dispose);
    await AfBus.instance.ready;
    await settle();
    answer = (req) => json(200, booking(status: AfStatus.allocationPending, response: 'DECLINED', revision: 2).toJson());
    await repo.recordDriverResponse(driverId: 'DRV-1', bookingId: 'srv-1', response: DriverResponse.declined);
    final change = (jsonDecode(sent.lastWhere((r) => r.method == 'PATCH').body) as Map)['booking'] as Map;
    expect(change['status'], AfStatus.allocationPending);
    expect((change['allocation'] as Map)['driverResponse'], 'DECLINED');
    expect(change['allocation'], isNot(contains('driverId')));
  });

  test('a web page instead of an answer (tunnel down) is a clear message, not a crash', () async {
    answer = (_) => http.Response('<html>502 Bad gateway</html>', 502);
    await expectLater(AfApi.authed('GET', '/api/v1/bookings'),
        throwsA(isA<AfApiException>().having((e) => e.message, 'message', contains('not reachable'))));
    await AfBus.instance.refresh();
    expect(AfBus.instance.lastError.value, contains('not reachable'));
  });

  test('losing the connection during a token refresh keeps the session; a refused refresh ends it', () async {
    var ended = 0;
    AfApi.onSessionEnded = () => ended++;
    answer = (req) => req.url.path.endsWith('/refresh') ? throw http.ClientException('offline') : json(401, {'detail': 'expired'});
    await expectLater(AfApi.authed('GET', '/api/v1/bookings'),
        throwsA(isA<AfApiException>().having((e) => e.status, 'status', 0)));
    expect(ended, 0);
    expect(AfSession.refreshToken, 'refresh-1');
    answer = (_) => json(401, {'detail': 'Session expired, please sign in again'});
    await expectLater(AfApi.authed('GET', '/api/v1/bookings'), throwsA(isA<AfApiException>()));
    expect(ended, 1);
  });

  test('a phone with a wrong clock still shows a fresh GPS fix as fresh', () async {
    final server = DateTime.now().toUtc().add(const Duration(minutes: 7));
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    String two(int n) => n.toString().padLeft(2, '0');
    final date = 'Wed, ${two(server.day)} ${months[server.month - 1]} ${server.year} '
        '${two(server.hour)}:${two(server.minute)}:${two(server.second)} GMT';
    answer = (_) => json(200, {'bookings': <Object>[]}, headers: {'date': date});
    await AfBus.instance.refresh();
    AfBus.instance.receiveForTest(jsonEncode({
      'type': 'location', 'bookingId': 'srv-1', 'driverId': 'DRV-1', 'lat': 17.4, 'lng': 78.4,
      'observedAt': server.toIso8601String(),
    }));
    final seen = AfBus.instance.liveFix('srv-1')!.seenAt;
    expect(DateTime.now().difference(seen).abs(), lessThan(const Duration(seconds: 5)));
  });

  test('after a reassignment the first ambulance is no longer shown', () async {
    onServer = [booking(response: 'ACCEPTED').toJson()];
    await AfBus.instance.refresh();
    AfBus.instance.receiveForTest(
        jsonEncode({'type': 'location', 'bookingId': 'srv-1', 'driverId': 'DRV-1', 'lat': 17.4, 'lng': 78.4}));
    expect(AfBus.instance.liveFix('srv-1'), isNotNull);
    AfBus.instance.receiveForTest(
        jsonEncode({'type': 'booking.changed', 'booking': booking(driver: 'DRV-2', revision: 2).toJson()}));
    expect(AfBus.instance.liveFix('srv-1'), isNull);
  });

  test('a guest who signs up mid-booking gets the live socket', () async {
    AfSession.accessToken = null;
    var opened = 0;
    AfBus.connectSocket = (_) {
      opened++;
      return null;
    };
    void listener() {}
    AfBus.instance.addListener(listener);
    addTearDown(() => AfBus.instance.removeListener(listener));
    expect(opened, 0);
    AfSession.accessToken = 'access-1';
    answer = (req) => req.method == 'POST' ? json(201, booking().toJson()) : json(200, {'bookings': onServer});
    await AfBus.instance.upsert(booking());
    expect(opened, greaterThan(0));
  });

  Future<(DriverState, FakeGps)> driver() async {
    final gps = FakeGps();
    final repo = SharedBusAssignmentRepository();
    final state = DriverState(assignmentRepository: repo, locationService: gps);
    addTearDown(() {
      state.dispose();
      repo.dispose();
    });
    await state.startSession(DriverSession(id: 'DRV-1', profile: state.profile, assignments: const []));
    await settle();
    return (state, gps);
  }

  test('going off duty with no connection keeps the driver on duty and says so', () async {
    final (state, _) = await driver();
    answer = (_) => throw http.ClientException('offline');
    await state.toggleDuty();
    expect(state.isOnDuty, isTrue);
    expect(state.dutyError, contains('No connection'));
    answer = (_) => json(200, {'status': 'offline'});
    await state.toggleDuty();
    expect(state.isOnDuty, isFalse);
  });

  test('a trip started with no GPS signal sends its position as soon as there is one', () async {
    onServer = [booking(status: AfStatus.enRoutePickup, response: 'ACCEPTED').toJson()];
    final (state, gps) = await driver();
    expect(state.activeTrip, isNotNull);
    gps.current = () async => throw const DriverLocationException('no fix', noFix: true);
    await state.startNavigationUpdates();
    await Future<void>.delayed(const Duration(seconds: 3)); // the last duty fix was a moment ago
    sent.clear();
    gps.moves.add(const GeoCoordinate(latitude: 17.51, longitude: 78.51));
    await settle();
    final fixes = sent.where((r) => r.url.path.endsWith('/drivers/me/location')).map((r) => jsonDecode(r.body) as Map);
    expect(fixes.map((f) => f['lat']), contains(17.51));
    expect(state.activeTrip!.driverLocation?.latitude, 17.51);
  });

  test('a request whose answer was lost is sent again with the same id; a new request gets a new one', () async {
    final ids = <String>[];
    var lost = 1;
    AfApi.client = MockClient((req) async {
      if (req.method != 'POST' || req.url.path != '/api/v1/bookings') return http.Response('{"bookings":[]}', 200);
      final b = Map<String, dynamic>.from((jsonDecode(req.body) as Map)['booking'] as Map);
      ids.add(b['id'] as String);
      if (lost-- > 0) throw http.ClientException('connection lost');
      return http.Response(jsonEncode({...b, 'id': 'srv-${ids.length}', 'reference': 'AF-1', 'revision': 1}), 201);
    });
    AfApi.baseUrl = 'https://api.test';
    AfSession.accessToken = 'access';
    addTearDown(() {
      AfApi.baseUrl = '';
      AfSession.accessToken = null;
    });
    await AfBus.instance.resetForTest();
    final app = customer.AppState()..customerId = 'CUS-1001';
    app.updateWizardDraft(patientName: 'Test Patient', patientAge: '68', pickupAddress: 'Road 12', pickupCity: 'Hyderabad',
        destinationAddress: 'City Hospital', destinationCity: 'Hyderabad');
    expect(await app.submitWizardRequest(), isFalse);
    await Future<void>.delayed(const Duration(milliseconds: 5));
    expect(await app.submitWizardRequest(), isTrue);
    await Future<void>.delayed(const Duration(milliseconds: 5));
    expect(await app.submitWizardRequest(), isTrue);
    expect(ids, hasLength(3));
    expect(ids[1], ids[0]);
    expect(ids[2], isNot(ids[0]));
  });
}
