import 'package:flutter/material.dart';

import 'af_api.dart';
import 'af_auth_service.dart';

/// "Forgot password?": asks for the email and has the server send a reset link.
///
/// The link opens the web page /reset-password?token=... (AF_PASSWORD_RESET_URL on the server),
/// where the new password is set. The answer is the same whether or not the email has an account.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.initialEmail = ''});

  final String initialEmail;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  late final _email = TextEditingController(text: widget.initialEmail);
  bool _sending = false;
  String? _error;
  String? _sentMessage;
  bool _demo = false;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final message = await AfAuthService.requestPasswordReset(_email.text);
      if (mounted) setState(() => _sentMessage = message);
    } on AfApiException catch (e) {
      if (!mounted) return;
      setState(() {
        if (e.code == 'NO_API') {
          _demo = true;
        } else {
          _error = e.message;
        }
      });
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sent = _sentMessage != null;
    return Scaffold(
      appBar: AppBar(title: const Text('Reset password')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                Text(
                  sent ? 'Check your email' : 'Forgot your password?',
                  style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Color(0xFF142B25)),
                ),
                const SizedBox(height: 8),
                Text(
                  sent
                      ? _sentMessage!
                      : "Enter the email ID you sign in with. We'll email you a link to set a new password.",
                  style: const TextStyle(fontSize: 14, height: 1.45, color: Color(0xFF687771)),
                ),
                const SizedBox(height: 24),
                if (sent) ...[
                  const Text(
                    'The link works once and expires in 30 minutes. If nothing arrives, check spam, or send it again.',
                    style: TextStyle(fontSize: 13, height: 1.45, color: Color(0xFF687771)),
                  ),
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: () => Navigator.of(context).pop(),
                    child: const Text('Back to sign in'),
                  ),
                  TextButton(
                    onPressed: _sending ? null : () => setState(() => _sentMessage = null),
                    child: const Text('Send the link again'),
                  ),
                ] else ...[
                  TextField(
                    key: const Key('forgot-email'),
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    autocorrect: false,
                    onSubmitted: (_) => _send(),
                    decoration: const InputDecoration(
                      labelText: 'Email ID',
                      prefixIcon: Icon(Icons.email_outlined),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 10),
                    Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                  ],
                  if (_demo) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF7E6),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Text(
                        'This app is not connected to the Ambulance First server, so no email can be sent. '
                        'Build with --dart-define=AF_API_BASE_URL=<server> to use password reset.',
                        style: TextStyle(fontSize: 12.5, height: 1.4),
                      ),
                    ),
                  ],
                  const SizedBox(height: 20),
                  SizedBox(
                    height: 52,
                    child: FilledButton(
                      onPressed: _sending ? null : _send,
                      child: _sending
                          ? const SizedBox(
                              height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Send reset link'),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
