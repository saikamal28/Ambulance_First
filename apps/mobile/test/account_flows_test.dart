import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_auth_service.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/auth/booking_account_gate.dart';
import 'package:ambulance_first_unified/auth/customer_account_screen.dart';
import 'package:ambulance_first_unified/auth/forgot_password_screen.dart';
import 'package:ambulance_first_unified/customer_role/state/app_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    AfApi.baseUrl = '';
    AfSession.signOut();
  });

  group('without a server (AF_API_BASE_URL not set)', () {
    test('nobody can sign in or register: there are no built-in accounts', () async {
      final r = await AfAuthService.signIn('customer@ambulancefirst.com', 'User@123');
      expect(r.ok, isFalse);
      expect(r.error, contains('not connected'));
      final reg = await AfAuthService.registerCustomer(
          name: 'Kavya R', email: 'kavya@example.com', phone: '+91 90000 11111', password: 'secret123');
      expect(reg.ok, isFalse);
    });

    test('password rules', () {
      expect(AfAuthService.passwordProblem('short1', 'short1'), isNotNull);
      expect(AfAuthService.passwordProblem('lettersonly', 'lettersonly'), isNotNull);
      expect(AfAuthService.passwordProblem('secret123', 'secret124'), isNotNull);
      expect(AfAuthService.passwordProblem('secret123', 'secret123'), isNull);
    });

    test('forgot password says the app is not connected', () async {
      expect(() => AfAuthService.requestPasswordReset('a@b.co'),
          throwsA(isA<AfApiException>().having((e) => e.code, 'code', 'NO_API')));
    });
  });

  group('API mode', () {
    late List<http.Request> calls;
    setUp(() {
      calls = [];
      AfApi.baseUrl = 'https://api.test/';
    });
    tearDown(() => AfApi.client = http.Client());

    void respond(int status, Object body) {
      AfApi.client = MockClient((req) async {
        calls.add(req);
        return http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});
      });
    }

    test('register posts to the API and keeps the tokens', () async {
      respond(201, {
        'accessToken': 'a1',
        'refreshToken': 'r1',
        'user': {'id': 'u1', 'subjectId': 'CUS-0042', 'email': 'k@x.in', 'name': 'Kavya R', 'role': 'CUSTOMER', 'phone': '9000011111'},
      });
      final r = await AfAuthService.registerCustomer(
          name: 'Kavya R', email: 'k@x.in', phone: '9000011111', password: 'secret123');
      expect(calls.single.url.toString(), 'https://api.test/api/v1/auth/register');
      expect(jsonDecode(calls.single.body)['fullName'], 'Kavya R');
      expect(r.account?.subjectId, 'CUS-0042');
      expect(AfSession.accessToken, 'a1');
    });

    test('register shows the server message for an existing account', () async {
      respond(409, {
        'detail': {'code': 'ACCOUNT_NEEDS_PASSWORD', 'message': "Use 'Forgot password' to set a password."}
      });
      final r = await AfAuthService.registerCustomer(
          name: 'Kavya R', email: 'k@x.in', phone: '9000011111', password: 'secret123');
      expect(r.error, contains('Forgot password'));
    });

    test('staff accounts are sent to the dashboard', () async {
      respond(403, {
        'detail': {'code': 'WRONG_SURFACE', 'message': 'nope'}
      });
      final r = await AfAuthService.signIn('ops@x.in', 'secret123');
      expect(r.error, contains('web dashboard'));
      expect(jsonDecode(calls.single.body)['surface'], 'mobile');
    });

    test('a driver with a one-time password must choose a new one, then signs in again', () async {
      final driverUser = {'id': 'u9', 'subjectId': 'AF-DRV-200', 'email': 'ravi@x.in', 'name': 'Ravi Teja', 'role': 'DRIVER'};
      AfApi.client = MockClient((req) async {
        calls.add(req);
        final path = req.url.path;
        if (path.endsWith('/auth/change-password')) return http.Response('', 204);
        final body = jsonDecode(req.body) as Map;
        final first = body['password'] == 'Af-OneTime9!';
        return http.Response(
            jsonEncode({
              'accessToken': first ? 'a-temp' : 'a-new',
              'refreshToken': 'r',
              'user': {...driverUser, 'mustChangePassword': first},
            }),
            200,
            headers: {'content-type': 'application/json'});
      });
      final r = await AfAuthService.signIn('ravi@x.in', 'Af-OneTime9!');
      expect(r.account?.mustChangePassword, isTrue);
      final same = await AfAuthService.changePassword(
          email: 'ravi@x.in', currentPassword: 'Af-OneTime9!', newPassword: 'Af-OneTime9!', confirm: 'Af-OneTime9!');
      expect(same.error, contains('different'));
      final done = await AfAuthService.changePassword(
          email: 'ravi@x.in', currentPassword: 'Af-OneTime9!', newPassword: 'mine2026x', confirm: 'mine2026x');
      expect(done.account?.mustChangePassword, isFalse);
      expect(calls[1].url.path, '/api/v1/auth/change-password');
      expect(calls[1].headers['Authorization'], 'Bearer a-temp');
      expect(jsonDecode(calls[1].body), {'currentPassword': 'Af-OneTime9!', 'newPassword': 'mine2026x'});
      expect(AfSession.accessToken, 'a-new');
    });

    test('forgot password calls the API', () async {
      respond(202, {'code': 'RESET_SENT', 'message': 'If an account exists, we sent a link.'});
      final msg = await AfAuthService.requestPasswordReset(' K@X.in ');
      expect(calls.single.url.path, '/api/v1/auth/forgot-password');
      expect(jsonDecode(calls.single.body)['email'], 'k@x.in');
      expect(msg, contains('sent a link'));
    });
  });

  testWidgets('forgot password screen says it is not connected without an API', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: ForgotPasswordScreen(initialEmail: 'a@b.co')));
    await tester.tap(find.text('Send reset link'));
    await tester.pumpAndSettle();
    expect(find.textContaining('not connected'), findsOneWidget);
  });

  testWidgets('a guest is asked to sign up before the first booking is sent', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    AfApi.baseUrl = 'https://api.test/';
    AfApi.client = MockClient((req) async {
      if (req.url.path == '/api/v1/auth/register') {
        return http.Response(
            jsonEncode({
              'accessToken': 'a1',
              'refreshToken': 'r1',
              'user': {
                'id': 'u1',
                'subjectId': 'CUS-0042',
                'email': 'taylor@example.com',
                'name': 'Taylor Customer',
                'role': 'CUSTOMER',
                'phone': '+91 98888 77777',
              },
            }),
            201,
            headers: {'content-type': 'application/json'});
      }
      // Everything the app loads after sign-in: empty, as on a fresh server.
      return http.Response(
          jsonEncode({'addresses': [], 'tickets': [], 'payments': [], 'invoices': [], 'notifications': [], 'providers': [], 'services': [], 'centres': []}),
          200,
          headers: {'content-type': 'application/json'});
    });
    addTearDown(() {
      AfApi.client = http.Client();
      AfApi.baseUrl = '';
    });
    final state = AppState()..signInAsGuest();
    bool? passed;
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async => passed = await ensureCustomerAccount(context, state),
            child: const Text('Send request'),
          ),
        ),
      ),
    ));

    await tester.tap(find.text('Send request'));
    await tester.pumpAndSettle();
    expect(find.byType(CustomerAccountScreen), findsOneWidget);

    await tester.enterText(find.byKey(const Key('register-name')), 'Taylor Customer');
    await tester.enterText(find.byKey(const Key('account-email')), 'taylor@example.com');
    await tester.enterText(find.byKey(const Key('register-phone')), '+91 98888 77777');
    await tester.enterText(find.byKey(const Key('account-password')), 'secure-pass-123');
    await tester.enterText(find.byKey(const Key('register-confirm')), 'secure-pass-123');
    await tester.ensureVisible(find.byKey(const Key('account-submit')));
    await tester.tap(find.byKey(const Key('account-submit')));
    await tester.pumpAndSettle();

    expect(passed, isTrue);
    expect(state.isGuestUser, isFalse);
    expect(state.userName, 'Taylor Customer');
    expect(state.userEmail, 'taylor@example.com');
    expect(state.customerId, 'CUS-0042');
    expect(AfSession.current?.email, 'taylor@example.com');

    // Already signed in: the next booking goes straight through.
    passed = null;
    await tester.tap(find.text('Send request'));
    await tester.pumpAndSettle();
    expect(passed, isTrue);
    expect(find.byType(CustomerAccountScreen), findsNothing);
    state.dispose();
  });

  testWidgets('backing out of sign-up keeps the booking unsent', (tester) async {
    final state = AppState()..signInAsGuest();
    bool? passed;
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async => passed = await ensureCustomerAccount(context, state),
            child: const Text('Send request'),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('Send request'));
    await tester.pumpAndSettle();
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(passed, isFalse);
    expect(state.isGuestUser, isTrue);
    state.dispose();
  });
}
