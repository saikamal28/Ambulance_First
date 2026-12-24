import 'af_accounts.dart';
import 'af_api.dart';
import 'af_session.dart';

/// Sign-in, customer registration and password reset for the mobile app.
///
/// Every call goes to the API (AF_API_BASE_URL) and the role comes from the server.
/// There are no built-in or on-device accounts.
class AfAuthService {
  AfAuthService._();

  static final _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

  static const minPasswordLength = 8;

  static const notConnected = AfSignInResult.fail(
      'This app is not connected to the Ambulance First server. Build it with AF_API_BASE_URL set.');

  static String? passwordProblem(String password, String confirm) {
    if (password.length < minPasswordLength) return 'Use at least $minPasswordLength characters.';
    if (!RegExp(r'[A-Za-z]').hasMatch(password) || !RegExp(r'\d').hasMatch(password)) {
      return 'Use at least one letter and one number.';
    }
    if (password != confirm) return 'The two passwords do not match.';
    return null;
  }

  static Future<AfSignInResult> signIn(String email, String password) async {
    final normalized = email.trim().toLowerCase();
    if (normalized.isEmpty || password.isEmpty) {
      return const AfSignInResult.fail('Enter your email ID and password.');
    }
    if (!_email.hasMatch(normalized)) return const AfSignInResult.fail('Enter a valid email ID.');

    if (!AfApi.configured) return notConnected;
    try {
      final res = await AfApi.post('/api/v1/auth/login',
          {'email': normalized, 'password': password, 'surface': 'mobile'});
      return AfSignInResult.ok(_fromApi(res));
    } on AfApiException catch (e) {
      if (e.code == 'WRONG_SURFACE') {
        return const AfSignInResult.fail(
            'This is an Operations / Admin staff account. Sign in on the web dashboard instead.');
      }
      return AfSignInResult.fail(e.status == 401 ? 'Email ID or password is incorrect.' : e.message);
    }
  }

  /// Creates a customer account and signs it in.
  static Future<AfSignInResult> registerCustomer({
    required String name,
    required String email,
    required String phone,
    required String password,
  }) async {
    final normalized = email.trim().toLowerCase();
    if (name.trim().length < 2) return const AfSignInResult.fail('Enter your full name.');
    if (!_email.hasMatch(normalized)) return const AfSignInResult.fail('Enter a valid email ID.');
    if (phone.replaceAll(RegExp(r'\D'), '').length < 10) {
      return const AfSignInResult.fail('Enter a valid mobile number.');
    }
    if (!AfApi.configured) return notConnected;
    try {
      final res = await AfApi.post('/api/v1/auth/register', {
        'fullName': name.trim(),
        'email': normalized,
        'phone': phone.trim(),
        'password': password,
      });
      return AfSignInResult.ok(_fromApi(res));
    } on AfApiException catch (e) {
      return AfSignInResult.fail(e.message);
    }
  }

  /// Replaces the current (or one-time) password. The server ends every session, so this signs in
  /// again with the new password and returns the fresh account.
  static Future<AfSignInResult> changePassword({
    required String email,
    required String currentPassword,
    required String newPassword,
    required String confirm,
  }) async {
    final problem = passwordProblem(newPassword, confirm);
    if (problem != null) return AfSignInResult.fail(problem);
    if (newPassword == currentPassword) {
      return const AfSignInResult.fail('Choose a password different from the one-time password.');
    }
    if (!AfApi.configured) return notConnected;
    try {
      await AfApi.authed('POST', '/api/v1/auth/change-password',
          body: {'currentPassword': currentPassword, 'newPassword': newPassword});
    } on AfApiException catch (e) {
      return AfSignInResult.fail(e.message);
    }
    return signIn(email, newPassword);
  }

  /// Returns the message to show. It is the same whether or not the e-mail has an account.
  static Future<String> requestPasswordReset(String email) async {
    final normalized = email.trim().toLowerCase();
    if (!_email.hasMatch(normalized)) throw const AfApiException('Enter a valid email ID.', 400);
    if (!AfApi.configured) {
      throw const AfApiException(
          'This app is not connected to the Ambulance First server.',
          0,
          code: 'NO_API');
    }
    final res = await AfApi.post('/api/v1/auth/forgot-password', {'email': normalized});
    return (res['message'] ?? 'If an account exists for this email, we have sent a link to reset the password.')
        .toString();
  }

  static AfAccount _fromApi(Map<String, dynamic> res) {
    final u = Map<String, dynamic>.from(res['user'] as Map);
    AfSession.accessToken = res['accessToken'] as String?;
    AfSession.refreshToken = res['refreshToken'] as String?;
    final role = switch ((u['role'] ?? '').toString()) {
      'DRIVER' => AfRole.driver,
      'PROVIDER' => AfRole.provider,
      _ => AfRole.customer,
    };
    return AfAccount(
      email: (u['email'] ?? '').toString(),
      password: '',
      surface: AfSurface.mobile,
      role: role,
      subjectId: (u['subjectId'] ?? u['id']).toString(),
      name: (u['name'] ?? '').toString(),
      providerRole: u['providerRole'] == 'rehabilitation'
          ? 'rehab'
          : (u['providerRole'] == 'operations' ? 'orgStaff' : u['providerRole'] as String?),
      phone: u['phone'] as String?,
      mustChangePassword: u['mustChangePassword'] == true,
    );
  }
}
