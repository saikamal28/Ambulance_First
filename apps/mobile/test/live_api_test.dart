// Runs the shared booking flow through the real API, with the same AfBus calls the apps make.
// Skipped unless AF_LIVE_API is set, e.g.:
//   AF_LIVE_API=http://localhost:8000 flutter test test/live_api_test.dart
// (a throw-away server database seeded with `python -m tests.seed_test_data --fixtures tests/fixtures`;
// never a real database).
import 'dart:io';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_auth_service.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_ratings.dart';
import 'package:ambulance_first_unified/shared/af_app_data.dart';
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

final live = Platform.environment['AF_LIVE_API'];

Future<void> as(String email, String password, {String surface = 'mobile'}) async {
  // (AfSession.signOut() needs the widget binding; just swap tokens.)
  final res = await AfApi.post('/api/v1/auth/login', {'email': email, 'password': password, 'surface': surface});
  AfSession.accessToken = res['accessToken'] as String;
  AfSession.refreshToken = res['refreshToken'] as String;
  await AfBus.instance.resetForTest();
  await AfBus.instance.refresh();
}

void main() {
  // No TestWidgetsFlutterBinding here: it would block real network calls.
  setUpAll(() {
    SharedPreferences.setMockInitialValues({});
    AfApi.baseUrl = live ?? '';
    AfBus.connectSocket = (_) => null;
  });

  test('customer -> ops -> supervisor -> driver -> customer review -> driver rating', () async {
    final bus = AfBus.instance;
    final signIn = await AfAuthService.signIn('customer@ambulancefirst.com', 'User@123');
    expect(signIn.ok, isTrue, reason: signIn.error);
    await bus.resetForTest();

    // Customer books (the app's own id; the server gives the real one)
    final saved = await bus.upsert(AfBooking(
      id: 'app-local-1',
      reference: afNewReference(),
      serviceLine: 'TRANSPORT',
      serviceType: 'ROAD',
      status: AfStatus.newRequest,
      requestedTier: 'ALS',
      priority: 'HIGH',
      isUrgent: true,
      customer: const AfPerson(id: 'CUS-1001', name: 'Ashok Kumar', phone: '+91 98765 43210'),
      patient: const AfPatient(name: 'Ramesh Kumar', age: 68, gender: 'Male'),
      pickup: const AfPlace(address: 'Plot 12, Road 3, Banjara Hills', city: 'Hyderabad', lat: 17.42, lng: 78.43),
      destination: const AfPlace(address: 'Film Nagar', city: 'Hyderabad', name: 'Apollo Hospitals'),
    ));
    expect(saved, isNotNull, reason: bus.lastError.value);
    final id = saved!.id;

    // Ops quotes
    await as('ops@ambulancefirst.com', 'Ops@123', surface: 'dashboard');
    var b = await bus.update(id, (x) {
      x.status = AfStatus.quoteSent;
      x.quote = AfQuote(
        id: 'draft', version: 1, status: 'SENT', tier: 'ALS', baseFare: 1500, distanceKm: 3.2, subtotal: 2500,
        taxPercent: 5, taxAmount: 125, total: 2625,
        validUntil: DateTime.now().toUtc().add(const Duration(hours: 2)).toIso8601String(),
      );
    }, event: AfEvent(type: 'QUOTE_SENT', actorRole: 'OPERATOR'));
    expect(b?.status, AfStatus.quoteSent, reason: bus.lastError.value);

    // Customer accepts
    await as('customer@ambulancefirst.com', 'User@123');
    b = await bus.update(id, (x) {
      x.status = AfStatus.customerAccepted;
      x.quote = x.quote!.copyWith(status: 'ACCEPTED', decision: 'ACCEPTED');
    }, event: AfEvent(type: 'QUOTE_ACCEPTED', actorRole: 'CUSTOMER'));
    expect(b?.status, AfStatus.customerAccepted, reason: bus.lastError.value);

    // Supervisor allocates Arjun (AF-DRV-108)
    await as('supervisor@ambulancefirst.com', 'Ops@123', surface: 'dashboard');
    b = await bus.update(id, (x) {
      x.status = AfStatus.allocated;
      x.allocation = AfAllocation(
        id: 'new', vehicleId: 'VEH-108', vehicleNumber: 'DEMO-108', tier: 'ALS', driverId: 'AF-DRV-108',
        driverName: 'Arjun Rao', allocatedAt: DateTime.now().toUtc().toIso8601String(), allocatedBy: 'x',
      );
    }, event: AfEvent(type: 'ALLOCATED', actorRole: 'SUPERVISOR'));
    expect(b?.status, AfStatus.allocated, reason: bus.lastError.value);

    // Driver accepts and runs the trip (driver's view hides the patient's name)
    await as('arjun.driver@ambulancefirst.com', 'Driver@123');
    expect(bus.byId(id)?.patient.name, '(hidden)');
    for (final step in [
      (AfStatus.driverAssigned, AfTripStage.dispatched),
      (AfStatus.enRoutePickup, AfTripStage.enRoutePickup),
      (AfStatus.patientOnBoard, AfTripStage.patientOnBoard),
      (AfStatus.arrivedDestination, AfTripStage.arrivedDestination),
      (AfStatus.completed, AfTripStage.handoverComplete),
    ]) {
      b = await bus.update(id, (x) {
        x.status = step.$1;
        if (step.$1 == AfStatus.driverAssigned) {
          x.allocation = x.allocation!.copyWith(driverResponse: 'ACCEPTED');
        }
        x.trip = AfTrip(stage: step.$2);
      }, event: AfEvent(type: step.$1, actorRole: 'DRIVER'));
      expect(b?.status, step.$1, reason: bus.lastError.value);
    }

    // Customer reviews the driver
    await as('customer@ambulancefirst.com', 'User@123');
    final err = await bus.submitReview(id, AfReview(rating: 5, tags: ['ON_TIME', 'SAFE_DRIVING'], comment: 'Live test'),
        event: AfEvent(type: 'TRIP_REVIEWED', actorRole: 'CUSTOMER'));
    expect(err, isNull);
    expect(bus.byId(id)!.review!.rating, 5);

    // Driver sees it
    await as('arjun.driver@ambulancefirst.com', 'Driver@123');
    final ratings = DriverRatingsController()..bind('AF-DRV-108');
    await ratings.refresh();
    expect(ratings.error, isNull);
    expect(ratings.summary.reviews.first.comment, 'Live test');
    expect(ratings.summary.reviews.first.bookingReference, saved.reference);
    ratings.dispose();
  }, skip: live == null ? 'set AF_LIVE_API to run against a server' : false);

  test('app data comes from the server: addresses, tickets, payments, catalogue, profiles', () async {
    await as('customer@ambulancefirst.com', 'User@123');
    final addr = await AfAppData.addAddress({'label': 'Home', 'line1': 'Plot 1, Road 2', 'city': 'Hyderabad'});
    expect((await AfAppData.addresses()).any((a) => a['id'] == addr['id']), isTrue);
    await AfAppData.deleteAddress('${addr['id']}');
    final t = await AfAppData.openTicket({'subject': 'Live ticket', 'description': 'From the live test', 'category': 'general'});
    expect('${t['number']}', startsWith('TKT-'));
    expect(await AfAppData.payments(), isA<List>());
    expect(await AfAppData.invoices(), isA<List>());
    expect(await AfAppData.homeCareServices(), isA<List>());
    expect(await AfAppData.rehabCentres(), isA<List>());
    final cfg = await AfAppData.publicConfig();
    expect(cfg.containsKey('operationsPhone'), isTrue);

    await as('arjun.driver@ambulancefirst.com', 'Driver@123');
    final me = await AfAppData.driverMe();
    expect(me['id'], 'AF-DRV-108');
    expect(me['completedTrips'], isA<int>());

    await as('provider@ambulancefirst.com', 'Provider@123');
    final p = await AfAppData.providerMe();
    expect(p['requests'], isA<int>());
  }, skip: live == null ? 'set AF_LIVE_API to run against a server' : false);
}
