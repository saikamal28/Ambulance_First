import 'dart:convert';

import 'package:ambulance_first_unified/customer_role/models/booking.dart';
import 'package:ambulance_first_unified/customer_role/state/customer_bus_adapter.dart';
import 'package:ambulance_first_unified/customer_role/widgets/live_trip_geometry.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:ambulance_first_unified/customer_role/widgets/live_trip_map.dart';
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_places.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';

String fix(String bookingId, double lat, double lng, {String? at, double? heading}) => jsonEncode({
      'type': 'location',
      'bookingId': bookingId,
      'driverId': 'AF-DRV-049',
      'lat': lat,
      'lng': lng,
      'headingDegrees': heading,
      'observedAt': at ?? DateTime.now().toUtc().toIso8601String(),
    });

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    AfBus.connectSocket = (_) => null;
    await AfBus.instance.resetForTest();
  });

  group('geometry', () {
    test('bearing points the way the ambulance drives', () {
      const a = LatLng(17.40, 78.40);
      expect(LiveTripGeometry.bearing(a, const LatLng(17.41, 78.40)), closeTo(0, 0.5)); // north
      expect(LiveTripGeometry.bearing(a, const LatLng(17.40, 78.41)), closeTo(90, 0.5)); // east
      expect(LiveTripGeometry.bearing(a, const LatLng(17.39, 78.40)), closeTo(180, 0.5)); // south
    });

    test('turning takes the short way round', () {
      expect(LiveTripGeometry.lerpAngle(350, 10, 0.5), closeTo(0, 1e-9));
      expect(LiveTripGeometry.lerpAngle(10, 350, 0.5), closeTo(0, 1e-9));
      expect(LiveTripGeometry.lerpAngle(90, 180, 0.5), closeTo(135, 1e-9));
    });

    test('the road ahead starts where the ambulance is', () {
      const road = [LatLng(17.40, 78.40), LatLng(17.41, 78.40), LatLng(17.41, 78.42)];
      final ahead = LiveTripGeometry.ahead(road, const LatLng(17.405, 78.4001));
      expect(ahead.length, 3);
      expect(ahead.first.latitude, closeTo(17.405, 1e-6));
      expect(ahead.last, road.last);
      final later = LiveTripGeometry.ahead(road, const LatLng(17.4101, 78.41));
      expect(later.length, 2); // first leg is behind it
      expect(LiveTripGeometry.snap(road, const LatLng(17.405, 78.40)).offRoadMeters, lessThan(1));
      expect(LiveTripGeometry.length(road), closeTo(1112 + 2122, 30));
    });
  });

  group('live fixes on the bus', () {
    test('a location message is kept per booking, newest wins', () {
      final bus = AfBus.instance;
      var pings = 0;
      bus.locationPings.addListener(() => pings++);
      bus.receiveForTest(fix('b-1', 17.42, 78.44, at: '2026-12-16T05:00:10Z', heading: 90));
      expect(bus.liveFix('b-1')!.lat, 17.42);
      expect(bus.liveFix('b-1')!.headingDegrees, 90);
      bus.receiveForTest(fix('b-1', 17.40, 78.40, at: '2026-12-16T05:00:00Z')); // older, arrived late
      expect(bus.liveFix('b-1')!.lat, 17.42);
      bus.receiveForTest(fix('b-1', 17.43, 78.45, at: '2026-12-16T05:00:13Z'));
      expect(bus.liveFix('b-1')!.lat, 17.43);
      expect(bus.liveFix('other'), isNull);
      expect(pings, 2);
      bus.receiveForTest('{"type":"location","lat":1}'); // no booking: ignored
      expect(pings, 2);
    });
  });

  group('when the customer can track', () {
    AfBooking booking(String status, {String? response}) => AfBooking(
          id: 'b-9',
          reference: 'AF-2026-9',
          serviceLine: 'TRANSPORT',
          serviceType: 'ROAD',
          status: status,
          customer: const AfPerson(id: 'CUS-1001', name: 'Ashok Kumar', phone: '+91 98765 43210'),
          patient: const AfPatient(name: 'Ramesh', age: 68, gender: 'Male'),
          pickup: const AfPlace(address: 'Banjara Hills', city: 'Hyderabad'),
          allocation: AfAllocation(
            id: 'AL-9',
            vehicleId: 'VEH-049',
            vehicleNumber: 'DEMO-049',
            tier: 'ALS',
            driverId: 'AF-DRV-049',
            driverName: 'Liam Scott',
            allocatedAt: '2026-12-16T08:00:00Z',
            allocatedBy: 'Ops',
            driverResponse: response,
          ),
        );

    test('from the moment the driver accepts, not before', () {
      expect(bookingDataFromAf(booking(AfStatus.allocated)).canTrackLive, isFalse);
      final accepted = bookingDataFromAf(booking(AfStatus.driverAssigned, response: 'ACCEPTED'));
      expect(accepted.status, BookingStatus.scheduled);
      expect(accepted.driverAcceptedNotStarted, isTrue);
      expect(accepted.canTrackLive, isTrue);
      final moving = bookingDataFromAf(booking(AfStatus.enRoutePickup, response: 'ACCEPTED'));
      expect(moving.canTrackLive, isTrue);
      expect(moving.driverAcceptedNotStarted, isFalse);
    });

    test('arrival clock reads like a phone clock', () {
      const eta = LiveTripEta(minutes: 12, km: 4.2, estimated: false);
      expect(eta.arrivalClock(DateTime(2026, 12, 16, 22, 50)), '11:02 PM');
      expect(eta.arrivalClock(DateTime(2026, 12, 16, 11, 55)), '12:07 PM');
      expect(eta.distanceLabel, '4.2 km');
    });
  });

  group('map', () {
    late List<List<double>> asked;

    setUp(() {
      asked = [];
      LiveTripMap.fetchRoute = (a, b, c, d) async {
        asked.add([a, b, c, d]);
        return AfRouteInfo(distanceKm: 2.0, durationMinutes: 10, source: 'OSRM', points: [
          [a, b],
          [17.43, 78.43],
          [c, d],
        ]);
      };
    });

    Future<LiveTripEta?> pump(WidgetTester tester, {bool onBoard = false}) async {
      LiveTripEta? eta;
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: LiveTripMap(
            bookingId: 'b-2',
            pickup: const LatLng(17.4239, 78.4335),
            destination: const LatLng(17.4156, 78.4125),
            headingToDestination: onBoard,
            reduceMotion: true,
            onEta: (e) => eta = e,
          ),
        ),
      ));
      await tester.pump();
      return eta;
    }

    testWidgets('waits for GPS without inventing a position', (tester) async {
      await pump(tester);
      expect(find.text('Waiting for ambulance GPS'), findsOneWidget);
      expect(find.byKey(const ValueKey('live-ambulance')), findsNothing);
      expect(asked, isEmpty);
    });

    testWidgets('shows the ambulance, routes it to the pickup and gives a time', (tester) async {
      LiveTripEta? eta;
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: LiveTripMap(
            bookingId: 'b-2',
            pickup: const LatLng(17.4239, 78.4335),
            destination: const LatLng(17.4156, 78.4125),
            headingToDestination: false,
            reduceMotion: true,
            onEta: (e) => eta = e,
          ),
        ),
      ));
      AfBus.instance.receiveForTest(fix('b-2', 17.44, 78.44));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.byKey(const ValueKey('live-ambulance')), findsOneWidget);
      expect(find.text('Live'), findsOneWidget);
      expect(asked.single, [17.44, 78.44, 17.4239, 78.4335]); // to the pickup before the patient is on board
      expect(eta, isNotNull);
      expect(eta!.minutes, 10);
      expect(eta!.label, contains('10 min'));
      // Google Maps-style card: minutes, distance and the clock time of arrival
      expect(find.byKey(const ValueKey('live-eta-card')), findsOneWidget);
      expect(find.textContaining('Reaches your pickup at'), findsOneWidget);
    });

    testWidgets('after pickup the route goes to the destination', (tester) async {
      await pump(tester, onBoard: true);
      AfBus.instance.receiveForTest(fix('b-2', 17.42, 78.43));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(asked.single.sublist(2), [17.4156, 78.4125]);
    });

    testWidgets('an old fix is shown as last seen', (tester) async {
      await pump(tester);
      final old = DateTime.now().toUtc().subtract(const Duration(minutes: 3)).toIso8601String();
      AfBus.instance.receiveForTest(fix('b-2', 17.44, 78.44, at: old));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('Last seen 3 min ago'), findsOneWidget);
    });

    testWidgets('the marker glides between fixes', (tester) async {
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: LiveTripMap(
            bookingId: 'b-3',
            pickup: const LatLng(17.4239, 78.4335),
            headingToDestination: false,
          ),
        ),
      ));
      AfBus.instance.receiveForTest(fix('b-3', 17.4400, 78.4400));
      await tester.pump();
      await tester.pump(const Duration(seconds: 3));
      AfBus.instance.receiveForTest(fix('b-3', 17.4410, 78.4400));
      await tester.pump();
      final marker = find.byKey(const ValueKey('live-ambulance'));
      final start = tester.getCenter(marker);
      await tester.pump(const Duration(milliseconds: 300)); // part way through the glide (fixes came at once: 0.8 s glide)
      final mid = tester.getCenter(marker);
      await tester.pump(const Duration(seconds: 4));
      final end = tester.getCenter(marker);
      expect(mid.dy, lessThan(start.dy)); // moving north (up the screen)
      expect(end.dy, lessThan(mid.dy));
      await tester.pumpWidget(const SizedBox());
    });
  });
}
