import '../auth/af_api.dart';

/// A place picked from the server's place search (backend/app/routers/geo.py).
class AfPlaceHit {
  final String name;
  final String address;
  final String city;
  final String state;
  final String pincode;
  final double lat;
  final double lng;

  const AfPlaceHit({
    required this.name,
    required this.address,
    required this.city,
    required this.state,
    required this.pincode,
    required this.lat,
    required this.lng,
  });

  factory AfPlaceHit.fromJson(Map<String, dynamic> j) => AfPlaceHit(
        name: (j['name'] ?? '').toString(),
        address: (j['address'] ?? '').toString(),
        city: (j['city'] ?? '').toString(),
        state: (j['state'] ?? '').toString(),
        pincode: (j['pincode'] ?? '').toString(),
        lat: (j['lat'] as num).toDouble(),
        lng: (j['lng'] as num).toDouble(),
      );
}

/// Road distance and drive time between two points, as the server works it out.
class AfRouteInfo {
  final double distanceKm;
  final int? durationMinutes;

  /// GOOGLE / OSRM = road routing; STRAIGHT_LINE = estimate when routing was unavailable.
  final String? source;

  /// The road as [lat, lng] pairs, only when asked for (the live trip map). Empty otherwise.
  final List<List<double>> points;

  const AfRouteInfo({required this.distanceKm, this.durationMinutes, this.source, this.points = const []});

  factory AfRouteInfo.fromJson(Map<String, dynamic> j) => AfRouteInfo(
        distanceKm: (j['distanceKm'] as num).toDouble(),
        durationMinutes: (j['durationMinutes'] as num?)?.toInt(),
        source: j['source'] as String?,
        points: [
          for (final p in (j['points'] as List? ?? const []))
            if (p is List && p.length >= 2 && p[0] is num && p[1] is num) [(p[0] as num).toDouble(), (p[1] as num).toDouble()],
        ],
      );

  bool get estimated => source == 'STRAIGHT_LINE';

  /// "262 km · about 4 h 50 min drive"
  String get label {
    final km = distanceKm >= 100 ? distanceKm.round().toString() : distanceKm.toStringAsFixed(1);
    final m = durationMinutes;
    if (m == null || m <= 0) return '$km km';
    final h = m ~/ 60;
    final drive = h > 0 ? '$h h ${m % 60} min' : '$m min';
    return '$km km · about $drive drive';
  }
}

/// What a place search found, or why it could not look.
class AfPlaceSearch {
  final List<AfPlaceHit> places;

  /// Plain-words reason when the lookup failed (server offline, no internet on the server). Null when it worked.
  final String? problem;

  const AfPlaceSearch(this.places, [this.problem]);
}

class AfPlaces {
  AfPlaces._();

  static int _boxes = 0;

  /// A new id for one search box, so the server drops that box's older searches while the customer types.
  static String newClientId() => 'box${DateTime.now().microsecondsSinceEpoch}-${_boxes++}';

  /// Map tiles come through our API (same origin as everything else, cached on the server).
  /// Falls back to OpenStreetMap directly when no API is configured.
  static String get tileUrl => AfApi.configured
      ? '${AfApi.baseUrl.trim().replaceAll(RegExp(r'/+$'), '')}/api/v1/geo/tiles/{z}/{x}/{y}.png'
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  /// Places matching the typed text, best first, with the reason when the lookup failed.
  static Future<AfPlaceSearch> lookup(String query, {String client = ''}) async {
    final q = query.trim();
    if (q.length < 3) return const AfPlaceSearch([]);
    if (!AfApi.configured) return const AfPlaceSearch([], 'The app is not connected to the Ambulance First server.');
    try {
      final res = await AfApi.authed('GET',
          '/api/v1/geo/search?q=${Uri.encodeQueryComponent(q)}&limit=5&client=${Uri.encodeQueryComponent(client)}');
      return AfPlaceSearch([
        for (final x in (res['places'] as List? ?? const [])) AfPlaceHit.fromJson(Map<String, dynamic>.from(x as Map)),
      ], res['problem'] as String?);
    } catch (_) {
      return const AfPlaceSearch([], 'Could not reach the Ambulance First server to look the address up.');
    }
  }

  /// Places matching the typed text, best first. Empty when the server cannot look places up.
  static Future<List<AfPlaceHit>> search(String query, {String client = ''}) async =>
      (await lookup(query, client: client)).places;

  /// The street address at a point ("Use my location", a pin dropped on the map). Null when unknown.
  static Future<AfPlaceHit?> reverse(double lat, double lng) async {
    if (!AfApi.configured) return null;
    try {
      final res = await AfApi.authed('GET', '/api/v1/geo/reverse?lat=$lat&lng=$lng');
      final place = res['place'];
      return place == null ? null : AfPlaceHit.fromJson(Map<String, dynamic>.from(place as Map));
    } catch (_) {
      return null;
    }
  }

  /// The best match for typed text, for an address the customer did not pick from the list.
  static Future<AfPlaceHit?> best(String text) async {
    final hits = await search(text);
    return hits.isEmpty ? null : hits.first;
  }

  /// Distance from pickup to destination; null when the server cannot be reached.
  /// With [geometry] the answer also has the road [AfRouteInfo.points] to draw on a map.
  static Future<AfRouteInfo?> route(double fromLat, double fromLng, double toLat, double toLng,
      {bool geometry = false}) async {
    if (!AfApi.configured) return null;
    try {
      final res = await AfApi.authed('GET',
          '/api/v1/geo/route?fromLat=$fromLat&fromLng=$fromLng&toLat=$toLat&toLng=$toLng${geometry ? '&geometry=true' : ''}');
      return AfRouteInfo.fromJson(res);
    } catch (_) {
      return null;
    }
  }
}

/// Remembers where an address was located, so adding a flat number or landmark to it keeps the exact pin.
class AfAddressPins {
  final Map<String, ({String text, double lat, double lng})> _pins = {};

  /// The coordinates that still hold for [typed], or null when the address itself was changed.
  /// [before], [lat] and [lng] are what the form held just before this edit.
  ({double lat, double lng})? afterEdit(String field, String typed, {required String before, double? lat, double? lng}) {
    final known = _pins[field];
    if (lat != null && lng != null && (known == null || known.lat != lat || known.lng != lng)) {
      _pins[field] = (text: before, lat: lat, lng: lng);
    }
    final pin = _pins[field];
    if (pin == null || !samePlace(pin.text, typed)) return null;
    return (lat: pin.lat, lng: pin.lng);
  }

  /// True when every word of the located address is still there, in order: words were only added.
  static bool samePlace(String located, String typed) {
    final want = _words(located), have = _words(typed);
    if (want.isEmpty) return false;
    var i = 0;
    for (final w in have) {
      if (i < want.length && want[i] == w) i++;
    }
    return i == want.length;
  }

  static List<String> _words(String s) =>
      s.toLowerCase().split(RegExp(r'[\s,;()]+')).where((w) => w.isNotEmpty).toList();
}
