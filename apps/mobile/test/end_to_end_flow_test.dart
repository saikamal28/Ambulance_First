import 'package:ambulance_first_unified/auth/af_accounts.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/customer_role/models/booking.dart';
import 'package:ambulance_first_unified/customer_role/state/app_state.dart' as customer;
import 'package:ambulance_first_unified/driver_role/models/models.dart';
import 'package:ambulance_first_unified/driver_role/services/assignment_repository.dart';
import 'package:ambulance_first_unified/provider_role/domain/models.dart';
import 'package:ambulance_first_unified/provider_role/state/app_state.dart' as provider;
import 'package:ambulance_first_unified/shared/af_bus.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> settle() async {
  for (var i = 0; i < 5; i++) {
    await Future<void>.delayed(Duration.zero);
  }
  await AfBus.instance.refresh();
  for (var i = 0; i < 5; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// What the Operations dashboard does, written against the same contract.
Future<void> opsSendsQuote(String id) => AfBus.instance.update(
      id,
      (b) {
        b.status = AfStatus.quoteSent;
        b.quote = const AfQuote(
          id: 'Q-1',
          version: 1,
          status: 'SENT',
          tier: 'ALS',
          baseFare: 4000,
          distanceKm: 9,
          subtotal: 5200,
          taxPercent: 5,
          taxAmount: 260,
          total: 5460,
          validUntil: '2026-12-31T00:00:00Z',
        );
      },
      event: AfEvent(type: 'QUOTE_SENT', actorRole: 'OPERATOR'),
    );

Future<void> opsAllocates(String id, String driverId) => AfBus.instance.update(
      id,
      (b) {
        b.status = AfStatus.allocated;
        b.allocation = AfAllocation(
          id: 'AL-1',
          vehicleId: 'VEH-072',
          vehicleNumber: 'DEMO-072',
          vehicleName: 'Ambulance Unit 7 (BLS)',
          tier: 'BLS',
          driverId: driverId,
          driverName: 'Maya Patel',
          crewName: 'Noah Reed (Paramedic)',
          allocatedAt: DateTime.now().toUtc().toIso8601String(),
          allocatedBy: 'Priya Sharma',
        );
      },
      event: AfEvent(type: 'ALLOCATED', actorRole: 'OPERATOR'),
    );

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await AfBus.instance.resetForTest();
  });

  test('transport booking flows Customer -> Ops -> Customer -> Driver -> Customer', () async {
    final cust = customer.AppState()..customerId = 'CUS-1001';
    cust.attachSharedBookings();
    // What the customer types in the request form (the app no longer pre-fills anything).
    cust.updateWizardDraft(
      patientName: 'Test Patient',
      patientAge: '68',
      patientGender: 'Female',
      patientRelationship: 'Parent or guardian',
      patientMedicalNeeds: 'Oxygen support, wheelchair user.',
      emergencyContact: '+91 98765 43210 (Son)',
      pickupAddress: 'Road No. 12, Banjara Hills',
      pickupCity: 'Hyderabad',
      pickupPincode: '500034',
      destinationAddress: 'City Hospital, Jubilee Hills',
      destinationCity: 'Hyderabad',
      destinationPincode: '500033',
    );
    // Both places picked from the place search (or "Use my location"), so they carry coordinates.
    cust.updateServiceFormData('pickup_address_lat', 17.4239);
    cust.updateServiceFormData('pickup_address_lng', 78.4335);
    cust.updateServiceFormData('destination_address_lat', 17.4156);
    cust.updateServiceFormData('destination_address_lng', 78.4125);
    expect(cust.wizardRouteCoords, isNotNull);
    expect(await cust.submitWizardRequest(), isTrue);
    await settle();

    // 1. The customer's request reaches the shared contract with every field
    //    Operations and the Driver need.
    final created = AfBus.instance.bookings.single;
    expect(created.reference, matches(RegExp(r'^AF-\d{4}-\d{6}$')));
    expect(created.status, AfStatus.newRequest);
    expect(created.customer.id, 'CUS-1001');
    expect(created.patient.age, 68);
    expect(created.patient.gender, 'Female');
    expect(created.patient.conditionSummary, contains('Oxygen'));
    expect(created.caller!.phone, '+91 98765 43210');
    expect(created.pickup.hasCoordinates, isTrue);
    expect(created.destination!.hasCoordinates, isTrue);
    expect(created.destination!.lat, 17.4156); // the picked place, never a guessed city centre
    expect(created.pickup.contactPhone, isNotEmpty);

    // 2. Operations sends a quote; the customer sees it and accepts.
    await opsSendsQuote(created.id);
    await settle();
    expect(cust.bookings.first.status, BookingStatus.quoteReady);
    expect(cust.quotes.any((q) => q.id == 'Q-1' && q.total == 5460), isTrue);
    cust.selectBooking(created.id);
    expect(await cust.acceptQuote(), isTrue);
    await settle();
    expect(AfBus.instance.byId(created.id)!.status, AfStatus.customerAccepted);
    expect(AfBus.instance.byId(created.id)!.quote!.decision, 'ACCEPTED');

    // 3. Operations allocates driver AF-DRV-072; that driver's app gets the assignment.
    final repo = SharedBusAssignmentRepository();
    await opsAllocates(created.id, 'AF-DRV-072');
    await settle();
    final assignment = repo.assignmentForDriver('AF-DRV-072', created.id)!;
    expect(assignment.bookingRef, created.reference);
    expect(assignment.pickup.coordinate, isNotNull);
    expect(assignment.pickup.contactPhone, isNotNull);
    expect(cust.bookings.first.status, BookingStatus.scheduled);
    expect(cust.bookings.first.assignment!.vehiclePlate, 'DEMO-072');

    // 4. Driver accepts and starts the trip; Ops + Customer see progress.
    repo.recordDriverResponse(driverId: 'AF-DRV-072', bookingId: created.id, response: DriverResponse.accepted);
    await settle();
    expect(AfBus.instance.byId(created.id)!.status, AfStatus.driverAssigned);

    final trip = repo.assignmentForDriver('AF-DRV-072', created.id)!.toActiveTrip(medicalCrew: 'Noah Reed', driverSessionId: 'AF-DRV-072');
    repo.publishTripUpdate(driverId: 'AF-DRV-072', trip: trip);
    await settle();
    final live = AfBus.instance.byId(created.id)!;
    expect(live.status, AfStatus.enRoutePickup);
    expect(live.trip!.stage, AfTripStage.enRoutePickup);
    expect(cust.bookings.first.status, BookingStatus.enRoute);

    trip.stage = TripStage.handoverCompleted;
    repo.publishTripUpdate(driverId: 'AF-DRV-072', trip: trip);
    await settle();
    expect(AfBus.instance.byId(created.id)!.status, AfStatus.completed);
    expect(cust.bookings.first.status, BookingStatus.completed);

    repo.dispose();
    cust.dispose();
  });

  test('Home Care request reaches the matching provider and comes back accepted', () async {
    final cust = customer.AppState()..customerId = 'CUS-1001';
    cust.attachSharedBookings();
    cust.setSelectedServiceForDetail(ServiceId.home);
    cust.updateServiceFormData('care_type', 'Nursing Care at Home');
    expect(await cust.submitCareRequest(), isTrue);
    await settle();

    final created = AfBus.instance.bookings.single;
    expect(created.serviceLine, 'HOME_CARE');
    expect(created.status, AfStatus.careOffered);
    expect(created.care!.providerGroup, 'nurse');

    AfSession.start(const AfAccount(
      email: 'nurse@test.in',
      password: '',
      surface: AfSurface.mobile,
      role: AfRole.provider,
      subjectId: 'nurse-sunita-mathew',
      name: 'Nurse Sunita Mathew',
      providerRole: 'nurse',
    ));
    final nurse = provider.AppController(role: ProviderRole.nurse, bus: AfBus.instance);
    await settle();
    final offered = nurse.state.scopedBookings.firstWhere((b) => b.id == created.id);
    expect(offered.state, BookingState.newRequest);
    expect(offered.releasedDetails, isNull, reason: 'address is hidden until acceptance');

    final doctor = provider.AppController(role: ProviderRole.doctor, bus: AfBus.instance);
    await settle();
    expect(doctor.state.scopedBookings.any((b) => b.id == created.id), isFalse,
        reason: 'a nursing request is not offered to doctors');

    expect(await nurse.acceptBooking(created.id), 'success');
    await settle();
    final accepted = AfBus.instance.byId(created.id)!;
    expect(accepted.status, AfStatus.careScheduled);
    expect(accepted.care!.providerId, 'nurse-sunita-mathew');
    expect(cust.bookings.first.status, BookingStatus.scheduled);

    nurse.dispose();
    doctor.dispose();
    cust.dispose();
  });
}
