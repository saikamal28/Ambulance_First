import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:maplibre/maplibre.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../shared/af_reason.dart';
import '../models/models.dart';
import '../services/directions_service.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import '../widgets/sos_dialog.dart';
import 'handover_screen.dart';

class ActiveTripScreen extends StatefulWidget {
  const ActiveTripScreen({super.key, this.useExternalMap});

  @visibleForTesting
  final bool? useExternalMap;

  @override
  State<ActiveTripScreen> createState() => _ActiveTripScreenState();
}

class _ActiveTripScreenState extends State<ActiveTripScreen> {
  MapController? _mapController;
  String? _lastFittedTripKey;
  DrivingRoute? _lastFittedRoute;
  String? _locationTrackingBookingId;

  @override
  void dispose() {
    // MapLibreMap owns and disposes its controller when the map widget is removed.
    _mapController = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final driverState = context.watch<DriverState>();
    final trip = driverState.activeTrip;

    if (trip == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Active Trip')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Text(
              driverState.isRestoringTrip
                  ? 'Restoring active booking…'
                  : driverState.navigationError ??
                        'No active mission in progress.',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      );
    }

    if (_locationTrackingBookingId != trip.bookingId) {
      _locationTrackingBookingId = trip.bookingId;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          context.read<DriverState>().startNavigationUpdates();
        }
      });
    }

    final isEnRouteToPickup = trip.navigationPhase == NavigationPhase.toPickup;
    final navTarget = trip.navigationPhase == NavigationPhase.completed
        ? trip.destination
        : trip.navigationDestination;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          trip.bookingRef,
          style: const TextStyle(
            fontWeight: FontWeight.w900,
            color: AppColors.textPrimary,
          ),
        ),
        actions: [
          IconButton(
            icon: Icon(
              driverState.voiceGuidanceEnabled
                  ? Icons.volume_up_rounded
                  : Icons.volume_off_rounded,
              color: driverState.voiceGuidanceEnabled
                  ? AppColors.green
                  : AppColors.textMuted,
            ),
            onPressed: () => driverState.toggleVoiceGuidance(),
            tooltip: 'Toggle Voice Guidance',
          ),
          IconButton(
            icon: const Icon(
              Icons.warning_amber_rounded,
              color: AppColors.emergencyRed,
            ),
            onPressed: () => showSosDialog(context),
            tooltip: 'SOS Alert',
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 8,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // 1. 6-STEP STATE STEPPER
                    _buildStepTimeline(trip.stage, trip.vehicleLevel),
                    const SizedBox(height: 14),

                    // 2. MAPLIBRE IN-APP NAVIGATION MAP
                    widget.useExternalMap == true
                        ? _buildExternalMapCard(trip, navTarget, driverState)
                        : _buildMapLibreCard(trip, navTarget, driverState),
                    const SizedBox(height: 14),

                    // 3. CLINICAL BRIEFING CARD
                    _buildClinicalBriefingCard(trip),
                    const SizedBox(height: 14),

                    // 4. PICKUP & DESTINATION CARDS
                    _buildRouteLegCard(
                      title: 'Pickup Location',
                      location: trip.pickup,
                      isCurrent: isEnRouteToPickup,
                      isCompleted:
                          trip.stage.index >= TripStage.patientLoaded.index,
                    ),
                    const SizedBox(height: 10),
                    _buildRouteLegCard(
                      title: 'Destination Facility',
                      location: trip.destination,
                      isCurrent: !isEnRouteToPickup,
                      isCompleted: trip.stage == TripStage.handoverCompleted,
                    ),
                    const SizedBox(height: 24),
                  ],
                ),
              ),
            ),

            // FIXED BOTTOM ACTION BAR
            _buildBottomActionBar(context, driverState, trip),
          ],
        ),
      ),
    );
  }

  Widget _buildStepTimeline(TripStage currentStage, String vehicleLevel) {
    const steps = ['Accept', 'Arrive', 'Loaded', 'Transit', 'Bay', 'Handover'];

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'MISSION PROGRESS',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                  color: AppColors.textMuted,
                ),
              ),
              Text(
                vehicleLevel,
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                  color: AppColors.green,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: List.generate(steps.length, (index) {
              final isPassed = index < currentStage.index;
              final isCurrent = index == currentStage.index;

              return Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  child: Column(
                    children: [
                      Container(
                        height: 6,
                        decoration: BoxDecoration(
                          color: isPassed
                              ? AppColors.green
                              : isCurrent
                              ? AppColors.green
                              : const Color(0xFFE2E8F0),
                          borderRadius: BorderRadius.circular(3),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        steps[index],
                        style: TextStyle(
                          fontSize: 8.5,
                          fontWeight: isCurrent
                              ? FontWeight.bold
                              : FontWeight.normal,
                          color: isCurrent
                              ? AppColors.textPrimary
                              : AppColors.textMuted,
                        ),
                        maxLines: 1,
                      ),
                    ],
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }

  Widget _buildMapLibreCard(
    ActiveTrip trip,
    LocationPoint navTarget,
    DriverState state,
  ) {
    final pickup = trip.pickup.coordinate;
    final destination = trip.destination.coordinate;
    if (pickup == null || destination == null) {
      return _mapMessage(
        'This booking is missing valid pickup or destination coordinates.',
      );
    }

    final route = state.drivingRoute;
    final routePoints = route?.points
            .map((point) => Geographic(
                  lon: point.longitude,
                  lat: point.latitude,
                ))
            .toList(growable: false) ??
        const <Geographic>[];
    final tripKey = '${trip.bookingId}:${trip.navigationPhase}';
    if (_lastFittedTripKey != tripKey || _lastFittedRoute != route) {
      _lastFittedTripKey = tripKey;
      _lastFittedRoute = route;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _fitMapToRoute(trip, route);
      });
    }

    final pickupPoint = Geographic(lon: pickup.longitude, lat: pickup.latitude);
    final destinationPoint = Geographic(
      lon: destination.longitude,
      lat: destination.latitude,
    );
    final driverLocation = trip.driverLocation;
    final driverPoint = driverLocation != null && driverLocation.isValid
        ? Geographic(
            lon: driverLocation.longitude,
            lat: driverLocation.latitude,
          )
        : null;

    return Container(
      height: 300,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          MapLibreMap(
            options: MapOptions(
              style: MapStyle.url(
                'https://tiles.openfreemap.org/styles/liberty',
              ),
              initCamera: _initialCamera(trip, route),
              minZoom: 4,
              maxZoom: 19,
            ),
            onMapCreated: (controller) {
              _mapController = controller;
              _fitMapToRoute(trip, route);
            },
            onError: (event) {
              debugPrint('MapLibre error: ${event.message}');
            },
            layers: [
              if (routePoints.length > 1) ...[
                PolylineLayer(
                  id: 'active-trip-route-casing',
                  polylines: [Feature(geometry: LineString.from(routePoints))],
                  color: const Expression.literal(Color(0xFF1A56C4)),
                  width: const Expression.literal(9),
                ),
                PolylineLayer(
                  id: 'active-trip-route',
                  polylines: [Feature(geometry: LineString.from(routePoints))],
                  color: const Expression.literal(Color(0xFF4285F4)),
                  width: const Expression.literal(6),
                ),
              ],
              MarkerLayer(
                id: 'pickup-marker',
                points: [
                  Feature(geometry: Point(pickupPoint)),
                ],
                icon: const MarkerIcon.iconData(
                  Icons.location_on,
                  color: Color(0xFF16A34A),
                  size: 42,
                ),
                iconAnchor: const Expression.literal(IconAnchor.bottom),
              ),
              MarkerLayer(
                id: 'destination-marker',
                points: [
                  Feature(geometry: Point(destinationPoint)),
                ],
                icon: const MarkerIcon.iconData(
                  Icons.local_hospital_rounded,
                  color: Color(0xFFDC2626),
                  size: 36,
                ),
                iconAnchor: const Expression.literal(IconAnchor.bottom),
              ),
              if (driverPoint != null)
                MarkerLayer(
                  id: 'driver-current-location',
                  points: [
                    Feature(geometry: Point(driverPoint)),
                  ],
                  icon: const MarkerIcon.iconData(
                    Icons.local_shipping_rounded,
                    color: Color(0xFF2563EB),
                    size: 38,
                  ),
                  iconAnchor: const Expression.literal(IconAnchor.center),
                ),
            ],
            children: const [
              SourceAttribution(keepExpanded: true),
            ],
          ),
          Positioned(
            top: 12,
            left: 12,
            right: 12,
            child: Align(
              alignment: Alignment.topLeft,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _routeStatus(state, navTarget, route),
                  const SizedBox(height: 6),
                  _gpsStatus(trip),
                ],
              ),
            ),
          ),
          Positioned(
            right: 12,
            bottom: 12,
            child: FloatingActionButton.small(
              heroTag: 'recenter_maplibre',
              backgroundColor: Colors.white,
              foregroundColor: AppColors.green,
              onPressed: () => _fitMapToRoute(trip, state.drivingRoute),
              child: const Icon(Icons.center_focus_strong_rounded),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildExternalMapCard(
    ActiveTrip trip,
    LocationPoint navTarget,
    DriverState state,
  ) {
    final origin = trip.driverLocation;
    final destination = navTarget.coordinate;
    return Container(
      width: double.infinity,
      constraints: const BoxConstraints(minHeight: 220),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.map_rounded, color: AppColors.green, size: 36),
          const SizedBox(height: 10),
          const Text(
            'Route map',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'From: ${origin == null ? 'Waiting for location fix' : '${origin.latitude.toStringAsFixed(5)}, ${origin.longitude.toStringAsFixed(5)}'}',
            style: const TextStyle(fontSize: 14, color: AppColors.textMuted),
          ),
          const SizedBox(height: 4),
          _gpsStatus(trip),
          const SizedBox(height: 4),
          Text(
            'To ${trip.navigationPhase == NavigationPhase.toPickup ? 'pickup' : 'facility'}: ${destination == null ? navTarget.name : '${destination.latitude.toStringAsFixed(5)}, ${destination.longitude.toStringAsFixed(5)}'}',
            style: const TextStyle(fontSize: 14, color: AppColors.textMuted),
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: trip.navigationPhase == NavigationPhase.completed
                  ? null
                  : () => _launchNavigation(context, state),
              icon: const Icon(Icons.open_in_new_rounded),
              label: const Text('Open navigation app'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _gpsStatus(ActiveTrip trip) {
    final observation = trip.driverGpsObservation;
    final freshness =
        observation?.freshnessLabelAt(DateTime.now().toUtc()) ?? 'Waiting';
    final detail = observation == null
        ? "Reading this phone's location"
        : '${observation.source.name} · '
              '${observation.coordinate.latitude.toStringAsFixed(5)}, '
              '${observation.coordinate.longitude.toStringAsFixed(5)} · '
              '${observation.observedAt.toIso8601String()}';
    final color = freshness == 'Fresh'
        ? AppColors.green
        : freshness == 'Stale'
        ? AppColors.warningAmber
        : AppColors.textMuted;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.96),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: color.withValues(alpha: 0.5)),
      ),
      child: Text(
        'GPS $freshness · $detail',
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }

  Widget _routeStatus(
    DriverState state,
    LocationPoint navTarget,
    DrivingRoute? route,
  ) {
    final phase = state.activeTrip?.navigationPhase;
    final message = phase == NavigationPhase.completed
        ? 'Trip navigation completed'
        : state.navigationError ??
              (route == null
                  ? 'Calculating route to ${navTarget.name}…'
                  : '${_formatDistance(route.distanceMeters)} · ${_formatDuration(route.durationSeconds)}');
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.96),
        borderRadius: BorderRadius.circular(12),
        boxShadow: [
          BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 6),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            state.navigationError == null
                ? Icons.directions_car_filled_rounded
                : Icons.warning_amber_rounded,
            color: state.navigationError == null
                ? const Color(0xFF2563EB)
                : AppColors.emergencyRed,
            size: 14,
          ),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              message,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold),
            ),
          ),
          if (state.navigationError != null &&
              phase != NavigationPhase.completed) ...[
            const SizedBox(width: 4),
            InkWell(
              onTap: state.isRouteLoading
                  ? null
                  : () => state.retryNavigation(),
              child: const Icon(Icons.refresh, size: 18, semanticLabel: 'Refresh route'),
            ),
          ],
        ],
      ),
    );
  }

  Widget _mapMessage(String message) => Container(
    height: 300,
    alignment: Alignment.center,
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: AppColors.cardBorder),
    ),
    child: Text(
      message,
      textAlign: TextAlign.center,
      style: const TextStyle(color: AppColors.emergencyRed),
    ),
  );

  String _formatDistance(int meters) =>
      meters >= 1000 ? '${(meters / 1000).toStringAsFixed(1)} km' : '$meters m';

  String _formatDuration(int seconds) {
    final minutes = (seconds / 60).ceil();
    if (minutes < 60) return '$minutes min';
    final hours = minutes ~/ 60;
    final remainingMinutes = minutes % 60;
    return remainingMinutes == 0
        ? '$hours hr'
        : '$hours hr $remainingMinutes min';
  }

  /// The current leg only, like a navigation app: the ambulance and where it is heading now
  /// (the pickup before the patient is loaded, the destination after), plus that leg's road route.
  List<Geographic> _mapPoints(ActiveTrip trip, DrivingRoute? route) {
    final target = trip.navigationDestination.coordinate;
    return <Geographic>[
      if (target != null) Geographic(lon: target.longitude, lat: target.latitude),
      if (trip.driverLocation case final location? when location.isValid)
        Geographic(lon: location.longitude, lat: location.latitude),
      if (route != null)
        ...route.points.map(
          (point) => Geographic(lon: point.longitude, lat: point.latitude),
        ),
    ];
  }

  CameraUpdate _initialCamera(ActiveTrip trip, DrivingRoute? route) {
    final points = _mapPoints(trip, route);
    final bounds = _mapBounds(points);
    if (bounds == null) {
      final pickup = trip.pickup.coordinate!;
      return CameraUpdate.position(
        center: Geographic(lon: pickup.longitude, lat: pickup.latitude),
        zoom: 16,
      );
    }
    return CameraUpdate.bounds(
      bounds,
      padding: const EdgeInsets.fromLTRB(48, 96, 48, 48),
      maxZoom: 17,
    );
  }

  GeoBox? _mapBounds(List<Geographic> points) {
    if (points.isEmpty) return null;
    final longitudes = points.map((point) => point.lon).toList();
    final latitudes = points.map((point) => point.lat).toList();
    var west = longitudes.reduce((a, b) => a < b ? a : b);
    var east = longitudes.reduce((a, b) => a > b ? a : b);
    var south = latitudes.reduce((a, b) => a < b ? a : b);
    var north = latitudes.reduce((a, b) => a > b ? a : b);

    // A minimum extent prevents a zero-area bounds request for nearby points.
    if ((east - west).abs() < 0.002) {
      west -= 0.001;
      east += 0.001;
    }
    if ((north - south).abs() < 0.002) {
      south -= 0.001;
      north += 0.001;
    }
    return GeoBox(west: west, south: south, east: east, north: north);
  }

  void _fitMapToRoute(ActiveTrip trip, DrivingRoute? route) {
    final controller = _mapController;
    final bounds = _mapBounds(_mapPoints(trip, route));
    if (controller == null || bounds == null) return;
    try {
      controller.animateCamera(
        CameraUpdate.bounds(
          bounds,
          padding: const EdgeInsets.fromLTRB(48, 96, 48, 48),
          maxZoom: 17,
        ),
      );
    } catch (error) {
      debugPrint('Unable to fit MapLibre camera: $error');
    }
  }

  Widget _buildClinicalBriefingCard(ActiveTrip trip) {
    final patient = trip.patient;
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
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'CLINICAL BRIEFING & ACUITY',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                  color: AppColors.textMuted,
                ),
              ),
              Text(
                trip.vehicleLevel,
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.bold,
                  color: AppColors.navy,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Patient',
                    style: TextStyle(fontSize: 10, color: AppColors.textMuted),
                  ),
                  Text(
                    patient == null
                        ? 'Details pending'
                        : [
                            patient.firstName,
                            if (patient.age > 0) '${patient.age} y',
                            if (patient.gender.isNotEmpty && patient.gender != 'Other') patient.gender,
                          ].join(' · '),
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              )),
              const SizedBox(width: 12),
              Expanded(child: Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  const Text(
                    'Allocated Vehicle',
                    style: TextStyle(fontSize: 10, color: AppColors.textMuted),
                  ),
                  Text(
                    trip.allocatedVehicleName ?? 'Not available',
                    textAlign: TextAlign.end,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              )),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            [
              if (patient != null && patient.mobilityNeeds.isNotEmpty) 'Mobility: ${patient.mobilityNeeds}',
              if (patient != null && patient.condition.isNotEmpty) 'Condition: ${patient.condition}',
              'Crew: ${[trip.allocatedCrewName, trip.medicalCrew].firstWhere((c) => c != null && c.trim().isNotEmpty, orElse: () => null) ?? 'Driver only (no crew named by Operations)'}',
              'Vehicle: ${trip.allocatedVehicleId ?? 'Not available'}',
            ].join('\n'),
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: AppColors.textMuted,
            ),
          ),
          if (patient != null) ...[
            const Divider(height: 18),
            Text(
              'Mobility: ${patient.mobilityNeeds}',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.textPrimary,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildRouteLegCard({
    required String title,
    required LocationPoint location,
    required bool isCurrent,
    required bool isCompleted,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: isCurrent ? AppColors.green : AppColors.cardBorder,
          width: isCurrent ? 1.5 : 1.0,
        ),
      ),
      child: Row(
        children: [
          Icon(
            Icons.location_on_rounded,
            color: isCurrent ? AppColors.green : AppColors.navy,
            size: 26,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 10,
                        color: AppColors.textMuted,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    if (isCompleted) ...[
                      const SizedBox(width: 6),
                      const Text(
                        '• Done',
                        style: TextStyle(
                          fontSize: 10,
                          color: AppColors.green,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ],
                ),
                Text(
                  location.name,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimary,
                  ),
                ),
                Text(
                  location.address,
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppColors.textMuted,
                  ),
                ),
                if (location.coordinate case final coordinate?)
                  Text(
                    '${coordinate.latitude}, ${coordinate.longitude}',
                    style: const TextStyle(
                      fontSize: 10,
                      color: AppColors.textMuted,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBottomActionBar(
    BuildContext context,
    DriverState state,
    ActiveTrip trip,
  ) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 10,
            offset: const Offset(0, -3),
          ),
        ],
      ),
      child: Row(
        children: [
          // Open external turn-by-turn navigation
          OutlinedButton(
            onPressed: trip.navigationPhase == NavigationPhase.completed
                ? null
                : () => _launchNavigation(context, state),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(56, 56),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
              side: const BorderSide(color: AppColors.navy, width: 2),
            ),
            child: const Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  Icons.navigation_rounded,
                  color: AppColors.green,
                  size: 20,
                ),
                Text(
                  'Navigate',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.bold,
                    color: AppColors.navy,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),

          // Big Next Stage Advance Button
          Expanded(
            child: SizedBox(
              height: 56,
              child: ElevatedButton(
                onPressed: () async {
                  if (trip.stage == TripStage.arrivedAtHospital) {
                    Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => const HandoverScreen()),
                    );
                  } else {
                    final messenger = ScaffoldMessenger.of(context);
                    try {
                      await state.advanceTrip();
                    } catch (error) {
                      messenger.showSnackBar(SnackBar(content: Text('Not saved: ${afReason(error)}')));
                    }
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.green,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        trip.nextActionLabel,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          height: 1.15,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    const Icon(
                      Icons.check_circle_outline_rounded,
                      color: Colors.white,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _launchNavigation(
    BuildContext context,
    DriverState state,
  ) async {
    try {
      final url = kIsWeb
          ? state.navigationUriFromLatestFix()
          : await state.prepareNavigation();
      final launchFuture = launchUrl(
        url,
        mode: LaunchMode.externalApplication,
        webOnlyWindowName: kIsWeb ? '_blank' : null,
      );
      final launched = await launchFuture;
      if (!launched && context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Unable to open the navigation app.')),
        );
      }
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Unable to open the navigation app: ${afReason(error)}')),
        );
      }
    }
  }
}
