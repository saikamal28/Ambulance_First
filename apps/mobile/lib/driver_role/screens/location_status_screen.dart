import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';

class LocationStatusScreen extends StatelessWidget {
  const LocationStatusScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<DriverState>();
    final coordinate = state.currentDriverLocation;
    final updatedAt = state.driverLocationUpdatedAt;
    final hasFix = coordinate?.isValid ?? false;
    final sharingMessage = state.activeTrip == null
        ? 'No active booking is available, so there is no pickup-to-facility map to show. When a real trip is active, Location Sharing opens its booking-specific map.'
        : 'Location is being used for booking ${state.activeTrip!.bookingRef}. The active trip map uses that booking\'s pickup and facility locations.';

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Location Sharing',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.cardBorder),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  hasFix
                      ? Icons.my_location_rounded
                      : Icons.location_searching_rounded,
                  size: 42,
                  color: hasFix ? AppColors.green : AppColors.warningAmber,
                ),
                const SizedBox(height: 12),
                Text(
                  hasFix
                      ? 'Device GPS is available'
                      : state.driverLocationError ??
                          'Waiting for a live device GPS fix.',
                  style: const TextStyle(
                    fontSize: 15,
                    height: 1.4,
                    color: AppColors.textPrimary,
                  ),
                ),
                if (coordinate != null && coordinate.isValid) ...[
                  const SizedBox(height: 14),
                  Text('Latitude: ${coordinate.latitude}'),
                  Text('Longitude: ${coordinate.longitude}'),
                  if (updatedAt != null)
                    Text('Last fix: ${updatedAt.toLocal()}'),
                ],
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: state.isGpsRefreshInProgress
                        ? null
                        : () => unawaited(state.refreshDriverLocation()),
                    icon: state.isGpsRefreshInProgress
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.refresh_rounded),
                    label: Text(state.isGpsRefreshInProgress
                        ? 'Refreshing…'
                        : 'Refresh location'),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFEAF2FA),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: const Color(0xFFCBDCEB)),
            ),
            child: Text(
              '$sharingMessage While you are on duty your position goes to Operations, and every few seconds to the patient during a trip. It keeps going when the phone is locked or another app is open: look for the "you are on duty" notification. It stops when you go off duty or close the app.',
              style: const TextStyle(
                color: AppColors.textPrimary,
                fontSize: 13,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
