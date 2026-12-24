import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

/// Small geometry helpers for the customer's live trip map (no Flutter, so they are easy to test).
class LiveTripGeometry {
  LiveTripGeometry._();

  static const _earthMeters = 6371000.0;

  static double _rad(double d) => d * math.pi / 180;

  /// Great-circle distance in metres.
  static double meters(LatLng a, LatLng b) {
    final dLat = _rad(b.latitude - a.latitude), dLng = _rad(b.longitude - a.longitude);
    final h = math.pow(math.sin(dLat / 2), 2) +
        math.cos(_rad(a.latitude)) * math.cos(_rad(b.latitude)) * math.pow(math.sin(dLng / 2), 2);
    return 2 * _earthMeters * math.asin(math.min(1, math.sqrt(h)));
  }

  /// Compass bearing from [a] to [b], 0 = north, clockwise, 0..360.
  static double bearing(LatLng a, LatLng b) {
    final la1 = _rad(a.latitude), la2 = _rad(b.latitude), dLng = _rad(b.longitude - a.longitude);
    final y = math.sin(dLng) * math.cos(la2);
    final x = math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(dLng);
    return (math.atan2(y, x) * 180 / math.pi + 360) % 360;
  }

  /// Straight interpolation between two nearby points (t = 0..1). Fine for the few hundred metres between fixes.
  static LatLng lerp(LatLng a, LatLng b, double t) =>
      LatLng(a.latitude + (b.latitude - a.latitude) * t, a.longitude + (b.longitude - a.longitude) * t);

  /// Turns from [from] to [to] degrees the short way round (350 -> 10 turns +20, not -340).
  static double lerpAngle(double from, double to, double t) {
    final diff = ((to - from + 540) % 360) - 180;
    return (from + diff * t + 360) % 360;
  }

  /// Where [p] falls on the road line: the index of the segment it is closest to, the closest point on that
  /// segment and how far [p] is from it in metres. Uses a flat projection, which is accurate at street scale.
  static ({int segment, LatLng onRoad, double offRoadMeters}) snap(List<LatLng> line, LatLng p) {
    if (line.isEmpty) return (segment: 0, onRoad: p, offRoadMeters: 0);
    if (line.length == 1) return (segment: 0, onRoad: line.first, offRoadMeters: meters(p, line.first));
    final k = math.cos(_rad(p.latitude));
    var best = (segment: 0, onRoad: line.first, offRoadMeters: double.infinity);
    for (var i = 0; i < line.length - 1; i++) {
      final a = line[i], b = line[i + 1];
      final ax = a.longitude * k, ay = a.latitude, bx = b.longitude * k, by = b.latitude;
      final px = p.longitude * k, py = p.latitude;
      final dx = bx - ax, dy = by - ay;
      final len2 = dx * dx + dy * dy;
      final t = len2 == 0 ? 0.0 : (((px - ax) * dx + (py - ay) * dy) / len2).clamp(0.0, 1.0);
      final q = LatLng(ay + dy * t, (ax + dx * t) / k);
      final d = meters(p, q);
      if (d < best.offRoadMeters) best = (segment: i, onRoad: q, offRoadMeters: d);
    }
    return best;
  }

  /// The road still ahead of a vehicle at [p]: from its snapped position to the end of [line].
  static List<LatLng> ahead(List<LatLng> line, LatLng p) {
    if (line.length < 2) return line;
    final s = snap(line, p);
    return [s.onRoad, ...line.sublist(s.segment + 1)];
  }

  /// Length of a line in metres.
  static double length(List<LatLng> line) {
    var total = 0.0;
    for (var i = 0; i < line.length - 1; i++) {
      total += meters(line[i], line[i + 1]);
    }
    return total;
  }
}
