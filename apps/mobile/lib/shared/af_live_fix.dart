import '../auth/af_api.dart';

/// One GPS fix of an ambulance on a trip, as the realtime socket sends it
/// ({"type": "location", "bookingId", "driverId", "lat", "lng", "headingDegrees", "speedKmh", "observedAt"}).
class AfLiveFix {
  const AfLiveFix({
    required this.bookingId,
    required this.lat,
    required this.lng,
    this.driverId,
    this.headingDegrees,
    this.speedKmh,
    this.observedAt,
    required this.receivedAt,
  });

  final String bookingId;
  final double lat;
  final double lng;
  final String? driverId;
  final double? headingDegrees;
  final double? speedKmh;

  /// When the phone in the ambulance took the fix (server time, UTC).
  final DateTime? observedAt;

  /// When this app got it, for smooth animation between fixes.
  final DateTime receivedAt;

  /// When the fix was taken by this phone's clock, for "updated 5 s ago".
  DateTime get seenAt => observedAt?.subtract(AfApi.serverAhead).toLocal() ?? receivedAt;

  static AfLiveFix? fromSocket(Map<String, dynamic> m) {
    final id = m['bookingId'];
    final lat = m['lat'], lng = m['lng'];
    if (id is! String || id.isEmpty || lat is! num || lng is! num) return null;
    return AfLiveFix(
      bookingId: id,
      lat: lat.toDouble(),
      lng: lng.toDouble(),
      driverId: m['driverId'] as String?,
      headingDegrees: (m['headingDegrees'] as num?)?.toDouble(),
      speedKmh: (m['speedKmh'] as num?)?.toDouble(),
      observedAt: DateTime.tryParse((m['observedAt'] ?? '').toString()),
      receivedAt: DateTime.now(),
    );
  }
}
