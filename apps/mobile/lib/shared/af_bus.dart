import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

import '../auth/af_api.dart';
import '../auth/af_session.dart';
import 'af_contract.dart';
import 'af_live_fix.dart';

export 'af_live_fix.dart';

/// Phase-1 stand-in for the booking API.
///
/// Every app reads and writes canonical [AfBooking] records here instead of
/// keeping a private copy. On Flutter web, SharedPreferences is the browser's
/// localStorage, under the key `flutter.af_bus_bookings_v1`. The React
/// dashboards read and write the same key (apps/dashboard/src/shared/afBus.ts),
/// so when the mobile web build and the dashboards are served from one origin
/// (see README "Run everything together"), a booking flows Customer ->
/// Operations -> Driver / Provider -> Customer with no backend.
///
/// On a phone it is per-device storage, which still connects the Customer,
/// Driver and Provider apps on that device.
///
/// With the API (build with AF_API_BASE_URL and signed in through it) the same
/// calls go to the server instead: bookings = GET /api/v1/bookings, upsert of a
/// new booking = POST, update = PATCH with baseRevision (retried on a revision
/// conflict), and changes arrive over the realtime WebSocket, with a slow poll
/// as a fallback. Screens and adapters do not change.
class AfBus extends ChangeNotifier {
  AfBus._();

  static final AfBus instance = AfBus._();

  static const storageKey = 'af_bus_bookings_v1';
  static const pollInterval = Duration(seconds: 2);

  static const remotePollInterval = Duration(seconds: 20);

  /// Opens the realtime socket; tests replace or switch it off.
  @visibleForTesting
  static WebSocketChannel? Function(Uri uri) connectSocket = WebSocketChannel.connect;

  final Map<String, AfBooking> _bookings = {};
  final Map<String, String> _alias = {}; // id the app made -> id the server gave
  String _lastRaw = '';
  Timer? _poll;
  Future<void>? _ready;
  WebSocketChannel? _socket;
  StreamSubscription<dynamic>? _socketSub;

  /// Bumped when the server says this user has a new notification: screens reload /notifications.
  final ValueNotifier<int> notificationPings = ValueNotifier(0);

  /// Bumped when settings, ops data or reviews change on the server: screens reload what they show.
  final ValueNotifier<int> dataPings = ValueNotifier(0);
  Timer? _reconnect;
  bool? _remoteWhenLoaded;

  /// Newest ambulance GPS fix per booking id, from the realtime socket (customer live trip map, Operations).
  final Map<String, AfLiveFix> _liveFixes = {};

  /// Bumped on every live GPS fix: the live trip map listens to this, not to the whole bus.
  final ValueNotifier<int> locationPings = ValueNotifier(0);

  /// The newest live fix for a booking, or null when none came over the socket since the app started.
  /// The booking's `trip.lastLocation` is the fallback for a map opened mid-trip.
  AfLiveFix? liveFix(String bookingId) {
    final fix = _liveFixes[bookingId] ?? _liveFixes[_alias[bookingId] ?? ''];
    // After Operations gave the booking to another crew, the first ambulance is no longer the one coming.
    final driver = byId(bookingId)?.allocation?.driverId;
    return fix?.driverId != null && driver != null && fix!.driverId != driver ? null : fix;
  }

  /// Last error from the server, for screens that want to show it. Cleared on the next success.
  final lastError = ValueNotifier<String?>(null);

  /// True once the bookings have been read from the API without an error.
  bool get remoteLoaded => _remoteLoaded && lastError.value == null;
  bool _remoteLoaded = false;

  /// True when bookings come from the API rather than device storage.
  bool get remote => AfApi.configured && AfSession.accessToken != null;

  List<AfBooking> get bookings {
    final list = _bookings.values.toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return List.unmodifiable(list);
  }

  AfBooking? byId(String id) => _bookings[id] ?? _bookings[_alias[id]];

  AfBooking? byReference(String reference) {
    for (final b in _bookings.values) {
      if (b.reference == reference) return b;
    }
    return null;
  }

  Future<void> get ready {
    _checkSource();
    return _ready ??= _load();
  }

  /// Signed in or out of the API since the last load: start again from the right source.
  void _checkSource() {
    if (_remoteWhenLoaded == remote) return;
    _remoteWhenLoaded = remote;
    _bookings.clear();
    _liveFixes.clear();
    _alias.clear();
    _lastRaw = '';
    _remoteLoaded = false;
    _closeSocket();
    _ready = null;
  }

  @override
  void addListener(VoidCallback listener) {
    super.addListener(listener);
    ready;
    _followMode();
  }

  bool? _pollRemote;

  /// Polls the right source at the right pace and opens the live socket. A guest who creates an account while the
  /// app is open goes from device storage to the server without anything being opened again.
  void _followMode() {
    if (!hasListeners) return;
    if (_poll == null || _pollRemote != remote) {
      _poll?.cancel();
      _pollRemote = remote;
      _poll = Timer.periodic(remote ? remotePollInterval : pollInterval, (_) => refresh());
    }
    if (remote) _openSocket();
  }

  @override
  void removeListener(VoidCallback listener) {
    super.removeListener(listener);
    if (!hasListeners) {
      _poll?.cancel();
      _poll = null;
      _closeSocket();
    }
  }

  /// Re-reads the bookings and notifies if another app (or the server) changed them.
  Future<void> refresh() async {
    _checkSource();
    _followMode();
    if (remote) return _fetchAll();
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload();
    _apply(prefs.getString(storageKey) ?? '');
  }

  Future<void> _load() async {
    if (remote) return _fetchAll();
    final prefs = await SharedPreferences.getInstance();
    _apply(prefs.getString(storageKey) ?? '');
  }

  void _apply(String raw) {
    if (raw == _lastRaw) return;
    _lastRaw = raw;
    _bookings.clear();
    if (raw.isNotEmpty) {
      try {
        final decoded = jsonDecode(raw) as Map<String, dynamic>;
        final list = (decoded['bookings'] as List?) ?? const [];
        for (final item in list) {
          final b = AfBooking.fromJson(Map<String, dynamic>.from(item as Map));
          _bookings[b.id] = b;
        }
      } catch (e) {
        debugPrint('AfBus: ignoring unreadable store ($e)');
      }
    }
    notifyListeners();
  }

  Future<void> _save() async {
    final raw = jsonEncode({
      'schema': 'af.booking/v1',
      'bookings': _bookings.values.map((b) => b.toJson()).toList(),
    });
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(storageKey, raw);
    _lastRaw = raw;
    notifyListeners();
  }

  /// Creates or replaces a booking. With the API, a new booking is created on the server and
  /// the returned copy (server id and reference) is what the bus keeps; the app's own id still
  /// finds it through [byId].
  Future<AfBooking?> upsert(AfBooking booking) async {
    if (remote) {
      _checkSource();
      _followMode();
      try {
        final res = await AfApi.authed('POST', '/api/v1/bookings', body: {'booking': booking.toJson()});
        final saved = AfBooking.fromJson(res);
        _alias[booking.id] = saved.id;
        _put(saved);
        return saved;
      } on AfApiException catch (e) {
        _fail(e);
        return null;
      }
    }
    await refresh();
    _bookings[booking.id] = booking;
    await _save();
    return booking;
  }

  /// Read-modify-write on the freshest copy, so a change made by another app
  /// a moment ago is not overwritten.
  Future<AfBooking?> update(
    String id,
    void Function(AfBooking booking) mutate, {
    required AfEvent event,
  }) async {
    if (remote) return _remoteUpdate(id, mutate, event);
    await refresh();
    final booking = _bookings[id];
    if (booking == null) return null;
    mutate(booking);
    booking.touch(event);
    await _save();
    return booking;
  }

  /// The customer's rating of the driver after a completed trip.
  /// Returns null when saved, or the message to show.
  Future<String?> submitReview(String id, AfReview review, {required AfEvent event}) async {
    if (remote) {
      try {
        final res = await AfApi.authed('POST', '/api/v1/bookings/${_serverId(id)}/review', body: {
          'rating': review.rating,
          'tags': review.tags,
          if (review.comment != null && review.comment!.isNotEmpty) 'comment': review.comment,
        });
        _put(AfBooking.fromJson(res));
        return null;
      } on AfApiException catch (e) {
        if (e.code == 'REVIEW_EXISTS') {
          await _fetchOne(_serverId(id));
          return null;
        }
        return e.message;
      }
    }
    final saved = await update(id, (b) => b.review = review, event: event);
    return saved == null ? 'This booking could not be found.' : null;
  }

  // ------------------------------------------------------------------ API mode

  String _serverId(String id) => _alias[id] ?? id;

  void _put(AfBooking b) {
    _bookings[b.id] = b;
    lastError.value = null;
    notifyListeners();
  }

  void _fail(AfApiException e) {
    debugPrint('AfBus: ${e.status} ${e.message}');
    lastError.value = e.message;
  }

  Future<void> _fetchAll() async {
    try {
      final res = await AfApi.authed('GET', '/api/v1/bookings?limit=500');
      final list = ((res['bookings'] as List?) ?? const [])
          .map((e) => AfBooking.fromJson(Map<String, dynamic>.from(e as Map)))
          .toList();
      final raw = jsonEncode(list.map((b) => b.toJson()).toList());
      lastError.value = null;
      _remoteLoaded = true;
      if (raw == _lastRaw) return;
      _lastRaw = raw;
      final held = Map.of(_bookings);
      _bookings
        ..clear()
        // A change that came over the socket while this list was on its way is newer than the list.
        ..addEntries(list.map((b) => MapEntry(b.id, (held[b.id]?.revision ?? -1) > b.revision ? held[b.id]! : b)));
      notifyListeners();
    } on AfApiException catch (e) {
      _fail(e);
    }
  }

  Future<AfBooking?> _fetchOne(String serverId) async {
    try {
      final b = AfBooking.fromJson(await AfApi.authed('GET', '/api/v1/bookings/$serverId'));
      _put(b);
      return b;
    } on AfApiException catch (e) {
      if (e.status == 404 && _bookings.remove(serverId) != null) notifyListeners();
      _fail(e);
      return null;
    }
  }

  Future<AfBooking?> _remoteUpdate(String id, void Function(AfBooking) mutate, AfEvent event) async {
    final sid = _serverId(id);
    var base = _bookings[sid] ?? await _fetchOne(sid);
    for (var attempt = 0; base != null && attempt < 3; attempt++) {
      final copy = AfBooking.fromJson(base.toJson());
      mutate(copy);
      try {
        final res = await AfApi.authed('PATCH', '/api/v1/bookings/$sid', body: {
          // Only what this change touched, field by field: the copy we hold may be a role's
          // redacted view, and the server compares every field it is sent.
          'booking': bookingPatch(base.toJson(), copy.toJson()),
          'baseRevision': base.revision,
          'event': _dropEmpty({'type': event.type, 'note': event.note}),
        });
        final saved = AfBooking.fromJson(res);
        _put(saved);
        return saved;
      } on AfApiException catch (e) {
        if (e.code != 'REVISION_CONFLICT') {
          _fail(e);
          return null;
        }
        base = await _fetchOne(sid); // someone else changed it: apply the change again on top
      }
    }
    if (base != null) lastError.value = 'The booking was changed by someone else at the same moment. Please try again.';
    return null;
  }

  /// Fields that differ between two booking JSONs. Object sections (quote, trip, ...) are compared
  /// field by field and only the changed fields are sent; a removed field is sent as null.
  @visibleForTesting
  static Map<String, dynamic> bookingPatch(Map<String, dynamic> before, Map<String, dynamic> after) {
    final out = <String, dynamic>{};
    for (final key in {...before.keys, ...after.keys}) {
      final a = before[key], b = after[key];
      if (_same(a, b)) continue;
      if (a is Map && b is Map) {
        final section = <String, dynamic>{};
        for (final sub in {...a.keys, ...b.keys}) {
          if (!_same(a[sub], b[sub])) section[sub as String] = b[sub];
        }
        out[key] = section;
      } else {
        out[key] = b;
      }
    }
    return out;
  }

  static bool _same(Object? a, Object? b) => jsonEncode(a) == jsonEncode(b);

  static Map<String, dynamic> _dropEmpty(Map<String, dynamic> m) =>
      Map.of(m)..removeWhere((_, v) => v == null || (v is String && v.isEmpty));

  /// A phone that moves between Wi-Fi and mobile data can be left with a socket that looks open but is dead,
  /// and tunnels and proxies close quiet ones. A ping keeps it alive; silence means reconnect.
  static const heartbeatInterval = Duration(seconds: 20);
  static const _silenceLimit = Duration(seconds: 50);
  Timer? _heartbeat;
  DateTime _heardAt = DateTime.now();

  void _beat() {
    final socket = _socket;
    if (socket == null) return;
    if (DateTime.now().difference(_heardAt) > _silenceLimit) {
      unawaited(socket.sink.close().catchError((_) {}));
      _socketClosed();
      return;
    }
    try {
      socket.sink.add('{"type":"ping"}');
    } catch (_) {
      _socketClosed();
    }
  }

  /// Reads one booking again. The live trip map uses this while no fix comes over the socket.
  Future<void> refreshBooking(String id) async {
    if (remote) await _fetchOne(_serverId(id));
  }

  void _openSocket() {
    if (_socket != null || !remote) return;
    try {
      final ch = connectSocket(AfApi.realtimeUri());
      if (ch == null) return;
      _socket = ch;
      _heardAt = DateTime.now();
      _heartbeat?.cancel();
      _heartbeat = Timer.periodic(heartbeatInterval, (_) => _beat());
      _socketSub = ch.stream.listen(_onSocket, onDone: _socketClosed, onError: (_) => _socketClosed());
    } catch (e) {
      debugPrint('AfBus: realtime unavailable ($e)');
      _socketClosed();
    }
  }

  /// Feeds one realtime message in, as if it came over the socket.
  @visibleForTesting
  void receiveForTest(String data) => _onSocket(data);

  void _onSocket(dynamic data) {
    _heardAt = DateTime.now();
    try {
      final msg = jsonDecode(data as String) as Map<String, dynamic>;
      if (msg['type'] == 'booking.changed' && msg['booking'] is Map) {
        final b = AfBooking.fromJson(Map<String, dynamic>.from(msg['booking'] as Map));
        final mine = _bookings[b.id];
        if (mine == null || mine.revision <= b.revision) _put(b);
      } else if (msg['type'] == 'location') {
        final fix = AfLiveFix.fromSocket(msg);
        if (fix != null) {
          final old = _liveFixes[fix.bookingId];
          // Fixes can arrive out of order after a reconnect: keep the newest.
          if (old?.observedAt == null || fix.observedAt == null || !fix.observedAt!.isBefore(old!.observedAt!)) {
            _liveFixes[fix.bookingId] = fix;
            locationPings.value++;
          }
        }
      } else if (msg['type'] == 'notification') {
        notificationPings.value++;
        // Also sent when a trip is taken back or cancelled, which this account may no longer be able to see.
        unawaited(refresh());
      } else if (msg['type'] == 'setting.changed' || msg['type'] == 'ops.changed' || msg['type'] == 'review.created') {
        dataPings.value++;
      }
    } catch (e) {
      debugPrint('AfBus: ignoring realtime message ($e)');
    }
  }

  void _socketClosed() {
    _heartbeat?.cancel();
    _heartbeat = null;
    _socketSub?.cancel();
    _socketSub = null;
    _socket = null;
    if (!hasListeners || !remote) return;
    _reconnect?.cancel();
    // The token may have expired (close code 4401): a refresh through any call renews it.
    _reconnect = Timer(const Duration(seconds: 5), () async {
      await refresh();
      if (hasListeners) _openSocket();
    });
  }

  void _closeSocket() {
    _reconnect?.cancel();
    _reconnect = null;
    _heartbeat?.cancel();
    _heartbeat = null;
    _socketSub?.cancel();
    _socketSub = null;
    _socket?.sink.close();
    _socket = null;
  }

  @visibleForTesting
  Future<void> resetForTest() async {
    _bookings.clear();
    _liveFixes.clear();
    _alias.clear();
    _lastRaw = '';
    _ready = null;
    _remoteWhenLoaded = null;
    _remoteLoaded = false;
    _closeSocket();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(storageKey);
  }
}
