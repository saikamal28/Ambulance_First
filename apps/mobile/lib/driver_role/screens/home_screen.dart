import 'dart:async';

import 'package:flutter/material.dart';
import '../../shared/af_display.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import '../widgets/sos_dialog.dart';
import 'ratings_screen.dart';
import 'active_trip_screen.dart';
import 'handover_screen.dart';
import 'inventory_screen.dart';
import 'location_status_screen.dart';
import 'help_screen.dart';
import 'trip_history_screen.dart';
import 'gps_freshness_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Timer? _gpsRefreshTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(context.read<DriverState>().refreshDriverLocation());
      _gpsRefreshTimer = Timer.periodic(
        const Duration(seconds: 9),
        (_) => unawaited(
          context.read<DriverState>().refreshDriverLocation(
            requestPermission: false,
          ),
        ),
      );
    });
  }

  @override
  void dispose() {
    _gpsRefreshTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<DriverState>();
    final trip = state.activeTrip;
    return Scaffold(
      backgroundColor: const Color(0xFFF5F7F6),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => state.refreshDriverLocation(),
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _buildHeader(context, state),
                const SizedBox(height: 16),
                _buildDriverHero(context, state),
                const SizedBox(height: 14),
                _buildDutyCard(context, state, state.isOnDuty),
                const SizedBox(height: 16),
                _buildPerformanceCard(context, state),
                const SizedBox(height: 14),
                _buildVehicleCard(context, state),
                const SizedBox(height: 18),
                const Text(
                  "Today's assignment",
                  style: TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.w900,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 10),
                if (trip == null)
                  _buildNoActiveTripCard(context, state)
                else
                  _buildCurrentAssignmentCard(context, trip),
                const SizedBox(height: 18),
                _buildQuickActions(context),
                const SizedBox(height: 14),
                _buildStatusTelemetryGrid(context),
                const SizedBox(height: 14),
                _buildLocationReadout(context),
                const SizedBox(height: 12),
                _buildCommitmentBanner(context),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildDriverHero(BuildContext context, DriverState state) {
    final profile = state.profile;
    return Container(
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: .035),
            blurRadius: 14,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Row(
        children: [
          CircleAvatar(
            radius: 29,
            backgroundColor: AppColors.greenLight,
            backgroundImage: profile.avatarUrl.isEmpty
                ? null
                : profile.avatarUrl.startsWith('http')
                ? NetworkImage(profile.avatarUrl)
                : AssetImage(profile.avatarUrl),
            child: profile.avatarUrl.isEmpty
                ? const Icon(Icons.person, color: AppColors.green, size: 30)
                : null,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  profile.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  [
                    'Driver',
                    if (afDisplayId(profile.driverId).isNotEmpty) afDisplayId(profile.driverId),
                    if (profile.ambulancePlate.isNotEmpty) profile.ambulancePlate,
                  ].join(' • '),
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textMuted,
                  ),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: state.isOnDuty
                  ? const Color(0xFFE4F7E8)
                  : const Color(0xFFF1F3F4),
              borderRadius: BorderRadius.circular(18),
            ),
            child: Text(
              state.isOnDuty ? 'ON DUTY' : 'OFF DUTY',
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w900,
                color: state.isOnDuty
                    ? const Color(0xFF16803C)
                    : AppColors.textMuted,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPerformanceCard(BuildContext context, DriverState state) {
    final profile = state.profile;
    // Customer ratings from the server.
    final rating = state.ratings != null
        ? (state.ratings!.summary.average ?? 0)
        : profile.ratingSummary.averageRating;
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF123D32), Color(0xFF0B2925)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(23),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0B2925).withValues(alpha: .16),
            blurRadius: 18,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Driver performance',
            style: TextStyle(
              color: Colors.white,
              fontSize: 17,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${profile.completedTripsCount}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 38,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const Text(
                      'Completed trips',
                      style: TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                  ],
                ),
              ),
              InkWell(
                key: const Key('home-rating'),
                customBorder: const CircleBorder(),
                onTap: state.ratings == null
                    ? null
                    : () => Navigator.of(context).push(MaterialPageRoute<void>(
                          builder: (_) => RatingsScreen(ratings: state.ratings!),
                        )),
                child: Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: const Color(0xFF8FEA7C), width: 5),
                ),
                child: Column(
                  children: [
                    Text(
                      rating > 0 ? rating.toStringAsFixed(1) : '—',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 21,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const Text(
                      'Rating',
                      style: TextStyle(color: Colors.white70, fontSize: 10),
                    ),
                  ],
                ),
              ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Container(height: 1, color: Colors.white24),
          const SizedBox(height: 13),
          Row(
            children: [
              _performanceMetric(
                Icons.verified_rounded,
                profile.ratingSummary.acceptanceRate > 0
                    ? '${profile.ratingSummary.acceptanceRate.toStringAsFixed(0)}%'
                    : '—',
                'Acceptance',
              ),
              _performanceMetric(
                Icons.local_hospital_rounded,
                '${profile.ratingSummary.totalAssignments}',
                'Assignments',
              ),
              _performanceMetric(
                Icons.directions_car_rounded,
                profile.yearsExperience > 0
                    ? '${profile.yearsExperience} yrs'
                    : '—',
                'Experience',
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _performanceMetric(IconData icon, String value, String label) {
    return Expanded(
      child: Row(
        children: [
          Icon(icon, color: const Color(0xFF9BEA88), size: 19),
          const SizedBox(width: 7),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  value,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 15,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: Colors.white70, fontSize: 9),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildVehicleCard(BuildContext context, DriverState state) {
    final profile = state.profile;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          Container(
            height: 48,
            width: 48,
            decoration: BoxDecoration(
              color: AppColors.greenLight,
              borderRadius: BorderRadius.circular(15),
            ),
            child: const Icon(
              Icons.airport_shuttle_rounded,
              color: AppColors.green,
              size: 27,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Assigned vehicle',
                  style: TextStyle(color: AppColors.textMuted, fontSize: 11),
                ),
                const SizedBox(height: 3),
                Text(
                  profile.assignedAmbulance,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    color: AppColors.navy,
                    fontSize: 14,
                  ),
                ),
                Text(
                  profile.ambulancePlate,
                  style: const TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: AppColors.greenLight,
              borderRadius: BorderRadius.circular(20),
            ),
            child: const Row(
              children: [
                Icon(Icons.check_circle, size: 14, color: AppColors.green),
                SizedBox(width: 4),
                Text(
                  'Ready',
                  style: TextStyle(
                    color: AppColors.green,
                    fontWeight: FontWeight.w800,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildHeader(BuildContext context, DriverState state) {
    final showDriverName = MediaQuery.sizeOf(context).width >= 380;
    return Row(
      children: [
        Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            color: AppColors.greenLight,
            borderRadius: BorderRadius.circular(9),
          ),
          child: const Icon(
            Icons.medical_services_rounded,
            color: AppColors.green,
            size: 26,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text.rich(
                TextSpan(
                  children: [
                    TextSpan(
                      text: 'Ambulance',
                      style: TextStyle(
                        fontSize: _responsiveFontSize(context, 20),
                        fontWeight: FontWeight.w900,
                        color: AppColors.textPrimary,
                        letterSpacing: -0.5,
                      ),
                    ),
                    TextSpan(
                      text: ' First',
                      style: TextStyle(
                        fontSize: _responsiveFontSize(context, 20),
                        fontWeight: FontWeight.w900,
                        color: AppColors.green,
                        letterSpacing: -0.5,
                      ),
                    ),
                  ],
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              Text(
                'PEOPLE FIRST. ALWAYS.',
                style: TextStyle(
                  fontSize: _responsiveFontSize(context, 10),
                  fontWeight: FontWeight.w800,
                  letterSpacing: .5,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Stack(
          children: [
            Container(
              padding: const EdgeInsets.all(2),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: AppColors.green.withValues(alpha: 0.4),
                  width: 1.5,
                ),
              ),
              child: CircleAvatar(
                radius: 18,
                backgroundColor: AppColors.navy,
                child: Text(_initials(state.profile.name),
                    style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w800)),
              ),
            ),
            Positioned(
              bottom: 1,
              right: 1,
              child: Container(
                width: 9,
                height: 9,
                decoration: BoxDecoration(
                  color: state.isOnDuty
                      ? AppColors.green
                      : AppColors.textSubtle,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 1.5),
                ),
              ),
            ),
          ],
        ),
        if (showDriverName) ...[
          const SizedBox(width: 6),
          Text(
            state.profile.name.split(' ').first,
            style: TextStyle(
              fontSize: _responsiveFontSize(context, 14),
              fontWeight: FontWeight.w700,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildDutyCard(
    BuildContext context,
    DriverState state,
    bool isOnDuty,
  ) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: isOnDuty ? const Color(0xFFEAF5E3) : const Color(0xFFF1F5F9),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isOnDuty ? AppColors.greenBorder : const Color(0xFFCBD5E1),
        ),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Row(
              children: [
                Container(
                  width: 12,
                  height: 12,
                  decoration: BoxDecoration(
                    color: isOnDuty ? AppColors.green : AppColors.textSubtle,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 7),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isOnDuty ? 'ON DUTY' : 'OFF DUTY',
                        style: TextStyle(
                          fontSize: _responsiveFontSize(context, 14),
                          fontWeight: FontWeight.w900,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      Text(
                        isOnDuty
                            ? 'Ready to respond'
                            : 'Not accepting dispatches',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: _responsiveFontSize(context, 12),
                          fontWeight: FontWeight.w500,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Transform.scale(
            scale: .9,
            child: Switch(
              value: isOnDuty,
              onChanged: (_) async {
                final messenger = ScaffoldMessenger.of(context);
                await state.toggleDuty();
                final err = state.dutyError;
                if (err != null) messenger.showSnackBar(SnackBar(content: Text(err)));
              },
              activeThumbColor: Colors.white,
              activeTrackColor: AppColors.green,
              inactiveThumbColor: Colors.white,
              inactiveTrackColor: const Color(0xFFCBD5E1),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildNoActiveTripCard(BuildContext context, DriverState state) {
    final restoring = state.isRestoringTrip;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(13),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        children: [
          const Icon(
            Icons.medical_services_rounded,
            color: AppColors.green,
            size: 30,
          ),
          const SizedBox(height: 8),
          Text(
            restoring ? 'Restoring Trip' : 'No Active Trip',
            style: TextStyle(
              fontSize: _responsiveFontSize(context, 20),
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            restoring ? 'Checking for your saved assignment.' : 'You are ready to respond. New dispatch assignments will appear here.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: _responsiveFontSize(context, 14),
              height: 1.4,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCurrentAssignmentCard(BuildContext context, ActiveTrip trip) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: AppColors.navy.withValues(alpha: 0.06),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                'CURRENT ASSIGNMENT',
                style: TextStyle(
                  fontSize: _responsiveFontSize(context, 14),
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.2,
                  color: AppColors.textMuted,
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 3,
                ),
                decoration: BoxDecoration(
                  color: AppColors.greenLight,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  'IN PROGRESS',
                  style: TextStyle(
                    fontSize: _responsiveFontSize(context, 12),
                    fontWeight: FontWeight.bold,
                    color: AppColors.green,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            trip.bookingRef,
            style: const TextStyle(
              fontSize: 34,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
              letterSpacing: -0.5,
            ),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Container(
                width: 22,
                height: 22,
                decoration: const BoxDecoration(
                  color: AppColors.green,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.check, color: Colors.white, size: 14),
              ),
              const SizedBox(width: 8),
              Text(
                trip.stage == TripStage.patientLoaded ||
                        trip.stage.index > TripStage.patientLoaded.index
                    ? 'Patient picked up'
                    : trip.stageLabel,
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: AppColors.green,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          // Origin to Destination Row
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      trip.pickup.name,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      trip.stage == TripStage.patientLoaded ||
                              trip.stage.index > TripStage.patientLoaded.index
                          ? 'PICKED UP'
                          : trip.stage == TripStage.arrivedAtPickup
                          ? 'AT PICKUP'
                          : 'PICKUP',
                      style: TextStyle(
                        fontSize: _responsiveFontSize(context, 12),
                        fontWeight: FontWeight.bold,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 8),
                child: Icon(
                  Icons.arrow_forward_rounded,
                  color: AppColors.navy,
                  size: 24,
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      trip.destination.name,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      trip.navigationPhase == NavigationPhase.toFacility
                          ? 'NEXT STOP'
                          : 'FACILITY',
                      style: TextStyle(
                        fontSize: _responsiveFontSize(context, 12),
                        fontWeight: FontWeight.bold,
                        color: AppColors.green,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),

          // Continue Trip Button
          SizedBox(
            width: double.infinity,
            height: 60,
            child: ElevatedButton(
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const ActiveTripScreen()),
                );
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.green,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 16),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.emergency_rounded,
                        size: 28,
                        color: Colors.white,
                      ),
                      const SizedBox(width: 12),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Text(
                            'Continue trip',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: Colors.white,
                            ),
                          ),
                          Text(
                            trip.navigationPhase == NavigationPhase.toPickup
                                ? 'Navigate to ${trip.pickup.name}'
                                : trip.navigationPhase ==
                                      NavigationPhase.toFacility
                                ? 'Navigate to ${trip.destination.name}'
                                : trip.stageLabel,
                            style: TextStyle(
                              fontSize: _responsiveFontSize(context, 14),
                              color: Colors.white70,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: Colors.white,
                    size: 26,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatusTelemetryGrid(BuildContext context) {
    final state = context.watch<DriverState>();
    final hasGpsFix = state.currentDriverLocation?.isValid ?? false;
    final locationAge = state.driverLocationUpdatedAt;
    final gpsStatus = !hasGpsFix
        ? 'No fix'
        : locationAge == null
        ? 'Fix available'
        : _locationAge(locationAge) == 'just now'
        ? 'Just now'
        : '${_locationAge(locationAge)} ago';
    return Row(
      children: [
        Expanded(
          child: _buildTelemetryTile(
            icon: Icons.location_on_rounded,
            context: context,
            title: 'Location sharing',
            status: hasGpsFix ? 'On' : 'Unavailable',
            statusColor: hasGpsFix ? AppColors.green : AppColors.textMuted,
            onTap: () {
              final hasActiveTrip =
                  context.read<DriverState>().activeTrip != null;
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => hasActiveTrip
                      ? const ActiveTripScreen()
                      : const LocationStatusScreen(),
                ),
              );
            },
          ),
        ),
        const SizedBox(width: 5),
        Expanded(
          child: _buildTelemetryTile(
            icon: Icons.satellite_alt_rounded,
            context: context,
            title: 'GPS freshness',
            status: gpsStatus,
            statusColor: hasGpsFix ? AppColors.green : AppColors.textMuted,
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const GpsFreshnessScreen()),
            ),
          ),
        ),
        const SizedBox(width: 5),
        Expanded(
          child: _buildTelemetryTile(
            icon: Icons.medical_services_rounded,
            context: context,
            title: 'Vehicle readiness',
            status: 'Open',
            statusColor: AppColors.textMuted,
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const InventoryScreen()),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildLocationReadout(BuildContext context) {
    final state = context.watch<DriverState>();
    final coordinate = state.currentDriverLocation;
    final updatedAt = coordinate == null ? null : state.driverLocationUpdatedAt;
    final freshness = updatedAt == null
        ? state.driverLocationError ?? 'Waiting for a live GPS fix'
        : 'Updated ${_locationAge(updatedAt)}';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: const BoxDecoration(
              color: AppColors.greenLight,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.my_location_rounded,
              color: AppColors.green,
              size: 20,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Driver location',
                  style: TextStyle(
                    fontSize: _responsiveFontSize(context, 14),
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  coordinate == null
                      ? 'No current GPS fix'
                      : '${coordinate.latitude.toStringAsFixed(5)}, ${coordinate.longitude.toStringAsFixed(5)}',
                  style: TextStyle(
                    fontSize: _responsiveFontSize(context, 13),
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  freshness,
                  style: TextStyle(
                    fontSize: _responsiveFontSize(context, 11),
                    color: AppColors.textMuted,
                  ),
                ),
              ],
            ),
          ),
          Icon(
            coordinate == null
                ? Icons.location_disabled_rounded
                : Icons.gps_fixed_rounded,
            color: coordinate == null ? AppColors.textMuted : AppColors.green,
            size: 20,
          ),
        ],
      ),
    );
  }

  String _locationAge(DateTime updatedAt) {
    final age = DateTime.now().difference(updatedAt);
    if (age.isNegative || age.inSeconds < 1) return 'just now';
    if (age.inMinutes < 1) return '${age.inSeconds} sec';
    if (age.inHours < 1) return '${age.inMinutes} min';
    return '${age.inHours} hr';
  }

  Widget _buildTelemetryTile({
    required BuildContext context,
    required IconData icon,
    required String title,
    required String status,
    required Color statusColor,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(11),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
        height: 82 + (MediaQuery.textScalerOf(context).scale(40) - 40).clamp(0, 60),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(11),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              children: [
                Container(
                  width: 24,
                  height: 24,
                  decoration: const BoxDecoration(
                    color: AppColors.greenLight,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, color: AppColors.navy, size: 16),
                ),
                const SizedBox(width: 5),
                Expanded(
                  child: Text(
                    title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: _responsiveFontSize(context, 12),
                      height: 1.15,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
              ],
            ),
            Text(
              status,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: _responsiveFontSize(context, 12),
                fontWeight: FontWeight.w900,
                color: statusColor,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildQuickActions(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              'Quick actions',
              style: TextStyle(
                fontSize: _responsiveFontSize(context, 18),
                fontWeight: FontWeight.w900,
                color: AppColors.textPrimary,
              ),
            ),
            InkWell(
              onTap: () => _showMoreTools(context),
              child: Text(
                'More tools',
                style: TextStyle(
                  fontSize: _responsiveFontSize(context, 13),
                  color: AppColors.textMuted,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Column(
          children: [
            Row(
              children: [
                Expanded(
                  child: _buildCompactActionTile(
                    context: context,
                    icon: Icons.emergency_rounded,
                    title: 'Active trip',
                    subtitle: 'View trip details',
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const ActiveTripScreen(),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _buildCompactActionTile(
                    context: context,
                    icon: Icons.assignment_turned_in_rounded,
                    title: 'Handover',
                    subtitle: 'Complete handover',
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => const HandoverScreen()),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: _buildCompactActionTile(
                    context: context,
                    icon: Icons.history_rounded,
                    title: 'Trip history',
                    subtitle: 'View past trips',
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const TripHistoryScreen(),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _buildCompactActionTile(
                    context: context,
                    icon: Icons.warning_rounded,
                    title: 'SOS',
                    subtitle: 'Get help now',
                    isEmergency: true,
                    onTap: () => _showEmergencyDialog(context),
                  ),
                ),
              ],
            ),
          ],
        ),
      ],
    );
  }

  void _showMoreTools(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.medical_services_rounded),
              title: const Text('Vehicle readiness'),
              onTap: () {
                Navigator.pop(sheetContext);
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const InventoryScreen()),
                );
              },
            ),
            ListTile(
              leading: const Icon(Icons.location_searching_rounded),
              title: const Text('GPS status'),
              onTap: () {
                Navigator.pop(sheetContext);
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => const LocationStatusScreen(),
                  ),
                );
              },
            ),
            ListTile(
              leading: const Icon(Icons.support_agent_rounded),
              title: const Text('Help & support'),
              onTap: () {
                Navigator.pop(sheetContext);
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const HelpScreen()),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  void _showEmergencyDialog(BuildContext context) => showSosDialog(context);

  Widget _buildCompactActionTile({
    required BuildContext context,
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
    bool isEmergency = false,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        // Room for two lines under the title, also when the phone is set to larger text.
        height: 94 + (MediaQuery.textScalerOf(context).scale(40) - 40).clamp(0, 60),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: isEmergency ? AppColors.redLight : Colors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: isEmergency
                ? AppColors.emergencyRed.withValues(alpha: 0.3)
                : AppColors.cardBorder,
          ),
        ),
        child: Row(
          children: [
            Icon(
              icon,
              color: isEmergency ? AppColors.emergencyRed : AppColors.navy,
              size: 25,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: _responsiveFontSize(context, 15),
                      fontWeight: FontWeight.bold,
                      color: isEmergency
                          ? AppColors.emergencyRed
                          : AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    subtitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: _responsiveFontSize(context, 12),
                      color: isEmergency
                          ? AppColors.emergencyRed.withValues(alpha: 0.8)
                          : AppColors.textMuted,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCommitmentBanner(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFFEAF2FA), Color(0xFFDCE9F5)],
        ),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFCBDCEB)),
      ),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: AppColors.navy,
              borderRadius: BorderRadius.circular(10),
            ),
            child: const Icon(
              Icons.shield_rounded,
              color: Colors.white,
              size: 24,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Safe people. Stronger communities.',
                  style: TextStyle(
                    fontSize: _responsiveFontSize(context, 14),
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Professional. Compassionate. Always here.',
                  style: TextStyle(
                    fontSize: _responsiveFontSize(context, 12),
                    fontWeight: FontWeight.w500,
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

  double _responsiveFontSize(BuildContext context, double baseSize) {
    final width = MediaQuery.sizeOf(context).width;
    return baseSize * (width / 390).clamp(0.95, 1.15);
  }
}


/// The driver's initials (no stock photo stands in for a real person).
String _initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  return (parts.first[0] + (parts.length > 1 ? parts.last[0] : '')).toUpperCase();
}
