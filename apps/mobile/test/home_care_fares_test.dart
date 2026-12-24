import 'package:ambulance_first_unified/customer_role/data/home_services_data.dart';
import 'package:ambulance_first_unified/customer_role/data/providers_data.dart';
import 'package:ambulance_first_unified/customer_role/models/booking.dart';
import 'package:ambulance_first_unified/customer_role/screens/home_care_booking_flow.dart';
import 'package:ambulance_first_unified/customer_role/state/app_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

CareProvider _attendant(String id, String name, int first, int extra, Map<String, List<String>> slots) => CareProvider(
      id: id,
      name: name,
      providerType: ProviderType.independentClinician,
      category: ProviderCategory.elderCare,
      homeServiceCategories: [for (final c in kHomeServicesCategories) if (c.primaryProvider == 'attendant') c.id],
      professionalRole: 'Attendant & Caregiver',
      tagline: '',
      qualificationOrType: 'Attendant & Caregiver',
      about: '',
      city: 'Hyderabad',
      area: 'Hyderabad',
      phone: '',
      phoneTel: '',
      verified: true,
      homeVisits: true,
      languages: const [],
      servicesOffered: const [],
      homeVisitSlots: slots,
      visitFee: first,
      extraHourFee: extra,
      homeCareGroup: 'attendant',
    );

void main() {
  testWidgets('attendants are listed by name and fare, cheapest first, and the fare follows the hours', (tester) async {
    tester.view.physicalSize = const Size(1200, 3000);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    final day = getNext7Days().first.dateId;
    final slots = {day: ['10:00 AM', '11:00 AM']};
    kAllProviders
      ..clear()
      ..addAll([
        _attendant('a1', 'Sunita Attendant', 300, 150, slots),
        _attendant('a2', 'Geeta Caregiver', 250, 120, slots),
      ]);
    addTearDown(kAllProviders.clear);
    final state = AppState();
    await tester.pumpWidget(MaterialApp(home: AppScope(notifier: state, child: const Scaffold(body: HomeCareBookingFlow()))));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Attendant & Caregiver').first);
    await tester.pumpAndSettle();
    final cat = kHomeServicesCategories.firstWhere((c) => c.primaryProvider == 'attendant');
    await tester.tap(find.text(cat.name).first);
    await tester.pumpAndSettle();

    expect(find.text('Choose who visits'), findsOneWidget);
    final geeta = tester.getTopLeft(find.text('Geeta Caregiver')).dy;
    final sunita = tester.getTopLeft(find.text('Sunita Attendant')).dy;
    expect(geeta < sunita, isTrue, reason: 'cheapest first');
    expect(find.text('Est. ₹250 for 1 hour'), findsOneWidget);
    expect(find.text('₹250 first hour · ₹120 each extra hour'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('hours-4')));
    await tester.pumpAndSettle();
    expect(find.text('Est. ₹610 for 4 hours'), findsOneWidget);
    expect(find.text('Est. ₹750 for 4 hours'), findsOneWidget);

    await tester.tap(find.text('10:00 AM').first);
    await tester.pumpAndSettle();
    expect(state.serviceFormData['provider_id'], 'a2');
    expect(state.serviceFormData['visit_hours'], '4');
    expect(state.serviceFormData['estimated_fare'], '610');
  });
}
