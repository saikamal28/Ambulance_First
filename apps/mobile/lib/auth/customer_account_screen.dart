import 'package:flutter/material.dart';

import 'af_accounts.dart';
import 'af_auth_service.dart';
import 'forgot_password_screen.dart';

/// Create a customer account, or sign in to an existing one.
///
/// Pops with the signed-in [AfAccount], or null if the customer goes back.
/// Used from the sign-in screen and, for guests, just before their first booking is sent.
class CustomerAccountScreen extends StatefulWidget {
  const CustomerAccountScreen({super.key, this.startWithSignIn = false, this.reason});

  final bool startWithSignIn;

  /// Shown above the form, e.g. why we need an account now.
  final String? reason;

  @override
  State<CustomerAccountScreen> createState() => _CustomerAccountScreenState();
}

class _CustomerAccountScreenState extends State<CustomerAccountScreen> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  late bool _signIn = widget.startWithSignIn;
  bool _obscure = true;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _password, _confirm]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_signIn) {
      final problem = AfAuthService.passwordProblem(_password.text, _confirm.text);
      if (problem != null) {
        setState(() => _error = problem);
        return;
      }
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final result = _signIn
        ? await AfAuthService.signIn(_email.text, _password.text)
        : await AfAuthService.registerCustomer(
            name: _name.text,
            email: _email.text,
            phone: _phone.text,
            password: _password.text,
          );
    if (!mounted) return;
    setState(() => _busy = false);
    final account = result.account;
    if (account == null) {
      setState(() => _error = result.error);
      return;
    }
    if (account.role != AfRole.customer) {
      setState(() => _error =
          'This email belongs to a ${account.role.name} account. Use a customer account to book, or sign out and sign in from the start screen.');
      return;
    }
    Navigator.of(context).pop(account);
  }

  Future<void> _forgot() => Navigator.of(context).push(MaterialPageRoute<void>(
        builder: (_) => ForgotPasswordScreen(initialEmail: _email.text.trim()),
      ));

  InputDecoration _field(String label, IconData icon) =>
      InputDecoration(labelText: label, prefixIcon: Icon(icon));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_signIn ? 'Sign in' : 'Create your account')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: AutofillGroup(
              child: ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  if (widget.reason != null) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFE5F3ED),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(widget.reason!, style: const TextStyle(fontSize: 13.5, height: 1.4)),
                    ),
                    const SizedBox(height: 18),
                  ],
                  SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(value: false, label: Text('New customer')),
                      ButtonSegment(value: true, label: Text('I have an account')),
                    ],
                    selected: {_signIn},
                    onSelectionChanged: _busy
                        ? null
                        : (v) => setState(() {
                              _signIn = v.first;
                              _error = null;
                            }),
                  ),
                  const SizedBox(height: 20),
                  if (!_signIn) ...[
                    TextField(
                      key: const Key('register-name'),
                      controller: _name,
                      textCapitalization: TextCapitalization.words,
                      autofillHints: const [AutofillHints.name],
                      decoration: _field('Full name', Icons.person_outline),
                    ),
                    const SizedBox(height: 14),
                  ],
                  TextField(
                    key: const Key('account-email'),
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    autocorrect: false,
                    autofillHints: const [AutofillHints.email],
                    decoration: _field('Email ID', Icons.email_outlined),
                  ),
                  const SizedBox(height: 14),
                  if (!_signIn) ...[
                    TextField(
                      key: const Key('register-phone'),
                      controller: _phone,
                      keyboardType: TextInputType.phone,
                      autofillHints: const [AutofillHints.telephoneNumber],
                      decoration: _field('Mobile number', Icons.phone_outlined),
                    ),
                    const SizedBox(height: 14),
                  ],
                  TextField(
                    key: const Key('account-password'),
                    controller: _password,
                    obscureText: _obscure,
                    autofillHints: [_signIn ? AutofillHints.password : AutofillHints.newPassword],
                    decoration: _field('Password', Icons.lock_outline).copyWith(
                      helperText: _signIn ? null : 'At least 8 characters, with a letter and a number',
                      suffixIcon: IconButton(
                        tooltip: _obscure ? 'Show password' : 'Hide password',
                        onPressed: () => setState(() => _obscure = !_obscure),
                        icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                      ),
                    ),
                  ),
                  if (!_signIn) ...[
                    const SizedBox(height: 14),
                    TextField(
                      key: const Key('register-confirm'),
                      controller: _confirm,
                      obscureText: _obscure,
                      onSubmitted: (_) => _submit(),
                      decoration: _field('Confirm password', Icons.lock_outline),
                    ),
                  ],
                  if (_signIn)
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(onPressed: _busy ? null : _forgot, child: const Text('Forgot password?')),
                    ),
                  if (_error != null) ...[
                    const SizedBox(height: 10),
                    Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                  ],
                  const SizedBox(height: 20),
                  SizedBox(
                    height: 52,
                    child: FilledButton(
                      key: const Key('account-submit'),
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(
                              height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : Text(_signIn ? 'Sign in' : 'Create account'),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
