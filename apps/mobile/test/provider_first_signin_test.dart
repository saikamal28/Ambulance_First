import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('provider with a one-time password changes it and lands on Home', (tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final user = {'id': 'u1', 'subjectId': 'prov-1', 'email': 'dr@x.in', 'name': 'Dr. Asha Rao', 'role': 'PROVIDER',
      'providerRole': 'doctor'};
    final paths = <String>[];
    AfApi.baseUrl = 'https://api.test/';
    AfApi.client = MockClient((req) async {
      paths.add('${req.method} ${req.url.path}');
      final p = req.url.path;
      Map<String, dynamic> j;
      if (p.endsWith('/auth/change-password')) return http.Response('', 204);
      if (p.endsWith('/auth/login')) {
        final first = (jsonDecode(req.body) as Map)['password'] == 'OneTime-9x';
        j = {'accessToken': first ? 'a1' : 'a2', 'refreshToken': 'r', 'user': {...user, 'mustChangePassword': first}};
      } else if (p.endsWith('/providers/me')) {
        j = {'providerId': 'prov-1', 'name': 'Dr. Asha Rao', 'providerName': 'Asha Clinic', 'city': 'Hyderabad'};
      } else if (p.endsWith('/notifications')) {
        j = {'notifications': []};
      } else if (p.endsWith('/bookings')) {
        j = {'bookings': []};
      } else {
        j = {};
      }
      return http.Response(jsonEncode(j), 200, headers: {'content-type': 'application/json'});
    });
    addTearDown(() {
      AfApi.client = http.Client();
      AfApi.baseUrl = '';
    });

    await tester.pumpWidget(const AmbulanceFirstUnifiedApp());
    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'dr@x.in');
    await tester.enterText(fields.at(1), 'OneTime-9x');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign In'));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Choose your password'), findsOneWidget);
    expect(find.text('Welcome, Asha'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('new-password')), 'mine2026x');
    await tester.enterText(find.byKey(const Key('confirm-password')), 'mine2026x');
    await tester.tap(find.byKey(const Key('save-password')));
    for (var i = 0; i < 10; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
    expect(find.text('Choose your password'), findsNothing, reason: paths.join('\n'));
    expect(AfSession.current?.mustChangePassword, isFalse);
    expect(paths, contains('GET /api/v1/providers/me'));
  });
}
