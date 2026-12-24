import 'package:flutter/material.dart';

import 'driver_role/main.dart' as driver;
import 'provider_role/provider_role_app.dart';
import 'customer_role/customer_role_app.dart';
import 'auth/af_accounts.dart';
import 'auth/af_api.dart';
import 'auth/af_auth_service.dart';
import 'auth/af_session.dart';
import 'auth/customer_account_screen.dart';
import 'auth/change_password_screen.dart';
import 'auth/forgot_password_screen.dart';
import 'auth/server_address_dialog.dart';
import 'shared/af_release_guard.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AfApi.loadSavedServer();
  AfReleaseGuard.install();
  AfApi.onSessionEnded = () => AfSession.signOut(notice: 'Your session has ended. Please sign in again.');
  AfSession.signInScreenBuilder = (_) => const UnifiedLoginScreen();
  runApp(const AmbulanceFirstUnifiedApp());
}

class AmbulanceFirstUnifiedApp extends StatelessWidget {
  const AmbulanceFirstUnifiedApp({super.key});

  @override
  Widget build(BuildContext context) {
    AfSession.signInScreenBuilder ??= (_) => const UnifiedLoginScreen();
    return MaterialApp(
      navigatorKey: AfSession.rootNavigatorKey,
      title: 'Ambulance First',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF087F5B),
          brightness: Brightness.light,
        ),
        scaffoldBackgroundColor: const Color(0xFFF5F7F6),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: Color(0xFFE2E8E5)),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(14),
            borderSide: const BorderSide(color: Color(0xFFE2E8E5)),
          ),
        ),
      ),
      home: const UnifiedLoginScreen(),
    );
  }
}

class UnifiedLoginScreen extends StatefulWidget {
  const UnifiedLoginScreen({super.key});

  @override
  State<UnifiedLoginScreen> createState() => _UnifiedLoginScreenState();
}

class _UnifiedLoginScreenState extends State<UnifiedLoginScreen> {
  final _username = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    final notice = AfSession.takeNotice();
    if (notice != null) WidgetsBinding.instance.addPostFrameCallback((_) => _message(notice));
  }

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    setState(() => _loading = true);
    final result = await AfAuthService.signIn(_username.text, _password.text);
    if (!mounted) return;
    setState(() => _loading = false);
    var account = result.account;
    if (account == null) {
      _message(result.error!);
      return;
    }
    if (account.mustChangePassword) {
      // One-time password from an admin: choose their own before the app opens.
      account = await Navigator.of(context).push<AfAccount>(MaterialPageRoute(
        builder: (_) => ChangePasswordScreen(account: account!, oneTimePassword: _password.text),
      ));
      if (account == null || !mounted) return;
      _password.clear();
    }
    _open(account);
  }

  void _open(AfAccount account) {
    AfSession.start(account);
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(builder: (_) => roleHomeFor(account)),
    );
  }

  Future<void> _changeServer() async {
    final changed = await showServerAddressDialog(context);
    if (!mounted || !changed) return;
    setState(() {});
    _message('Connected to ${AfApi.baseUrl}');
  }

  void _forgotPassword() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => ForgotPasswordScreen(initialEmail: _username.text.trim()),
    ));
  }

  Future<void> _createAccount() async {
    final account = await Navigator.of(context).push<AfAccount>(
      MaterialPageRoute(builder: (_) => const CustomerAccountScreen()),
    );
    if (account != null && mounted) _open(account);
  }

  /// A first-time customer can start a booking straight away; the account is
  /// created when they send it (see booking_account_gate.dart).
  void _bookAsGuest() {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(builder: (_) => const CustomerRoleApp(startAsGuest: true)),
    );
  }

  void _message(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(24, 48, 24, 32),
              children: [
                Align(
                  alignment: Alignment.centerLeft,
                  child: Container(
                    height: 68,
                    width: 68,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: const Color(0xFFE5F3ED),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: const Icon(
                      Icons.local_hospital_rounded,
                      size: 38,
                      color: Color(0xFF087F5B),
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                const Text(
                  'Ambulance First',
                  style: TextStyle(
                    fontSize: 30,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.8,
                    color: Color(0xFF142B25),
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Sign in to continue',
                  style: TextStyle(fontSize: 14, color: Color(0xFF687771)),
                ),
                const SizedBox(height: 30),
                Container(
                  padding: const EdgeInsets.all(22),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: const Color(0xFFE2E8E5)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Welcome back',
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF1C3029),
                        ),
                      ),
                      const SizedBox(height: 20),
                      TextField(
                        controller: _username,
                        textCapitalization: TextCapitalization.none,
                        keyboardType: TextInputType.emailAddress,
                        autocorrect: false,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Email ID',
                          prefixIcon: Icon(Icons.email_outlined),
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextField(
                        controller: _password,
                        obscureText: _obscure,
                        onSubmitted: (_) => _signIn(),
                        decoration: InputDecoration(
                          labelText: 'Password',
                          prefixIcon: const Icon(Icons.lock_outline),
                          suffixIcon: IconButton(
                            tooltip: _obscure ? 'Show password' : 'Hide password',
                            onPressed: () =>
                                setState(() => _obscure = !_obscure),
                            icon: Icon(
                              _obscure
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                            ),
                          ),
                        ),
                      ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton(
                          key: const Key('forgot-password'),
                          onPressed: _loading ? null : _forgotPassword,
                          child: const Text('Forgot password?'),
                        ),
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        height: 54,
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _loading ? null : _signIn,
                          style: FilledButton.styleFrom(
                            backgroundColor: const Color(0xFF087F5B),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(15),
                            ),
                          ),
                          child: _loading
                              ? const SizedBox(
                                  height: 20,
                                  width: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(
                                      'Sign In',
                                      style: TextStyle(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    SizedBox(width: 8),
                                    Icon(Icons.arrow_forward_rounded, size: 19),
                                  ],
                                ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE5F3ED),
                    borderRadius: BorderRadius.circular(22),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'New to Ambulance First?',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF1C3029),
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        "Book now and create your account when you send the request.",
                        style: TextStyle(fontSize: 13, color: Color(0xFF41524C)),
                      ),
                      const SizedBox(height: 12),
                      FilledButton.tonalIcon(
                        key: const Key('book-as-guest'),
                        onPressed: _loading ? null : _bookAsGuest,
                        icon: const Icon(Icons.emergency_outlined),
                        label: const Text('Book an ambulance'),
                      ),
                      TextButton(
                        key: const Key('create-account'),
                        onPressed: _loading ? null : _createAccount,
                        child: const Text('Create a customer account'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  AfApi.configured
                      ? "One sign-in for Customer, Driver and Provider. The account's role decides which app opens."
                      : 'This app has no server address yet.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 11,
                    height: 1.45,
                    color: Color(0xFF687771),
                  ),
                ),
                if (AfApi.canChangeServer)
                  TextButton(
                    key: const Key('server-address'),
                    onPressed: _loading ? null : _changeServer,
                    child: Text(
                      AfApi.configured ? 'Server: ${AfApi.baseUrl} · Change' : 'Set server address',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Opens the app that matches the signed-in account's role, already bound to
/// that account's identity (customer id, driver id or provider id).
Widget roleHomeFor(AfAccount account) => switch (account.role) {
  AfRole.customer => CustomerRoleApp(
    startAuthenticated: true,
    account: account,
  ),
  AfRole.driver => driver.DriverRoleApp(
    showSessionSelection: false,
    signedInDriverId: account.subjectId,
  ),
  AfRole.provider => ProviderRoleApp(account: account),
  _ => const UnifiedLoginScreen(),
};
