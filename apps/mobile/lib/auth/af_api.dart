import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'af_session.dart';

/// Minimal client for the Ambulance First API (backend/).
///
/// The server address comes from `--dart-define=AF_API_BASE_URL=https://api.example.com`.
/// Without it, a local development setup still connects to the API on port 8000:
/// - the web app opened from localhost / 127.0.0.1 uses http://`<that host>`:8000;
/// - a debug build on the Android emulator uses http://10.0.2.2:8000 (the PC running the emulator),
///   and other debug builds use http://localhost:8000.
/// Release builds for phones must set AF_API_BASE_URL; the app has no built-in accounts or data.
class AfApi {
  AfApi._();

  static String baseUrl = defaultBaseUrl();

  static String defaultBaseUrl() {
    const configured = String.fromEnvironment('AF_API_BASE_URL');
    if (configured.isNotEmpty) return configured;
    if (kIsWeb) {
      final host = Uri.base.host;
      return host == 'localhost' || host == '127.0.0.1' ? 'http://127.0.0.1:8000' : '';
    }
    if (kDebugMode) {
      return defaultTargetPlatform == TargetPlatform.android ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000';
    }
    return '';
  }

  static http.Client client = http.Client();

  static const _serverKey = 'af_server_address';

  /// The address can be changed on the sign-in screen only in test builds (made for a local http:// server or
  /// for no server). A build made for a fixed https:// server always talks to that server.
  static bool get canChangeServer => !kIsWeb && !defaultBaseUrl().startsWith('https://');

  /// Reads the address saved on this phone, if any. Called once before the app opens.
  static Future<void> loadSavedServer() async {
    if (!canChangeServer) return;
    final saved = (await SharedPreferences.getInstance()).getString(_serverKey) ?? '';
    if (saved.isNotEmpty) baseUrl = saved;
  }

  /// Tidies what was typed or pasted: adds https:// (http:// for a local address) and drops any path.
  /// Returns null when it is not a server address.
  static String? normalizeServer(String typed) {
    var t = typed.trim();
    if (t.isEmpty) return null;
    if (!t.contains('://')) {
      final local = RegExp(r'^(localhost|10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)').hasMatch(t);
      t = '${local ? 'http' : 'https'}://$t';
    }
    final uri = Uri.tryParse(t);
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https')) return null;
    if (!RegExp(r'^[A-Za-z0-9.-]+$').hasMatch(uri.host) || !(uri.host.contains('.') || uri.host == 'localhost')) {
      return null;
    }
    return '${uri.scheme}://${uri.host}${uri.hasPort ? ':${uri.port}' : ''}';
  }

  /// Checks that an Ambulance First server answers at [address], then saves and uses it.
  /// Returns null when done, or the message to show.
  static Future<String?> changeServer(String address) async {
    final url = normalizeServer(address);
    if (url == null) return 'That is not a server address. Paste the full https://... address.';
    try {
      final res = await client.get(Uri.parse('$url/health')).timeout(const Duration(seconds: 15));
      final body = res.statusCode == 200 ? jsonDecode(res.body) : null;
      if (body is! Map || body['status'] == null) {
        return 'Something answered at $url, but it is not the Ambulance First server.';
      }
    } catch (_) {
      return 'No answer from $url. Check that the backend and the tunnel are running, then try again.';
    }
    await (await SharedPreferences.getInstance()).setString(_serverKey, url);
    baseUrl = url;
    return null;
  }

  /// Goes back to the address this app was built with.
  static Future<void> resetServer() async {
    await (await SharedPreferences.getInstance()).remove(_serverKey);
    baseUrl = defaultBaseUrl();
  }

  static bool get configured => baseUrl.trim().isNotEmpty;

  static Uri _uri(String path) =>
      Uri.parse('${baseUrl.trim().replaceAll(RegExp(r'/+$'), '')}$path');

  static Future<Map<String, dynamic>> post(String path, Map<String, dynamic> body) =>
      _send('POST', path, body: body);

  /// Signed-in calls: sends the access token, and on 401 refreshes it once and retries.
  static Future<Map<String, dynamic>> authed(String method, String path, {Map<String, dynamic>? body}) async {
    try {
      return await _send(method, path, body: body, token: AfSession.accessToken);
    } on AfApiException catch (e) {
      if (e.status != 401 || !await _refresh()) rethrow;
      return _send(method, path, body: body, token: AfSession.accessToken);
    }
  }

  static Future<bool>? _refreshing;

  /// Called once when the server has ended this session (signed out elsewhere, password changed, account switched
  /// off): the person must sign in again. Set by main.dart.
  static void Function()? onSessionEnded;

  /// True when there is a fresh access token. A connection problem is thrown as such: it is not the end of the session.
  static Future<bool> _refresh() => _refreshing ??= () async {
        final rt = AfSession.refreshToken;
        try {
          if (rt == null) return false;
          final res = await _send('POST', '/api/v1/auth/refresh', body: {'refreshToken': rt});
          if (AfSession.refreshToken != rt) return AfSession.accessToken != null; // signed out or in again meanwhile
          AfSession.accessToken = res['accessToken'] as String?;
          AfSession.refreshToken = res['refreshToken'] as String?;
          return AfSession.accessToken != null;
        } on AfApiException catch (e) {
          if (e.status != 401) rethrow;
          if (AfSession.refreshToken == rt) onSessionEnded?.call();
          return false;
        } finally {
          _refreshing = null;
        }
      }();

  /// How far the server's clock is ahead of this phone's. Phones are often minutes off, which would make a live
  /// ambulance look "last seen 5 min ago". Worked out from the Date header of the server's answers.
  static Duration serverAhead = Duration.zero;

  static DateTime get serverNow => DateTime.now().toUtc().add(serverAhead);

  static const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  static void _readClock(String? date) {
    final m = RegExp(r'(\d{1,2}) (\w{3}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT').firstMatch(date ?? '');
    final month = m == null ? 0 : _months.indexOf(m[2]!) + 1;
    if (m == null || month == 0) return;
    final server = DateTime.utc(int.parse(m[3]!), month, int.parse(m[1]!), int.parse(m[4]!), int.parse(m[5]!), int.parse(m[6]!));
    final ahead = server.difference(DateTime.now().toUtc());
    // The header has whole seconds and took a moment to arrive: ignore differences that small.
    serverAhead = ahead.abs() < const Duration(seconds: 3) ? Duration.zero : ahead;
  }

  /// ws(s):// URL of the realtime socket, with the current access token.
  static Uri realtimeUri() {
    final base = Uri.parse(baseUrl.trim().replaceAll(RegExp(r'/+$'), ''));
    return base.replace(
      scheme: base.scheme == 'https' ? 'wss' : 'ws',
      path: '${base.path}/api/v1/realtime',
      queryParameters: {'token': AfSession.accessToken ?? ''},
    );
  }

  static Future<Map<String, dynamic>> _send(String method, String path,
      {Map<String, dynamic>? body, String? token}) async {
    final http.Response res;
    final headers = {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
    try {
      final req = http.Request(method, _uri(path))..headers.addAll(headers);
      if (body != null) req.body = jsonEncode(body);
      res = await http.Response.fromStream(await client.send(req).timeout(const Duration(seconds: 20)));
    } catch (_) {
      throw const AfApiException('Could not reach Ambulance First. Check your connection and try again.', 0);
    }
    Object? decoded;
    try {
      decoded = res.body.isEmpty ? null : jsonDecode(res.body);
    } on FormatException {
      // A web page instead of the server's answer: the tunnel, a proxy or a Wi-Fi sign-in page replied.
      throw AfApiException('The Ambulance First server is not reachable right now. Please try again in a minute.',
          res.statusCode >= 500 ? res.statusCode : 0, code: 'NOT_OUR_SERVER');
    }
    _readClock(res.headers['date']);
    final map = decoded is Map<String, dynamic> ? decoded : <String, dynamic>{};
    if (res.statusCode >= 400) {
      final detail = map['detail'];
      if (detail is Map) {
        throw AfApiException(
          (detail['message'] ?? 'Something went wrong. Please try again.').toString(),
          res.statusCode,
          code: detail['code']?.toString(),
        );
      }
      throw AfApiException(
        detail is String ? detail : 'Something went wrong. Please try again.',
        res.statusCode,
      );
    }
    return map;
  }
}

class AfApiException implements Exception {
  const AfApiException(this.message, this.status, {this.code});
  final String message;
  final int status;
  final String? code;

  @override
  String toString() => message;
}
