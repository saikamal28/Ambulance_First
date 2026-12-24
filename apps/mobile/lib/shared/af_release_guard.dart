import 'dart:async';
import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../auth/af_api.dart';

/// Release builds keep the console quiet and never show raw errors to people using the app.
///
/// - debugPrint does nothing (in debug and profile builds it still prints, for developers).
/// - An unexpected error is sent to the server log (POST /api/v1/public/client-errors) instead of the console.
/// - A screen that fails to build shows a short friendly message instead of the grey/red error box.
class AfReleaseGuard {
  AfReleaseGuard._();

  static int _sent = 0;

  static void install() {
    if (!kReleaseMode) return;
    debugPrint = (String? message, {int? wrapWidth}) {};
    FlutterError.onError = (details) => report(details.exception, details.stack, where: details.library);
    PlatformDispatcher.instance.onError = (error, stack) {
      report(error, stack, where: 'uncaught');
      return true; // handled: nothing is printed
    };
    ErrorWidget.builder = (_) => const _FriendlyError();
  }

  /// Sends one error to the server log. Never throws; at most 20 per app run.
  static void report(Object error, StackTrace? stack, {String? where}) {
    if (!AfApi.configured || _sent >= 20) return;
    _sent++;
    final message = '${where == null ? '' : '$where: '}$error';
    unawaited(AfApi.post('/api/v1/public/client-errors', {
      'app': 'mobile',
      'platform': kIsWeb ? 'web' : defaultTargetPlatform.name,
      'message': message.length > 1000 ? message.substring(0, 1000) : message,
      if (stack != null) 'stack': stack.toString().length > 4000 ? stack.toString().substring(0, 4000) : stack.toString(),
    }).then((_) {}, onError: (_) {}));
  }
}

class _FriendlyError extends StatelessWidget {
  const _FriendlyError();

  @override
  Widget build(BuildContext context) {
    return const Material(
      color: Colors.transparent,
      child: Center(
        child: Padding(
          padding: EdgeInsets.all(16),
          child: Text(
            'Something went wrong here. Please go back and try again.',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 14, color: Color(0xFF475569)),
          ),
        ),
      ),
    );
  }
}
