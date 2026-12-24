import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../theme/app_theme.dart';

class LocationGateScreen extends StatefulWidget {
  final VoidCallback onContinue;

  /// Why the app is blocked (shown instead of the default text).
  final String? message;

  /// Called once location works again (duty GPS); the app unblocks itself.
  final Future<void> Function()? onRetry;
  const LocationGateScreen({super.key, required this.onContinue, this.message, this.onRetry});
  @override
  State<LocationGateScreen> createState() => _LocationGateScreenState();
}

class _LocationGateScreenState extends State<LocationGateScreen> {
  bool loading = false;
  late String message = widget.message ??
      'Location access is required for live dispatch pairing, GPS telemetry, and crew safety.';
  Future<void> enable() async {
    setState(() => loading = true);
    try {
      bool enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        setState(() => message =
            'Location services are turned off. Enable device Location Services, then retry.');
        return;
      }
      var p = await Geolocator.checkPermission();
      if (p == LocationPermission.denied) {
        p = await Geolocator.requestPermission();
      }
      if (p == LocationPermission.denied ||
          p == LocationPermission.deniedForever) {
        setState(() => message =
            'Location permission is blocked. Allow location access in your device settings.');
        return;
      }
      await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high,
          timeLimit: const Duration(seconds: 12));
      if (widget.onRetry != null) {
        await widget.onRetry!();
      } else {
        widget.onContinue();
      }
    } catch (e) {
      setState(() => message =
          'Could not obtain a GPS fix. Check location permission and services, then retry.');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
          body: SafeArea(
              child: ListView(padding: const EdgeInsets.all(24), children: [
        const SizedBox(height: 24),
        const Icon(Icons.my_location_rounded, size: 68, color: AppColors.green),
        const SizedBox(height: 20),
        const Text('Location Readiness',
            textAlign: TextAlign.center,
            style: TextStyle(
                fontSize: 25,
                fontWeight: FontWeight.w900,
                color: AppColors.navy)),
        const SizedBox(height: 8),
        Text(message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.textMuted, height: 1.5)),
        if (widget.onRetry != null) ...[
          const SizedBox(height: 12),
          const Text(
              'You are on duty, so location must stay on until your duty ends. Operations has been alerted.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.redAccent, fontWeight: FontWeight.w700, height: 1.4)),
        ],
        const SizedBox(height: 24),
        const _GateTile(
            icon: Icons.radar,
            title: 'Live Dispatch Pairing',
            detail:
                'Share current position so dispatch can coordinate response.'),
        const _GateTile(
            icon: Icons.shield_outlined,
            title: 'Crew Safety & SOS Gateway',
            detail:
                'Location context helps the operations team respond to safety alerts.'),
        const SizedBox(height: 18),
        Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
                color: AppColors.greenLight,
                borderRadius: BorderRadius.circular(16)),
            child: const Text(
                'Enable precise location and keep location services on while using the driver terminal.',
                style: TextStyle(color: AppColors.navy, height: 1.4))),
        const SizedBox(height: 18),
        SizedBox(
            height: 50,
            child: FilledButton.icon(
                onPressed: loading ? null : enable,
                icon: loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                            strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.location_searching),
                label: const Text('Enable Location & Proceed'))),
        const SizedBox(height: 10),
      ])));
}

class _GateTile extends StatelessWidget {
  final IconData icon;
  final String title, detail;
  const _GateTile(
      {required this.icon, required this.title, required this.detail});
  @override
  Widget build(BuildContext context) => Card(
      child: ListTile(
          leading: Icon(icon, color: AppColors.green, size: 28),
          title: Text(title,
              style: const TextStyle(
                  fontWeight: FontWeight.w800, color: AppColors.navy)),
          subtitle: Padding(
              padding: const EdgeInsets.only(top: 5),
              child: Text(detail,
                  style: const TextStyle(
                      height: 1.35, color: AppColors.textMuted)))));
}
