import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../auth/af_api.dart';
import '../auth/af_session.dart';
import 'af_app_data.dart';

/// "Export my data": shows what the server holds about the signed-in person, with a Copy button.
Future<void> showMyDataExport(BuildContext context) async {
  final messenger = ScaffoldMessenger.maybeOf(context);
  String text;
  try {
    text = const JsonEncoder.withIndent('  ').convert(await AfAppData.exportMyData());
  } on AfApiException catch (e) {
    messenger?.showSnackBar(SnackBar(content: Text(e.message)));
    return;
  } catch (_) {
    messenger?.showSnackBar(const SnackBar(content: Text('Could not reach the server. Please try again.')));
    return;
  }
  if (!context.mounted) return;
  await showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Your data'),
      content: SizedBox(
        width: 480,
        height: 360,
        child: SingleChildScrollView(child: SelectableText(text, style: const TextStyle(fontFamily: 'monospace', fontSize: 12))),
      ),
      actions: [
        TextButton(
          onPressed: () {
            Clipboard.setData(ClipboardData(text: text));
            Navigator.pop(ctx);
            messenger?.showSnackBar(const SnackBar(content: Text('Copied')));
          },
          child: const Text('Copy'),
        ),
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
      ],
    ),
  );
}

/// Delete account for drivers and providers: asks for the password, sends the request to the server, shows its answer.
/// [beforeSignOut] runs only when the server deleted the account at once.
Future<void> showDeleteAccountDialog(BuildContext context, {Future<void> Function()? beforeSignOut}) async {
  final password = TextEditingController();
  final reason = TextEditingController();
  final messenger = ScaffoldMessenger.maybeOf(context);
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Delete account?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text('Your request goes to the Ambulance First team, who close your account and confirm with you '
              'within 7 days. Trip and payment records are kept as the law requires.'),
          const SizedBox(height: 12),
          TextField(controller: password, obscureText: true, decoration: const InputDecoration(labelText: 'Your password')),
          TextField(controller: reason, decoration: const InputDecoration(labelText: 'Reason (optional)')),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
        ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Delete account')),
      ],
    ),
  );
  if (ok != true) return;
  try {
    final res = await AfAppData.deleteAccount(password.text, reason: reason.text);
    messenger?.showSnackBar(SnackBar(content: Text((res['message'] ?? 'Request sent').toString())));
    if (res['status'] == 'DELETED') {
      if (beforeSignOut != null) await beforeSignOut();
      AfSession.signOut();
    }
  } on AfApiException catch (e) {
    messenger?.showSnackBar(SnackBar(content: Text(e.message)));
  } catch (_) {
    messenger?.showSnackBar(const SnackBar(content: Text('Could not reach the server. Please try again.')));
  }
}
