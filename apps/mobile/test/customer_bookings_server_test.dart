import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/customer_role/models/app_screen.dart';
import 'package:ambulance_first_unified/customer_role/models/booking.dart';
import 'package:ambulance_first_unified/customer_role/state/app_state.dart';
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

AfBooking request(String n, String status) => AfBooking(
      id: 'srv-$n',
      reference: 'AF-2026-00000$n',
      serviceLine: 'TRANSPORT',
      serviceType: 'ROAD',
      status: status,
      customer: const AfPerson(id: 'CUS-1001', name: 'Asha', phone: '+91 90000 00000'),
      patient: const AfPatient(name: 'Ramesh', age: 68, gender: 'Male'),
      pickup: const AfPlace(address: 'Banjara Hills', city: 'Hyderabad'),
    );

Future<void> settle() async {
  for (var i = 0; i < 20; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Map<String, Map<String, dynamic>> server;
  var failPost = false;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    AfBus.connectSocket = (_) => null;
    AfSession.signOut();
    await AfBus.instance.resetForTest();
    server = {};
    failPost = false;
    AfApi.baseUrl = 'https://api.test';
    AfSession.accessToken = 'access-1';
    AfSession.refreshToken = 'refresh-1';
    AfApi.client = MockClient((req) async {
      http.Response json(int status, Object body) =>
          http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});
      if (req.url.path == '/api/v1/bookings' && req.method == 'GET') {
        return json(200, {'schema': 'af.booking/v1', 'bookings': server.values.toList()});
      }
      if (req.url.path == '/api/v1/bookings' && req.method == 'POST' && failPost) {
        return json(500, {'detail': 'database unavailable'});
      }
      return json(404, {'detail': 'nope'});
    });
  });

  tearDown(() {
    AfApi.baseUrl = '';
    AfApi.client = http.Client();
    AfSession.signOut();
  });

  test('the bookings list is exactly what the server has, with its status', () async {
    for (final b in [
      request('1', AfStatus.customerAccepted), // af_bookings: confirmed
      request('2', AfStatus.verificationPending), // request only, no af_bookings row yet
      request('6', AfStatus.completed), // af_bookings: completed
    ]) {
      server[b.id] = b.toJson();
    }
    final app = AppState()..customerId = 'CUS-1001';
    app.attachSharedBookings();
    await AfBus.instance.ready;
    await settle();

    expect(app.bookings.map((b) => b.reference).toSet(), {'AF-2026-000001', 'AF-2026-000002', 'AF-2026-000006'});
    final byRef = {for (final b in app.bookings) b.reference: b.status};
    expect(byRef['AF-2026-000001'], BookingStatus.quoteAccepted);
    expect(BookingStatus.quoteAccepted.displayLabel, 'Booking confirmed');
    expect(byRef['AF-2026-000002'], BookingStatus.inReview);
    expect(byRef['AF-2026-000006'], BookingStatus.completed);

    // A request removed from the database disappears from the app on the next refresh.
    server.remove('srv-2');
    await AfBus.instance.refresh();
    await settle();
    expect(app.bookings.map((b) => b.reference).toSet(), {'AF-2026-000001', 'AF-2026-000006'});

    // The customer asks to cancel: "Cancellation requested" until Operations decides.
    server['srv-1']!['cancellationReason'] = 'Plan changed';
    await AfBus.instance.refresh();
    await settle();
    BookingStatus statusOf(String ref) => app.bookings.firstWhere((b) => b.reference == ref).status;
    expect(statusOf('AF-2026-000001'), BookingStatus.cancellationPending);
    // Operations confirms and cancels it: it moves to Past as Cancelled.
    server['srv-1']!['status'] = AfStatus.cancelled;
    await AfBus.instance.refresh();
    await settle();
    expect(statusOf('AF-2026-000001'), BookingStatus.cancelled);

    // And an empty server means an empty list, not the last one the app saw.
    server.clear();
    await AfBus.instance.refresh();
    await settle();
    expect(app.bookings, isEmpty);
    expect(app.booking.id, isEmpty);
    app.dispose();
  });

  test('home gets the booking in progress as soon as the list loads, and another when it goes', () async {
    for (final b in [request('6', AfStatus.completed), request('2', AfStatus.verificationPending)]) {
      server[b.id] = b.toJson();
    }
    final app = AppState()..customerId = 'CUS-1001';
    app.attachSharedBookings();
    await AfBus.instance.ready;
    await settle();
    expect(app.booking.reference, 'AF-2026-000002'); // was an empty placeholder: the blank card

    // A screen the customer has open keeps its booking; back on Home the card shows one that exists.
    app.navigateTo(AppScreen.bookingDetail);
    server.remove('srv-2');
    await AfBus.instance.refresh();
    await settle();
    expect(app.booking.reference, 'AF-2026-000002');
    app.goBack();
    expect(app.booking.reference, 'AF-2026-000006');
    app.dispose();
  });
}
