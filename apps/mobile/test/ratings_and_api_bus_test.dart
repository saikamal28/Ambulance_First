import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/driver_role/screens/ratings_screen.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_ratings.dart';
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

AfBooking completedTrip(String id, String driverId) => AfBooking(
      id: id,
      reference: 'AF-2026-$id',
      serviceLine: 'TRANSPORT',
      serviceType: 'ROAD',
      status: AfStatus.completed,
      customer: const AfPerson(id: 'CUS-1001', name: 'Ashok Kumar', phone: '+91 98765 43210'),
      patient: const AfPatient(name: 'Ramesh', age: 68, gender: 'Male'),
      pickup: const AfPlace(address: 'Banjara Hills', city: 'Hyderabad'),
      allocation: AfAllocation(
        id: 'AL-$id',
        vehicleId: 'VEH-049',
        vehicleNumber: 'DEMO-049',
        tier: 'ALS',
        driverId: driverId,
        driverName: 'Liam Scott',
        allocatedAt: '2026-12-14T08:00:00Z',
        allocatedBy: 'Imran Khan',
      ),
    );

Future<void> pumpMicrotasks() async {
  for (var i = 0; i < 10; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    AfApi.baseUrl = '';
    AfApi.client = http.Client();
    AfBus.connectSocket = (_) => null; // no network in tests
    AfSession.signOut();
    await AfBus.instance.resetForTest();
  });

  group('demo mode (bookings on the device)', () {
    test('a customer review reaches the driver and hidden ones are left out', () async {
      final bus = AfBus.instance;
      await bus.upsert(completedTrip('T1', 'AF-DRV-049'));
      await bus.upsert(completedTrip('T2', 'AF-DRV-049'));
      await bus.upsert(completedTrip('T3', 'AF-DRV-072'));

      expect(
        await bus.submitReview('T1', AfReview(rating: 5, tags: ['ON_TIME', 'CARING_CREW'], comment: 'Very calm'),
            event: AfEvent(type: 'TRIP_REVIEWED', actorRole: 'CUSTOMER')),
        isNull,
      );
      await bus.submitReview('T2', AfReview(rating: 3, tags: ['LATE']),
          event: AfEvent(type: 'TRIP_REVIEWED', actorRole: 'CUSTOMER'));
      await bus.submitReview('T3', AfReview(rating: 1), event: AfEvent(type: 'TRIP_REVIEWED', actorRole: 'CUSTOMER'));
      expect(bus.byId('T1')!.events.last.type, 'TRIP_REVIEWED');
      expect(bus.byId('T1')!.review!.toJson()['tags'], ['ON_TIME', 'CARING_CREW']);

      final ratings = DriverRatingsController()..bind('AF-DRV-049');
      await ratings.refresh();
      expect(ratings.summary.count, 2);
      expect(ratings.summary.average, 4.0);
      expect(ratings.summary.distribution[5], 1);
      expect(ratings.summary.reviews.first.bookingReference, isNotNull);

      // Operations hides an abusive review: it no longer counts.
      await bus.update('T2', (b) => b.review = AfReview(rating: 3, tags: ['LATE'], hidden: true),
          event: AfEvent(type: 'REVIEW_HIDDEN', actorRole: 'OPERATOR'));
      await pumpMicrotasks();
      await ratings.refresh();
      expect(ratings.summary.count, 1);
      expect(ratings.summary.average, 5.0);
      ratings.dispose();
    });

    test('the review survives a round trip through the contract', () {
      final b = completedTrip('T9', 'AF-DRV-049')..review = AfReview(rating: 4, comment: 'Good');
      final back = AfBooking.fromJson(jsonDecode(jsonEncode(b.toJson())) as Map<String, dynamic>);
      expect(back.review!.rating, 4);
      expect(back.review!.comment, 'Good');
      expect(back.review!.hidden, isFalse);
    });
  });

  test('a patch carries only the changed fields', () {
    final before = {
      'status': 'QUOTE_SENT',
      'patient': {'name': '(hidden)', 'age': 68},
      'quote': {'status': 'SENT', 'total': 2625, 'decision': null},
      'trip': {'stage': 'DISPATCHED'},
    };
    final after = {
      'status': 'CUSTOMER_ACCEPTED',
      'patient': {'name': '(hidden)', 'age': 68},
      'quote': {'status': 'ACCEPTED', 'total': 2625, 'decision': 'ACCEPTED'},
    };
    expect(AfBus.bookingPatch(before, after), {
      'status': 'CUSTOMER_ACCEPTED',
      'quote': {'status': 'ACCEPTED', 'decision': 'ACCEPTED'},
      'trip': null,
    });
  });

  group('API mode', () {
    late List<http.Request> calls;
    late Map<String, dynamic> server; // id -> booking json
    var conflictsLeft = 0;

    setUp(() {
      calls = [];
      server = {};
      conflictsLeft = 0;
      AfApi.baseUrl = 'https://api.test';
      AfSession.accessToken = 'access-1';
      AfSession.refreshToken = 'refresh-1';
      AfApi.client = MockClient((req) async {
        calls.add(req);
        http.Response json(int status, Object body) =>
            http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});
        final path = req.url.path;
        if (req.headers['Authorization'] == 'Bearer expired') {
          return json(401, {'detail': 'Session expired or invalid'});
        }
        if (path == '/api/v1/auth/refresh') {
          return json(200, {'accessToken': 'access-2', 'refreshToken': 'refresh-2'});
        }
        if (path == '/api/v1/bookings' && req.method == 'GET') {
          return json(200, {'schema': 'af.booking/v1', 'bookings': server.values.toList()});
        }
        if (path == '/api/v1/bookings' && req.method == 'POST') {
          final b = Map<String, dynamic>.from((jsonDecode(req.body) as Map)['booking'] as Map);
          b['id'] = 'srv-1';
          b['reference'] = 'AF-2026-000001';
          b['revision'] = 1;
          server['srv-1'] = b;
          return json(201, b);
        }
        final m = RegExp(r'^/api/v1/bookings/([^/]+)(/review)?$').firstMatch(path);
        if (m != null) {
          final cur = server[m[1]] as Map<String, dynamic>?;
          if (cur == null) return json(404, {'detail': 'Booking not found'});
          if (req.method == 'GET') return json(200, cur);
          if (m[2] != null) {
            final body = jsonDecode(req.body) as Map;
            cur['review'] = {...body, 'createdAt': '2026-12-14T09:00:00Z'};
            cur['revision'] = (cur['revision'] as int) + 1;
            return json(201, cur);
          }
          final body = jsonDecode(req.body) as Map;
          if (conflictsLeft > 0) {
            conflictsLeft--;
            cur['revision'] = (cur['revision'] as int) + 1; // someone else wrote meanwhile
            return json(409, {'detail': {'code': 'REVISION_CONFLICT', 'message': 'Changed by someone else'}});
          }
          if (body['baseRevision'] != cur['revision']) {
            return json(409, {'detail': {'code': 'REVISION_CONFLICT', 'message': 'stale'}});
          }
          // Same per-section merge as the server.
          final next = Map<String, dynamic>.from(cur);
          (body['booking'] as Map).forEach((k, v) {
            if (v is Map && next[k] is Map) {
              final sec = Map<String, dynamic>.from(next[k] as Map);
              v.forEach((sk, sv) => sv == null ? sec.remove(sk) : sec[sk as String] = sv);
              next[k as String] = sec;
            } else if (v == null) {
              next.remove(k);
            } else {
              next[k as String] = v;
            }
          });
          next
            ..['id'] = cur['id']
            ..['reference'] = cur['reference']
            ..['revision'] = (cur['revision'] as int) + 1;
          server[m[1]!] = next;
          return json(200, next);
        }
        return json(404, {'detail': 'nope'});
      });
    });

    test('new bookings are created on the server and found by the app id', () async {
      final bus = AfBus.instance;
      expect(bus.remote, isTrue);
      final local = completedTrip('local-1', 'AF-DRV-049')..status = AfStatus.newRequest;
      final saved = await bus.upsert(local);
      expect(saved!.id, 'srv-1');
      expect(saved.reference, 'AF-2026-000001');
      expect(bus.byId('local-1')!.id, 'srv-1');
      expect(calls.single.headers['Authorization'], 'Bearer access-1');
    });

    test('updates PATCH with baseRevision and retry on a conflict', () async {
      final bus = AfBus.instance;
      await bus.upsert(completedTrip('local-2', 'AF-DRV-049')..status = AfStatus.quoteSent);
      conflictsLeft = 1;
      final updated = await bus.update('local-2', (b) => b.status = AfStatus.customerAccepted,
          event: AfEvent(type: 'QUOTE_ACCEPTED', actorRole: 'CUSTOMER'));
      expect(updated!.status, AfStatus.customerAccepted);
      final patches = calls.where((c) => c.method == 'PATCH').toList();
      expect(patches, hasLength(2));
      final last = jsonDecode(patches.last.body) as Map;
      expect(last['baseRevision'], 2);
      expect(last['booking'], {'status': AfStatus.customerAccepted}); // only what changed
      expect(last['event'], {'type': 'QUOTE_ACCEPTED'});
    });

    test('an expired token is refreshed once and the call repeated', () async {
      AfSession.accessToken = 'expired';
      await AfBus.instance.refresh();
      expect(calls.map((c) => c.url.path), ['/api/v1/bookings', '/api/v1/auth/refresh', '/api/v1/bookings']);
      expect(AfSession.accessToken, 'access-2');
      expect(AfSession.refreshToken, 'refresh-2');
    });

    test('a review is posted to the review endpoint', () async {
      final bus = AfBus.instance;
      await bus.upsert(completedTrip('local-3', 'AF-DRV-049'));
      final err = await bus.submitReview('local-3', AfReview(rating: 4, tags: ['ON_TIME']),
          event: AfEvent(type: 'TRIP_REVIEWED', actorRole: 'CUSTOMER'));
      expect(err, isNull);
      final post = calls.lastWhere((c) => c.url.path.endsWith('/review'));
      expect(post.url.path, '/api/v1/bookings/srv-1/review');
      expect(jsonDecode(post.body), {'rating': 4, 'tags': ['ON_TIME']});
      expect(bus.byId('local-3')!.review!.rating, 4);
    });

    test('the driver ratings come from the server', () async {
      AfApi.client = MockClient((req) async => http.Response(
          jsonEncode({
            'driverId': 'AF-DRV-049',
            'summary': {
              'averageRating': 4.5,
              'ratingCount': 2,
              'completedTrips': 3,
              'distribution': {'5': 1, '4': 1, '3': 0, '2': 0, '1': 0},
              'topTags': [
                {'tag': 'ON_TIME', 'count': 2}
              ],
            },
            'reviews': [
              {'rating': 5, 'tags': ['ON_TIME'], 'comment': 'Thanks', 'createdAt': '2026-12-14T09:00:00Z',
               'bookingReference': 'AF-2026-000009'},
            ],
          }),
          200,
          headers: {'content-type': 'application/json'}));
      final ratings = DriverRatingsController();
      ratings.bind('AF-DRV-049');
      await pumpMicrotasks();
      await ratings.refresh();
      expect(ratings.summary.average, 4.5);
      expect(ratings.summary.topTags.single.key, 'ON_TIME');
      expect(ratings.summary.reviews.single.comment, 'Thanks');
      ratings.dispose();
    });
  });

  testWidgets('the driver ratings screen shows the average and the reviews', (tester) async {
    final bus = AfBus.instance;
    await tester.runAsync(() async {
      await bus.upsert(completedTrip('W1', 'AF-DRV-049')..review = AfReview(rating: 5, tags: ['SAFE_DRIVING'], comment: 'Smooth ride'));
      await bus.upsert(completedTrip('W2', 'AF-DRV-049')..review = AfReview(rating: 4));
    });
    final ratings = DriverRatingsController();
    await tester.runAsync(() async {
      ratings.bind('AF-DRV-049');
      await ratings.refresh();
    });
    await tester.pumpWidget(MaterialApp(home: RatingsScreen(ratings: ratings)));
    await tester.pump();
    expect(find.byKey(const Key('driver-average-rating')), findsOneWidget);
    expect(find.text('4.5'), findsOneWidget);
    expect(find.text('2 reviews'), findsOneWidget);
    expect(find.textContaining('Smooth ride'), findsOneWidget);
    expect(find.textContaining('Safe driving'), findsWidgets);
    ratings.dispose();
    await tester.pumpWidget(const SizedBox());
  });
}
