import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' hide Path;

import '../../auth/af_api.dart';
import '../../shared/af_bus.dart';
import '../../shared/af_places.dart';
import '../theme/app_colors.dart';
import 'live_trip_geometry.dart';

/// Route colours as in Google Maps: blue road ahead with a darker edge, grey road already driven.
const _routeBlue = Color(0xFF1A73E8);
const _routeEdge = Color(0xFF1557B0);
const _routeDone = Color(0xFFB0B6BE);
const _etaGreen = Color(0xFF188038);

/// Time and distance left for the ambulance, worked out from the road route and its live position.
class LiveTripEta {
  const LiveTripEta({required this.minutes, required this.km, required this.estimated});
  final int minutes;
  final double km;

  /// True when the server could not get a road route and this is a straight-line guess.
  final bool estimated;

  /// Clock time of arrival, e.g. "10:42 AM".
  String arrivalClock([DateTime? now]) {
    final t = (now ?? DateTime.now()).add(Duration(minutes: minutes));
    final h = t.hour % 12 == 0 ? 12 : t.hour % 12;
    return '$h:${t.minute.toString().padLeft(2, '0')} ${t.hour < 12 ? 'AM' : 'PM'}';
  }

  String get distanceLabel => km >= 10 ? '${km.round()} km' : '${km.toStringAsFixed(1)} km';

  String get label {
    final dist = km >= 10 ? '${km.round()} km' : '${km.toStringAsFixed(1)} km';
    if (minutes <= 0) return 'Arriving · $dist';
    final h = minutes ~/ 60;
    final time = h > 0 ? '$h h ${minutes % 60} min' : '$minutes min';
    return '${estimated ? 'about ' : ''}$time · $dist';
  }
}

/// The customer's live trip map, like a ride-hailing app: the ambulance glides from one GPS fix to the next,
/// turns to face the way it is driving, and the road it still has to cover is drawn to the pickup (before
/// the patient is on board) or to the destination (after).
///
/// Fixes come over the realtime socket ([AfBus.liveFix]); a map opened mid-trip starts from the booking's
/// `trip.lastLocation`. Nothing here is made up: with no GPS yet the map says so and shows only the addresses.
class LiveTripMap extends StatefulWidget {
  const LiveTripMap({
    super.key,
    required this.bookingId,
    this.pickup,
    this.destination,
    required this.headingToDestination,
    this.reduceMotion = false,
    this.onEta,
    this.height = 420,
  });

  final String bookingId;
  final LatLng? pickup;
  final LatLng? destination;

  /// Patient on board: the route goes to the destination instead of the pickup.
  final bool headingToDestination;
  final bool reduceMotion;
  final ValueChanged<LiveTripEta?>? onEta;
  final double height;

  /// Road route lookup; tests replace it.
  static Future<AfRouteInfo?> Function(double, double, double, double) fetchRoute =
      (a, b, c, d) => AfPlaces.route(a, b, c, d, geometry: true);

  /// A GPS fix older than this is shown as "last seen", not live.
  static const staleAfter = Duration(seconds: 60);

  @override
  State<LiveTripMap> createState() => _LiveTripMapState();
}

class _LiveTripMapState extends State<LiveTripMap> with TickerProviderStateMixin {
  final _map = MapController();
  bool _mapReady = false;

  late final AnimationController _glide = AnimationController(vsync: this)..addListener(_onGlide);
  late final AnimationController _camera =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..addListener(_onCamera);
  MapCamera? _camFrom, _camTo;

  late final AnimationController _pulse =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1800));

  LatLng? _from, _to, _pos; // glide start, glide end, where the marker is drawn now
  double _bearingFrom = 0, _bearingTo = 0, _bearing = 0;
  DateTime? _lastFixAt; // when the newest fix reached the app
  DateTime? _seenAt; // when the newest fix was taken
  String? _fixKey;

  List<LatLng> _route = const []; // the whole road line to the target, as last fetched
  List<LatLng> _ahead = const []; // the part still ahead of the ambulance
  AfRouteInfo? _routeInfo;
  LatLng? _routeTarget;
  DateTime? _routeFetchedAt;
  bool _routing = false;

  bool _follow = true; // keep the ambulance and the target in view until the customer moves the map
  Timer? _clock;
  bool _asking = false;

  LatLng? get _target => widget.headingToDestination ? widget.destination : widget.pickup;

  @override
  void initState() {
    super.initState();
    AfBus.instance.locationPings.addListener(_onFix);
    AfBus.instance.addListener(_onFix); // a booking update can carry a newer trip.lastLocation
    if (!widget.reduceMotion) _pulse.repeat();
    _clock = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted) return;
      setState(() {}); // "updated 20 s ago"
      // No live update lately (the socket may be blocked or reconnecting): ask the server for the last fix.
      final heard = _lastFixAt;
      if (!_asking && (heard == null || DateTime.now().difference(heard) > const Duration(seconds: 8))) {
        _asking = true;
        unawaited(AfBus.instance.refreshBooking(widget.bookingId).whenComplete(() => _asking = false));
      }
    });
    _onFix();
  }

  @override
  void didUpdateWidget(LiveTripMap old) {
    super.didUpdateWidget(old);
    if (old.headingToDestination != widget.headingToDestination || old.bookingId != widget.bookingId) {
      _route = const [];
      _ahead = const [];
      _routeInfo = null;
      _routeTarget = null;
      _follow = true;
      _onFix();
      _fitView();
    }
    if (old.reduceMotion != widget.reduceMotion) {
      widget.reduceMotion ? _pulse.stop() : _pulse.repeat();
    }
  }

  @override
  void dispose() {
    AfBus.instance.locationPings.removeListener(_onFix);
    AfBus.instance.removeListener(_onFix);
    _clock?.cancel();
    _glide.dispose();
    _camera.dispose();
    _pulse.dispose();
    super.dispose();
  }

  /// The newest position the app knows: the live socket fix, else the booking's last stored fix.
  ({LatLng point, DateTime? seenAt, double? heading, String key})? _latest() {
    final live = AfBus.instance.liveFix(widget.bookingId);
    final trip = AfBus.instance.byId(widget.bookingId)?.trip;
    final storedAt = DateTime.tryParse(trip?.lastObservedAt ?? '')?.subtract(AfApi.serverAhead).toLocal();
    if (live != null && (storedAt == null || !live.seenAt.isBefore(storedAt))) {
      return (
        point: LatLng(live.lat, live.lng),
        seenAt: live.seenAt,
        heading: live.headingDegrees,
        key: '${live.lat},${live.lng},${live.observedAt}',
      );
    }
    if (trip?.lastLat != null && trip?.lastLng != null) {
      return (
        point: LatLng(trip!.lastLat!, trip.lastLng!),
        seenAt: storedAt,
        heading: null,
        key: '${trip.lastLat},${trip.lastLng},${trip.lastObservedAt}',
      );
    }
    return null;
  }

  void _onFix() {
    if (!mounted) return;
    final fix = _latest();
    if (fix == null || fix.key == _fixKey) return;
    _fixKey = fix.key;
    final now = DateTime.now();
    final next = fix.point;
    final first = _pos == null;

    // Turn to face the way the ambulance is moving (the phone's heading when it sends one).
    var heading = fix.heading;
    if (heading == null && _pos != null && LiveTripGeometry.meters(_pos!, next) > 3) {
      heading = LiveTripGeometry.bearing(_pos!, next);
    }
    if (heading == null && first && _target != null) heading = LiveTripGeometry.bearing(next, _target!);

    // Glide over about the time between fixes, so the marker keeps moving until the next one arrives.
    final gap = _lastFixAt == null ? const Duration(seconds: 2) : now.difference(_lastFixAt!);
    final jump = _pos == null ? 0.0 : LiveTripGeometry.meters(_pos!, next);
    final snap = first || widget.reduceMotion || jump > 2000;
    _lastFixAt = now;
    _seenAt = fix.seenAt;

    _from = snap ? next : _pos;
    _to = next;
    _bearingFrom = _bearing;
    _bearingTo = heading ?? _bearing;
    if (snap) {
      _pos = next;
      _bearing = _bearingTo;
      _glide.stop();
      _trimRoute();
      setState(() {});
    } else {
      final ms = gap.inMilliseconds.clamp(800, 6000);
      _glide
        ..duration = Duration(milliseconds: ms)
        ..forward(from: 0);
    }
    _maybeRefetchRoute(next);
    if (first) {
      _fitView(animate: false);
    } else {
      _keepInView(next);
    }
  }

  void _onGlide() {
    final from = _from, to = _to;
    if (from == null || to == null) return;
    final t = Curves.linear.transform(_glide.value);
    final turn = Curves.easeOut.transform((_glide.value * 3).clamp(0.0, 1.0)); // turn quickly, then drive
    setState(() {
      _pos = LiveTripGeometry.lerp(from, to, t);
      _bearing = LiveTripGeometry.lerpAngle(_bearingFrom, _bearingTo, turn);
      _trimRoute();
    });
  }

  void _trimRoute() {
    final pos = _pos;
    if (pos == null || _route.length < 2) {
      _ahead = _route;
      _publishEta();
      return;
    }
    _ahead = LiveTripGeometry.ahead(_route, pos);
    _publishEta();
  }

  LiveTripEta? _lastEta;

  /// The road already driven since this route was drawn, for the grey part of the line.
  List<LatLng> _driven() {
    final pos = _pos;
    if (pos == null || _route.length < 2) return const [];
    final s = LiveTripGeometry.snap(_route, pos);
    return [..._route.sublist(0, s.segment + 1), s.onRoad];
  }

  void _publishEta() {
    final info = _routeInfo;
    LiveTripEta? eta;
    if (info != null && _route.length >= 2 && _pos != null) {
      final total = LiveTripGeometry.length(_route);
      final left = LiveTripGeometry.length([_pos!, ..._ahead.skip(1)]);
      final share = total <= 0 ? 0.0 : (left / total).clamp(0.0, 1.0);
      final minutes = ((info.durationMinutes ?? 0) * share).ceil();
      eta = LiveTripEta(minutes: minutes, km: left / 1000, estimated: info.estimated);
    }
    if (eta?.minutes == _lastEta?.minutes && (eta?.km ?? 0).toStringAsFixed(1) == (_lastEta?.km ?? 0).toStringAsFixed(1)) {
      return;
    }
    _lastEta = eta;
    final cb = widget.onEta;
    if (cb != null) WidgetsBinding.instance.addPostFrameCallback((_) => cb(eta));
  }

  /// Ask the server for the road again when the target changed, the ambulance left the drawn road, or the
  /// last route is a minute old (for a fresh time estimate). At most one lookup every 15 seconds.
  Future<void> _maybeRefetchRoute(LatLng from) async {
    final target = _target;
    if (target == null || _routing) return;
    final now = DateTime.now();
    final sameTarget = _routeTarget != null && LiveTripGeometry.meters(_routeTarget!, target) < 5;
    final age = _routeFetchedAt == null ? null : now.difference(_routeFetchedAt!);
    final offRoad = _route.length >= 2 && LiveTripGeometry.snap(_route, from).offRoadMeters > 60;
    final due = !sameTarget || _route.isEmpty || offRoad || (age != null && age > const Duration(seconds: 60));
    if (!due || (sameTarget && age != null && age < const Duration(seconds: 15))) return;
    _routing = true;
    try {
      final info = await LiveTripMap.fetchRoute(from.latitude, from.longitude, target.latitude, target.longitude);
      if (!mounted) return;
      _routeFetchedAt = DateTime.now();
      _routeTarget = target;
      if (info != null) {
        _routeInfo = info;
        _route = info.points.length >= 2
            ? [for (final p in info.points) LatLng(p[0], p[1])]
            : [from, target];
        setState(_trimRoute);
      }
    } finally {
      _routing = false;
    }
  }

  List<LatLng> _viewPoints() => [
        if (_pos != null) _pos!,
        if (_target != null) _target!,
        if (_pos == null && widget.pickup != null) widget.pickup!,
        if (_pos == null && widget.destination != null) widget.destination!,
      ];

  /// Moves the camera to show the ambulance and where it is going, gliding there like Google Maps does
  /// (straight away the first time, or with reduced motion).
  void _fitView({bool animate = true}) {
    if (!_mapReady) return;
    final pts = _viewPoints();
    if (pts.isEmpty) return;
    try {
      final now = _map.camera;
      final MapCamera to;
      if (pts.length == 1 || LiveTripGeometry.meters(pts.first, pts.last) < 30) {
        to = now.withPosition(center: pts.first, zoom: 16);
      } else {
        to = CameraFit.bounds(
          bounds: LatLngBounds.fromPoints(pts),
          padding: const EdgeInsets.fromLTRB(48, 72, 76, 130), // right: clear of the zoom buttons, bottom: of the time card
          maxZoom: 17,
        ).fit(now);
      }
      if (!animate || widget.reduceMotion) {
        _camera.stop();
        _map.move(to.center, to.zoom);
        return;
      }
      _camFrom = now;
      _camTo = to;
      _camera.forward(from: 0);
    } catch (_) {
      // map not laid out yet; onMapReady fits it
    }
  }

  void _onCamera() {
    final a = _camFrom, b = _camTo;
    if (a == null || b == null) return;
    final t = Curves.easeInOutCubic.transform(_camera.value);
    try {
      _map.move(LiveTripGeometry.lerp(a.center, b.center, t), a.zoom + (b.zoom - a.zoom) * t);
    } catch (_) {}
  }

  void _zoom(double by) {
    try {
      setState(() => _follow = false);
      _camFrom = _map.camera;
      _camTo = _map.camera.withPosition(zoom: (_map.camera.zoom + by).clamp(3.0, 18.0));
      _camera.duration = const Duration(milliseconds: 300);
      _camera.forward(from: 0).whenComplete(() => _camera.duration = const Duration(milliseconds: 900));
    } catch (_) {}
  }

  /// Follow mode: when the ambulance nears the edge of the view, fit the view to it and the target again.
  void _keepInView(LatLng p) {
    if (!_follow || !_mapReady) return;
    try {
      final b = _map.camera.visibleBounds;
      final latPad = (b.north - b.south) * 0.15, lngPad = (b.east - b.west) * 0.15;
      final cardPad = (b.north - b.south) * (100 / widget.height).clamp(0.15, 0.4); // the time card covers the bottom
      final inside = p.latitude < b.north - latPad &&
          p.latitude > b.south + cardPad &&
          p.longitude < b.east - lngPad &&
          p.longitude > b.west + lngPad;
      if (!inside) _fitView();
    } catch (_) {}
  }

  String _seenLabel() {
    final at = _seenAt;
    if (at == null) return 'Live';
    final ago = DateTime.now().difference(at);
    if (ago < const Duration(seconds: 15)) return 'Live';
    if (ago < const Duration(minutes: 1)) return 'Updated ${ago.inSeconds} s ago';
    if (ago < const Duration(hours: 1)) return 'Last seen ${ago.inMinutes} min ago';
    return 'Last seen ${ago.inHours} h ago';
  }

  @override
  Widget build(BuildContext context) {
    final pos = _pos;
    final stale = _seenAt != null && DateTime.now().difference(_seenAt!) > LiveTripMap.staleAfter;
    final center = pos ?? widget.pickup ?? widget.destination ?? const LatLng(20.5937, 78.9629);
    final ahead = pos == null || _ahead.isEmpty ? _ahead : [pos, ..._ahead.skip(1)];
    final driven = _driven();
    final eta = _lastEta;

    return SizedBox(
      height: widget.height,
      width: double.infinity,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(22),
        child: Stack(
          children: [
            FlutterMap(
              mapController: _map,
              options: MapOptions(
                initialCenter: center,
                initialZoom: pos != null || widget.pickup != null ? 15 : 4.5,
                interactionOptions: const InteractionOptions(
                  flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
                ),
                onMapReady: () {
                  _mapReady = true;
                  _fitView(animate: false);
                },
                onPositionChanged: (_, hasGesture) {
                  if (hasGesture) {
                    _camera.stop();
                    if (_follow) setState(() => _follow = false);
                  }
                },
              ),
              children: [
                TileLayer(
                  urlTemplate: AfPlaces.tileUrl,
                  userAgentPackageName: 'com.ambulancefirst.app',
                ),
                if (ahead.length >= 2 || driven.length >= 2)
                  PolylineLayer(polylines: [
                    if (driven.length >= 2)
                      Polyline(points: driven, strokeWidth: 6, color: _routeDone, borderStrokeWidth: 1.5, borderColor: Colors.white),
                    if (ahead.length >= 2)
                      Polyline(
                        points: ahead,
                        strokeWidth: 7,
                        color: stale ? AppColors.mutedText : _routeBlue,
                        borderStrokeWidth: 2,
                        borderColor: stale ? AppColors.secondaryText : _routeEdge,
                        pattern: _routeInfo?.estimated == true
                            ? StrokePattern.dashed(segments: const [10, 8])
                            : const StrokePattern.solid(),
                      ),
                  ]),
                MarkerLayer(markers: [
                  if (widget.pickup != null)
                    Marker(
                      point: widget.pickup!,
                      width: 30,
                      height: 30,
                      child: const _PlaceDot(color: AppColors.successGreen, label: 'Pickup'),
                    ),
                  if (widget.destination != null)
                    Marker(
                      point: widget.destination!,
                      width: 40,
                      height: 40,
                      alignment: Alignment.topCenter,
                      child: Semantics(
                        label: 'Destination',
                        child: const Icon(Icons.location_on, color: AppColors.ambulanceCrimson, size: 40),
                      ),
                    ),
                  if (pos != null)
                    Marker(
                      point: pos,
                      width: 76,
                      height: 76,
                      child: Semantics(
                        key: const ValueKey('live-ambulance'),
                        label: 'Ambulance',
                        child: AnimatedBuilder(
                          animation: _pulse,
                          builder: (_, __) => CustomPaint(
                            painter: _AmbulancePainter(
                              bearing: _bearing,
                              pulse: widget.reduceMotion || stale ? null : _pulse.value,
                              faded: stale,
                            ),
                          ),
                        ),
                      ),
                    ),
                ]),
                SimpleAttributionLayer(builder: (_) => const Text('OpenStreetMap contributors')),
              ],
            ),
            Positioned(
              left: 12,
              top: 12,
              child: _Chip(
                dotColor: pos == null ? AppColors.mutedText : (stale ? AppColors.warningAmber : AppColors.successGreen),
                text: pos == null ? 'Waiting for ambulance GPS' : _seenLabel(),
              ),
            ),
            // Google Maps-style controls on the right: zoom in/out and "re-centre"
            Positioned(
              right: 12,
              top: 12,
              child: Column(children: [
                _RoundButton(icon: Icons.add, tooltip: 'Zoom in', onTap: () => _zoom(1)),
                const SizedBox(height: 8),
                _RoundButton(icon: Icons.remove, tooltip: 'Zoom out', onTap: () => _zoom(-1)),
              ]),
            ),
            if (pos != null)
              Positioned(
                right: 12,
                bottom: eta != null ? 92 : 30,
                child: _RoundButton(
                  key: const ValueKey('live-recentre'),
                  icon: _follow ? Icons.navigation : Icons.navigation_outlined,
                  tooltip: 'Re-centre on the ambulance',
                  highlighted: !_follow,
                  onTap: () {
                    setState(() => _follow = true);
                    _fitView();
                  },
                ),
              ),
            if (pos != null && eta != null)
              Positioned(
                left: 12,
                right: 12,
                bottom: 24,
                child: _EtaCard(
                  eta: eta,
                  toDestination: widget.headingToDestination,
                  stale: stale,
                ),
              ),
            if (pos == null)
              Positioned(
                left: 12,
                right: 12,
                bottom: 36,
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white.withAlpha(240),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: const Text(
                    "The ambulance will appear here as soon as the driver's phone shares its location.",
                    style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText, height: 1.35),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.dotColor, required this.text});
  final Color dotColor;
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: AppColors.cardBorder),
          boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 6, offset: Offset(0, 2))],
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 8, height: 8, decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle)),
          const SizedBox(width: 6),
          Text(text,
              style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
        ]),
      );
}

class _PlaceDot extends StatelessWidget {
  const _PlaceDot({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) => Semantics(
        label: label,
        child: Center(
          child: Container(
            width: 22,
            height: 22,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 4),
              boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
            ),
          ),
        ),
      );
}

/// A top-down ambulance, nose up at bearing 0, turned to [bearing]; a soft pulse ring under it while live.
class _AmbulancePainter extends CustomPainter {
  _AmbulancePainter({required this.bearing, this.pulse, this.faded = false});
  final double bearing;
  final double? pulse;
  final bool faded;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final accent = faded ? AppColors.mutedText : AppColors.ambulanceCrimson;
    if (pulse != null) {
      final r = 14 + 22 * pulse!;
      canvas.drawCircle(c, r, Paint()..color = AppColors.ambulanceCrimson.withAlpha((70 * (1 - pulse!)).round()));
    }
    canvas.save();
    canvas.translate(c.dx, c.dy);
    canvas.rotate(bearing * math.pi / 180);
    const w = 20.0, h = 36.0;
    final body = RRect.fromRectAndRadius(const Rect.fromLTWH(-w / 2, -h / 2, w, h), const Radius.circular(6));
    canvas.drawShadow(Path()..addRRect(body), Colors.black, 3, false);
    canvas.drawRRect(body, Paint()..color = Colors.white);
    canvas.drawRRect(
        body,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.2
          ..color = const Color(0xFFB8C2CF));
    // windscreen at the nose
    canvas.drawRRect(
        RRect.fromRectAndRadius(const Rect.fromLTWH(-w / 2 + 3, -h / 2 + 4, w - 6, 6), const Radius.circular(2)),
        Paint()..color = AppColors.primaryDark.withAlpha(faded ? 110 : 220));
    // light bar
    canvas.drawRect(const Rect.fromLTWH(-w / 2 + 3, -h / 2 + 12, w - 6, 3), Paint()..color = accent);
    // red cross on the roof
    final cross = Paint()..color = accent;
    canvas.drawRect(const Rect.fromLTWH(-2, 0, 4, 12), cross);
    canvas.drawRect(const Rect.fromLTWH(-6, 4, 12, 4), cross);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _AmbulancePainter old) =>
      old.bearing != bearing || old.pulse != pulse || old.faded != faded;
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({super.key, required this.icon, required this.tooltip, required this.onTap, this.highlighted = false});
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final bool highlighted;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: tooltip,
        child: Material(
          color: Colors.white,
          shape: const CircleBorder(),
          elevation: 3,
          shadowColor: const Color(0x55000000),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 42,
              height: 42,
              child: Icon(icon, size: 22, color: highlighted ? _routeBlue : const Color(0xFF5F6368)),
            ),
          ),
        ),
      );
}

/// The time-left card at the bottom of the map, laid out like Google Maps: big green minutes, distance, arrival.
class _EtaCard extends StatelessWidget {
  const _EtaCard({required this.eta, required this.toDestination, required this.stale});
  final LiveTripEta eta;
  final bool toDestination;
  final bool stale;

  @override
  Widget build(BuildContext context) {
    final minutes = eta.minutes <= 0 ? 'Arriving' : (eta.minutes >= 60 ? '${eta.minutes ~/ 60} h ${eta.minutes % 60} min' : '${eta.minutes} min');
    return Container(
      key: const ValueKey('live-eta-card'),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 10, offset: Offset(0, 3))],
      ),
      child: Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text.rich(TextSpan(children: [
              TextSpan(
                text: minutes,
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: stale ? AppColors.warningAmber : _etaGreen),
              ),
              TextSpan(
                text: '  (${eta.distanceLabel})',
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Color(0xFF5F6368)),
              ),
            ])),
            const SizedBox(height: 2),
            Text(
              '${toDestination ? 'Reaches the hospital' : 'Reaches your pickup'} at ${eta.arrivalClock()}'
              '${eta.estimated ? ' (approx.)' : ''}',
              style: const TextStyle(fontSize: 12.5, color: Color(0xFF5F6368)),
            ),
          ]),
        ),
        Container(
          padding: const EdgeInsets.all(8),
          decoration: const BoxDecoration(color: Color(0xFFE8F0FE), shape: BoxShape.circle),
          child: Icon(toDestination ? Icons.local_hospital_outlined : Icons.person_pin_circle_outlined, color: _routeBlue, size: 22),
        ),
      ]),
    );
  }
}
