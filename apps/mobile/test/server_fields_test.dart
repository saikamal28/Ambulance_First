import 'package:ambulance_first_unified/customer_role/models/booking.dart';
import 'package:ambulance_first_unified/customer_role/screens/payment_screen.dart';
import 'package:ambulance_first_unified/customer_role/state/customer_bus_adapter.dart';
import 'package:ambulance_first_unified/shared/af_contract.dart';
import 'package:ambulance_first_unified/customer_role/widgets/common_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> _booking({Map<String, dynamic>? care, Map<String, dynamic>? allocation}) => {
      'id': 'srv-1',
      'reference': 'AF-2026-000001',
      'serviceLine': care == null ? 'TRANSPORT' : 'HOME_CARE',
      'serviceType': care == null ? 'ROAD' : 'HOME_CARE',
      'status': care == null ? 'ALLOCATED' : 'CARE_OFFERED',
      'revision': 3,
      'customer': {'id': 'CUS-1', 'name': 'Asha', 'phone': '+91 90000 00000'},
      'patient': {'name': 'Ravi', 'age': 61, 'gender': 'Male'},
      'pickup': {'address': 'Banjara Hills', 'city': 'Hyderabad'},
      if (care != null) 'care': care,
      if (allocation != null) 'allocation': allocation,
      'createdAt': '2026-12-16T05:00:00Z',
      'updatedAt': '2026-12-16T05:00:00Z',
    };

void main() {
  test('the chosen doctor comes from the server and is shown by name', () {
    final b = AfBooking.fromJson(_booking(care: {
      'category': 'HOME_SERVICE',
      'serviceName': 'Doctor Home Visit',
      'routing': 'CUSTOMER_SELECTED',
      'providerId': 'ambulance-first-fleet',
      'providerName': 'Ambulance First Fleet',
      'clinicianId': 'hp-1',
      'clinicianName': 'Dr. Kavya Rao',
      'clinicianType': 'doctor',
      'providerResponse': 'PENDING',
    }));
    expect(b.care!.clinicianName, 'Dr. Kavya Rao');
    expect(b.care!.toJson()['clinicianId'], 'hp-1');
    expect(bookingDataFromAf(b).provider!.name, 'Dr. Kavya Rao');
  });

  test('driver rating is the server average, and 0 (shown as "New") when nobody has rated', () {
    Map<String, dynamic> alloc([double? rating]) => {
          'id': 'a1', 'vehicleId': 'AF-AMB-001', 'vehicleNumber': 'TS09EA1234', 'tier': 'ALS',
          'driverId': 'AF-DRV-001', 'driverName': 'Mahesh', 'allocatedAt': '2026-12-16T05:00:00Z',
          'allocatedBy': 'Ops', if (rating != null) 'driverRating': rating, if (rating != null) 'driverRatingCount': 3,
        };
    expect(bookingDataFromAf(AfBooking.fromJson(_booking(allocation: alloc(4.3)))).assignment!.driverRating, 4.3);
    expect(bookingDataFromAf(AfBooking.fromJson(_booking(allocation: alloc()))).assignment!.driverRating, 0);
  });

  testWidgets('driver card shows the server trip count, and none when unknown or zero', (tester) async {
    Future<void> show(int? trips) => tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: DriverCard(
                driverName: 'Mahesh', rating: 4.3, completedTrips: trips, vehiclePlate: 'TS09EA1234', supportType: 'ALS'))));
    final b = AfBooking.fromJson(_booking(allocation: {'id': 'a1', 'driverName': 'Mahesh', 'driverCompletedTrips': 12}));
    await show(bookingDataFromAf(b).assignment!.completedTrips);
    expect(find.text('(12 trips)'), findsOneWidget);
    await show(1);
    expect(find.text('(1 trip)'), findsOneWidget);
    for (final none in [null, 0]) {
      await show(none);
      expect(find.textContaining('trip'), findsNothing);
    }
  });

  test('refund states read plainly for customers', () {
    expect(refundStatusLabel('requested'), 'Under review');
    expect(refundStatusLabel('processing'), 'On its way');
    expect(refundStatusLabel('completed'), 'Refunded');
    expect(refundStatusLabel('rejected'), 'Not approved');
  });

  test('visit fare = first hour + each extra hour; extra defaults to half', () {
    CareProvider p(int? first, int? extra) => CareProvider(
          id: 'p', name: 'Sunita', providerType: ProviderType.independentClinician, category: ProviderCategory.elderCare,
          tagline: '', qualificationOrType: '', about: '', city: 'Hyderabad', area: '', phone: '', phoneTel: '',
          verified: true, homeVisits: true, languages: const [], servicesOffered: const [],
          visitFee: first, extraHourFee: extra);
    expect(p(300, 150).fareFor(1), 300);
    expect(p(300, 150).fareFor(4), 750);
    expect(p(800, null).fareFor(2), 1200);
    expect(p(null, null).fareFor(3), isNull);
  });

  test('care.visitHours goes to the server and back', () {
    final care = AfCare.fromJson({'category': 'HOME_SERVICE', 'serviceName': 'Attendant', 'routing': 'CUSTOMER_SELECTED',
        'providerGroup': 'attendant', 'visitHours': 4, 'fee': 750});
    expect(care.visitHours, 4);
    expect(care.toJson()['visitHours'], 4);
  });
}
