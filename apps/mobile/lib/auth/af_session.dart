import 'dart:async';

import 'package:flutter/widgets.dart';

import '../shared/af_push.dart';
import 'af_api.dart';

import 'af_accounts.dart';

/// Who is signed in to the mobile app, and how to get back to the shared
/// sign-in screen. Each role app calls [AfSession.signOut] from its own
/// "Sign out" button.
class AfSession {
  AfSession._();

  static final rootNavigatorKey = GlobalKey<NavigatorState>();

  static AfAccount? _current;
  static AfAccount? get current => _current;

  /// Set by main.dart; rebuilds the root with the sign-in screen.
  static WidgetBuilder? signInScreenBuilder;

  /// Set when signed in through the API (see AfAuthService). Kept in memory only.
  static String? accessToken;
  static String? refreshToken;

  static void start(AfAccount account) {
    _current = account;
    unawaited(AfPush.start()); // push notifications, when this build has Firebase settings
  }

  static String? _notice;

  /// Why the sign-in screen is showing, once: set when the session ended by itself.
  static String? takeNotice() {
    final n = _notice;
    _notice = null;
    return n;
  }

  static void signOut({String? notice}) {
    _notice = notice;
    final rt = refreshToken;
    if (rt != null && AfApi.configured) {
      // End the session on the server too, so this phone stops getting pushes.
      unawaited(AfApi.post('/api/v1/auth/logout', {'refreshToken': rt}).then((_) {}, onError: (_) {}));
    }
    unawaited(AfPush.stop());
    _current = null;
    accessToken = null;
    refreshToken = null;
    final nav = rootNavigatorKey.currentState;
    final builder = signInScreenBuilder;
    if (nav == null || builder == null) return;
    nav.pushAndRemoveUntil(
      PageRouteBuilder<void>(pageBuilder: (context, _, _) => builder(context)),
      (_) => false,
    );
  }
}
