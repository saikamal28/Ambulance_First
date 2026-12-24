import 'package:ambulance_first_unified/auth/af_accounts.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/provider_role/app/app_router.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    AfSession.start(const AfAccount(
      email: 'doctor@test.in',
      password: '',
      surface: AfSurface.mobile,
      role: AfRole.provider,
      subjectId: 'doctor-1',
      name: 'Dr Test',
      providerRole: 'doctor',
    ));
  });

  String path(GoRouter r) => r.routerDelegate.currentConfiguration.uri.path;

  testWidgets('a signed-in provider never opens on the signed-out page', (tester) async {
    tester.view.physicalSize = const Size(1200, 2400);
    addTearDown(tester.view.reset);
    final router = buildProviderRouter();
    addTearDown(router.dispose);
    await tester.pumpWidget(ProviderScope(child: MaterialApp.router(routerConfig: router)));
    await tester.pump(const Duration(milliseconds: 300));
    expect(path(router), '/home');

    router.go('/auth-ended');
    await tester.pump(const Duration(milliseconds: 300));
    expect(path(router), '/home');
    expect(find.text('You are signed out'), findsNothing);

    // The next sign-in gets a new router, so it starts at home whatever the last one showed.
    router.go('/profile');
    await tester.pump(const Duration(milliseconds: 300));
    final next = buildProviderRouter();
    addTearDown(next.dispose);
    expect(identical(next, router), isFalse);
    expect(next.routeInformationProvider.value.uri.path, '/home');
  });
}

