import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import '../auth/af_api.dart';
import '../auth/af_session.dart';
import 'af_bus.dart';

/// Push notifications through Firebase Cloud Messaging (Android and iOS).
///
/// Off unless the build passes the Firebase app settings, so the app runs without Firebase:
///   --dart-define=AF_FCM_API_KEY=... --dart-define=AF_FCM_APP_ID=...
///   --dart-define=AF_FCM_SENDER_ID=... --dart-define=AF_FCM_PROJECT_ID=...
/// (the same values are in the google-services.json / GoogleService-Info.plist Firebase gives you).
/// The phone's token is kept on its sign-in session on the server (PUT /api/v1/auth/push-token),
/// so pushes stop when the user signs out.
class AfPush {
  AfPush._();

  static const _apiKey = String.fromEnvironment('AF_FCM_API_KEY');
  static const _appId = String.fromEnvironment('AF_FCM_APP_ID');
  static const _senderId = String.fromEnvironment('AF_FCM_SENDER_ID');
  static const _projectId = String.fromEnvironment('AF_FCM_PROJECT_ID');

  static bool get configured =>
      !kIsWeb && _apiKey.isNotEmpty && _appId.isNotEmpty && _senderId.isNotEmpty && _projectId.isNotEmpty;

  static bool _initialised = false;
  static final List<StreamSubscription<dynamic>> _subs = [];

  /// Call after sign-in. Asks for permission once and registers this phone with the server.
  static Future<void> start() async {
    if (!configured || !AfApi.configured || AfSession.refreshToken == null) return;
    try {
      if (!_initialised) {
        await Firebase.initializeApp(
          options: const FirebaseOptions(
            apiKey: _apiKey,
            appId: _appId,
            messagingSenderId: _senderId,
            projectId: _projectId,
          ),
        );
        _initialised = true;
      }
      final messaging = FirebaseMessaging.instance;
      final perm = await messaging.requestPermission();
      if (perm.authorizationStatus == AuthorizationStatus.denied) return;
      // The server sends with the FCM registration token (HTTP v1 'token'). Firebase's newer register()/onRegistered
      // returns an installation ID for a different send API, so the token calls stay until the server moves too.
      // ignore: deprecated_member_use
      await _register(await messaging.getToken());
      for (final s in _subs) {
        await s.cancel();
      }
      _subs
        ..clear()
        // ignore: deprecated_member_use
        ..add(messaging.onTokenRefresh.listen(_register))
        // A push while the app is open: refresh the bell and lists now.
        ..add(FirebaseMessaging.onMessage.listen((_) => AfBus.instance.notificationPings.value++))
        ..add(FirebaseMessaging.onMessageOpenedApp.listen((_) => AfBus.instance.notificationPings.value++));
    } catch (e) {
      debugPrint('Push notifications are off: $e');
    }
  }

  static Future<void> _register(String? token) async {
    final refresh = AfSession.refreshToken;
    if (token == null || refresh == null) return;
    try {
      await AfApi.authed('PUT', '/api/v1/auth/push-token', body: {
        'refreshToken': refresh,
        'pushToken': token,
        'platform': defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android',
      });
    } on AfApiException catch (e) {
      debugPrint('Could not register for push: ${e.message}');
    }
  }

  /// Stops listening; the server forgets the token when the session is signed out.
  static Future<void> stop() async {
    for (final s in _subs) {
      await s.cancel();
    }
    _subs.clear();
  }
}
