import 'dart:async';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import 'active_trip_screen.dart';

class GpsFreshnessScreen extends StatefulWidget {
  const GpsFreshnessScreen({
    super.key,
    this.refreshInterval = const Duration(seconds: 9),
    @visibleForTesting this.refreshForTesting,
  });

  final Duration refreshInterval;

  @visibleForTesting
  final Future<void> Function()? refreshForTesting;

  @override
  State<GpsFreshnessScreen> createState() => _GpsFreshnessScreenState();
}

class _GpsFreshnessScreenState extends State<GpsFreshnessScreen> {
  Timer? _ageTimer;
  Position? _position;
  DateTime? _fixTime;
  String? _error;
  bool _isRefreshing = false;
  bool _refreshQueued = false;
  int _secondsUntilRefresh = 9;

  @override
  void initState() {
    super.initState();
    _secondsUntilRefresh = widget.refreshInterval.inSeconds;
    _ageTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      var refreshNow = false;
      setState(() {
        _secondsUntilRefresh--;
        if (_secondsUntilRefresh <= 0) {
          _secondsUntilRefresh = widget.refreshInterval.inSeconds;
          if (_isRefreshing) {
            _refreshQueued = true;
          } else {
            refreshNow = true;
          }
        }
      });
      if (refreshNow) {
        unawaited(_refreshDeviceGps(requestPermission: false));
      }
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _refreshDeviceGps();
    });
  }

  @override
  void dispose() {
    _ageTimer?.cancel();
    super.dispose();
  }

  Future<void> _refreshDeviceGps({bool requestPermission = true}) async {
    if (_isRefreshing) {
      _refreshQueued = true;
      return;
    }
    setState(() {
      _isRefreshing = true;
      _error = null;
    });
    try {
      final refreshForTesting = widget.refreshForTesting;
      if (refreshForTesting != null) {
        await refreshForTesting();
        return;
      }
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw const FormatException('Location services are disabled.');
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied && requestPermission) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw const FormatException(
          'Location permission is not available. Enable it to refresh device GPS.',
        );
      }
      final position = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 15),
      );
      if (!mounted) return;
      await context.read<DriverState>().recordDeviceGpsObservation(
        GeoCoordinate(
          latitude: position.latitude,
          longitude: position.longitude,
        ),
        observedAt: position.timestamp,
      );
      if (!mounted) return;
      setState(() {
        _position = position;
        _fixTime = position.timestamp;
      });
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      _isRefreshing = false;
      if (mounted) {
        setState(() {});
        if (_refreshQueued) {
          _refreshQueued = false;
          unawaited(_refreshDeviceGps(requestPermission: false));
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final publishedObservation = context
        .watch<DriverState>()
        .latestGpsObservation;
    final age = _fixTime == null
        ? null
        : DateTime.now().difference(_fixTime!).inSeconds.clamp(0, 999999);
    final coordinate = _position == null
        ? null
        : GeoCoordinate(
            latitude: _position!.latitude,
            longitude: _position!.longitude,
          );
    final isFresh = age != null && age < 15;
    final status = age == null
        ? 'NO FIX'
        : isFresh
        ? 'LIVE / ACCURATE'
        : 'STALE';
    final ageLabel = age == null
        ? 'Waiting for fix'
        : age == 0
        ? 'Just now'
        : '$age sec ago';

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Telemetry Diagnostics',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          Text(
            'Live Location Telemetry',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Device GPS hardware status and last received fix',
            style: Theme.of(context).textTheme.bodySmall
                ?.copyWith(color: AppColors.textMuted),
          ),
          const SizedBox(height: 14),
          _buildTelemetryCard(
            coordinate: coordinate,
            ageLabel: ageLabel,
            status: status,
            isFresh: isFresh,
          ),
          const SizedBox(height: 12),
          _buildPublishedTripGps(publishedObservation),
          const SizedBox(height: 12),
          if (_error != null) ...[
            _notice(_error!, isError: true),
            const SizedBox(height: 12),
          ],
          _notice(
            'LOCATION SHARING NOTICE\nGPS refreshes automatically every 9 seconds while this screen is open. Next refresh in $_secondsUntilRefresh seconds. While you are on duty your position goes to Operations, and during a trip also to the customer.',
          ),
          const SizedBox(height: 12),
          _buildTroubleshooting(context),
        ],
      ),
    );
  }

  Widget _buildPublishedTripGps(GpsObservation? observation) {
    final freshness =
        observation?.freshnessLabelAt(DateTime.now().toUtc()) ?? 'Unavailable';
    final source = observation?.source.name ?? 'No active trip GPS';
    final coordinates = observation == null
        ? 'No trip coordinates published'
        : '${observation.coordinate.latitude.toStringAsFixed(6)}, '
              '${observation.coordinate.longitude.toStringAsFixed(6)}';
    final timestamp =
        observation?.observedAt.toIso8601String() ?? 'No observation timestamp';
    final color = freshness == 'Fresh'
        ? AppColors.green
        : freshness == 'Stale'
        ? AppColors.warningAmber
        : AppColors.textMuted;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'PUBLISHED TRIP GPS · $freshness',
            style: TextStyle(
              color: color,
              fontSize: 11,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 6),
          Text('$source · $coordinates'),
          const SizedBox(height: 3),
          Text(
            'Observed at $timestamp',
            style: const TextStyle(color: AppColors.textMuted, fontSize: 11),
          ),
        ],
      ),
    );
  }

  Widget _buildTelemetryCard({
    required GeoCoordinate? coordinate,
    required String ageLabel,
    required String status,
    required bool isFresh,
  }) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: isFresh ? AppColors.greenLight : AppColors.amberLight,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  Icons.gps_fixed_rounded,
                  color: isFresh ? AppColors.green : AppColors.warningAmber,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'GPS FIX FRESHNESS',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textMuted,
                      ),
                    ),
                    Text(
                      ageLabel,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
              _statusPill(
                status,
                isFresh
                    ? AppColors.green
                    : coordinate == null
                    ? AppColors.textMuted
                    : AppColors.emergencyRed,
              ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _metric(
                  'HARDWARE ACCURACY',
                  _position == null
                      ? 'Unavailable'
                      : '±${_position!.accuracy.toStringAsFixed(0)} meters',
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _metric(
                  'ESTIMATED SPEED',
                  _position == null
                      ? 'Unavailable'
                      : '${(_position!.speed * 3.6).toStringAsFixed(0)} km/h',
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _metric(
            'LATITUDE / LONGITUDE',
            coordinate == null
                ? 'Waiting for a valid fix'
                : '${coordinate.latitude.toStringAsFixed(5)}, ${coordinate.longitude.toStringAsFixed(5)}',
          ),
          const SizedBox(height: 8),
          _metric('PROVIDER MODE', 'Device GPS'),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: _isRefreshing ? null : _refreshDeviceGps,
              icon: _isRefreshing
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.refresh_rounded),
              label: Text(
                _isRefreshing ? 'Refreshing…' : 'Force Refresh GPS Fix',
              ),
            ),
          ),
          if (_fixTime != null) ...[
            const SizedBox(height: 8),
            Text(
              'Last fix: ${_fixTime!.toLocal()}',
              style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
            ),
          ],
        ],
      ),
    );
  }

  Widget _metric(String label, String value) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 9,
              fontWeight: FontWeight.w800,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            value,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }

  Widget _statusPill(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 9,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
  }

  Widget _notice(String text, {bool isError = false}) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isError ? AppColors.redLight : const Color(0xFFEAF2FA),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isError ? AppColors.emergencyRed : const Color(0xFFCBDCEB),
        ),
      ),
      child: Text(
        text,
        style: TextStyle(
          color: isError ? AppColors.emergencyRed : AppColors.textPrimary,
          fontSize: 13,
          height: 1.45,
        ),
      ),
    );
  }

  Widget _buildTroubleshooting(BuildContext context) {
    final hasTrip = context.watch<DriverState>().activeTrip != null;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'TROUBLESHOOTING GPS STALE FIXES',
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w900,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: hasTrip
                ? () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const ActiveTripScreen()),
                  )
                : (_isRefreshing ? null : _refreshDeviceGps),
            icon: Icon(hasTrip ? Icons.map_outlined : Icons.gps_fixed_rounded),
            label: Text(
              hasTrip ? 'Open active trip map' : 'Refresh device GPS',
            ),
          ),
        ],
      ),
    );
  }
}
