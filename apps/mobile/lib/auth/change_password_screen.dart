import 'package:flutter/material.dart';

import 'af_accounts.dart';
import 'af_auth_service.dart';
import 'af_session.dart';

/// First sign-in with a one-time password from an administrator (drivers and providers):
/// the person chooses their own password before the app opens. Pops with the fresh [AfAccount].
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key, required this.account, required this.oneTimePassword});

  final AfAccount account;

  /// What they just typed on the sign-in screen, kept in memory only.
  final String oneTimePassword;

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

/// "Dr. Asha Rao" -> "Asha": skip titles such as Dr., Mr., Mrs. so the greeting shows a name.
String _firstName(String name) {
  const titles = {'dr', 'mr', 'mrs', 'ms', 'miss', 'prof', 'sri', 'smt', 'shri'};
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  final real = parts.where((p) => !titles.contains(p.toLowerCase().replaceAll('.', ''))).toList();
  if (real.isNotEmpty) return real.first;
  return parts.isEmpty ? '' : parts.join(' ');
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _obscure = true;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    final result = await AfAuthService.changePassword(
      email: widget.account.email,
      currentPassword: widget.oneTimePassword,
      newPassword: _password.text,
      confirm: _confirm.text,
    );
    if (!mounted) return;
    setState(() => _saving = false);
    if (result.account != null) {
      Navigator.of(context).pop(result.account);
    } else {
      setState(() => _error = result.error);
    }
  }

  void _cancel() {
    AfSession.accessToken = null;
    AfSession.refreshToken = null;
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final first = _firstName(widget.account.name);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _cancel();
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Choose your password'),
          leading: IconButton(icon: const Icon(Icons.close), tooltip: 'Back to sign in', onPressed: _cancel),
        ),
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(first.isEmpty ? 'Welcome' : 'Welcome, $first', style: Theme.of(context).textTheme.headlineSmall),
                    const SizedBox(height: 8),
                    Text(
                      'You signed in with a one-time password from Ambulance First. '
                      'Choose your own password to continue. You will use it from now on.',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 24),
                    TextField(
                      key: const Key('new-password'),
                      controller: _password,
                      obscureText: _obscure,
                      autofillHints: const [AutofillHints.newPassword],
                      decoration: InputDecoration(
                        labelText: 'New password',
                        helperText: 'At least ${AfAuthService.minPasswordLength} characters, with a letter and a number.',
                        border: const OutlineInputBorder(),
                        suffixIcon: IconButton(
                          tooltip: _obscure ? 'Show password' : 'Hide password',
                          icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      key: const Key('confirm-password'),
                      controller: _confirm,
                      obscureText: _obscure,
                      autofillHints: const [AutofillHints.newPassword],
                      decoration: const InputDecoration(labelText: 'Confirm new password', border: OutlineInputBorder()),
                      onSubmitted: (_) => _save(),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                    ],
                    const SizedBox(height: 24),
                    FilledButton(
                      key: const Key('save-password'),
                      onPressed: _saving ? null : _save,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Text(_saving ? 'Saving…' : 'Save and continue'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
