import '../../auth/af_session.dart';
import 'package:flutter/material.dart';
import '../../shared/account_privacy.dart';
import '../../shared/af_legal_links.dart';
import '../../shared/af_display.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import 'ratings_screen.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final driverState = context.watch<DriverState>();
    final profile = driverState.profile;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Driver Profile',
            style: TextStyle(fontWeight: FontWeight.bold)),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Column(
            children: [
              // 1. DRIVER IDENTITY CARD
              _buildDriverIdCard(profile, driverState.isOnDuty),
              const SizedBox(height: 14),

              if (driverState.ratings != null)
                ListenableBuilder(
                  listenable: driverState.ratings!,
                  builder: (context, _) {
                    final s = driverState.ratings!.summary;
                    return Card(
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(18),
                        side: const BorderSide(color: AppColors.cardBorder),
                      ),
                      child: ListTile(
                        key: const Key('open-my-ratings'),
                        leading: const Icon(Icons.star_rounded, color: AppColors.warningAmber, size: 30),
                        title: Text(
                          s.average == null ? 'No ratings yet' : '${s.average!.toStringAsFixed(1)} out of 5',
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                        subtitle: Text('${s.count} customer review${s.count == 1 ? '' : 's'}'),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                          builder: (_) => RatingsScreen(ratings: driverState.ratings!),
                        )),
                      ),
                    );
                  },
                )
              else
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.amberLight,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.warningAmber),
                  ),
                  child: const Text(
                    'Customer ratings appear here once you sign in with your driver account.',
                    style: TextStyle(fontSize: 12, height: 1.45, color: AppColors.textPrimary),
                  ),
                ),
              const SizedBox(height: 14),

              _buildPersonalCard(profile),
              const SizedBox(height: 14),

              // 4. FLEET UNIT & VEHICLE CARD
              _buildFleetUnitCard(profile),
              const SizedBox(height: 18),

              // 5. SESSION ACTIONS & ACCOUNT DELETION
              _buildActionButtons(context, driverState),
              const SizedBox(height: 24),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildDriverIdCard(dynamic profile, bool isOnDuty) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        children: [
          Stack(
            children: [
              CircleAvatar(
                radius: 42,
                backgroundColor: AppColors.navy,
                child: Text(_initials(profile.name),
                    style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w800)),
              ),
              Positioned(
                bottom: 2,
                right: 2,
                child: Container(
                  width: 16,
                  height: 16,
                  decoration: BoxDecoration(
                    color: isOnDuty ? AppColors.green : AppColors.textSubtle,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 2),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            profile.name,
            style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w900,
                color: AppColors.textPrimary),
          ),
          Text(
            profile.title,
            style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.textMuted),
          ),
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (afDisplayId(profile.driverId).isNotEmpty)
                _buildChip(Icons.badge_rounded, afDisplayId(profile.driverId)),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildChip(IconData icon, String label) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.greenLight,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: AppColors.green),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: AppColors.green),
          ),
        ],
      ),
    );
  }

  Widget _buildPersonalCard(DriverProfile profile) {
    String or(String v) => v.trim().isEmpty ? 'Not on record' : v;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'MY DETAILS',
            style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppColors.textMuted),
          ),
          const SizedBox(height: 12),
          _buildInfoRow('Mobile', or(profile.phone)),
          const SizedBox(height: 6),
          _buildInfoRow('Email', or(profile.email)),
          const SizedBox(height: 6),
          _buildInfoRow('Licence number', or(profile.licenceNumber)),
          const SizedBox(height: 6),
          _buildInfoRow('Licence valid until', or(profile.licenceExpiry)),
          const SizedBox(height: 6),
          _buildInfoRow('Works for', or(profile.providerName)),
          const SizedBox(height: 6),
          _buildInfoRow('Verification', or(profile.verification.isEmpty
              ? ''
              : profile.verification[0].toUpperCase() + profile.verification.substring(1))),
          const SizedBox(height: 6),
          _buildInfoRow('Joined', or(profile.joinedOn)),
          const SizedBox(height: 6),
          _buildInfoRow('Completed trips', '${profile.completedTripsCount}'),
        ],
      ),
    );
  }

  Widget _buildFleetUnitCard(dynamic profile) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'FLEET UNIT & ASSIGNED CREW',
            style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.bold,
                color: AppColors.textMuted),
          ),
          const SizedBox(height: 12),
          _buildInfoRow('Assigned Ambulance', profile.assignedAmbulance),
          const SizedBox(height: 6),
          _buildInfoRow('Registration Plate', profile.ambulancePlate.isEmpty ? 'Not assigned' : profile.ambulancePlate),
          if ((profile as DriverProfile).vehicleBase.isNotEmpty) ...[
            const SizedBox(height: 6),
            _buildInfoRow('Base station', profile.vehicleBase),
          ],
          const SizedBox(height: 6),
          _buildInfoRow('Primary Partner', profile.primaryCrewPartner),
        ],
      ),
    );
  }

  Widget _buildInfoRow(String label, String value, {bool isAlert = false}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label,
            style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              color: isAlert ? AppColors.emergencyRed : AppColors.textPrimary,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildActionButtons(BuildContext context, DriverState state) {
    return Column(
      children: [
        SizedBox(
          width: double.infinity,
          height: 48,
          child: OutlinedButton.icon(
            onPressed: () async {
              try {
                await state.endSession();
                AfSession.signOut();
              } catch (error) {
                if (!context.mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('Unable to sign out: $error')),
                );
              }
            },
            icon: const Icon(Icons.switch_account_rounded,
                color: AppColors.navy, size: 18),
            label: Text('Sign Out',
                style: TextStyle(
                    color: AppColors.navy, fontWeight: FontWeight.bold)),
            style: OutlinedButton.styleFrom(
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16)),
              side: const BorderSide(color: Color(0xFFCBD5E1)),
            ),
          ),
        ),
        const SizedBox(height: 10),
        const Center(child: AfLegalLinks()),
        SizedBox(
          width: double.infinity,
          height: 48,
          child: TextButton.icon(
            onPressed: () => _showDeleteConfirmation(context, state),
            icon: const Icon(Icons.delete_forever_rounded,
                color: AppColors.emergencyRed, size: 18),
            label: const Text(
              'Delete Account',
              style: TextStyle(
                  color: AppColors.emergencyRed, fontWeight: FontWeight.bold),
            ),
          ),
        ),
      ],
    );
  }

  void _showDeleteConfirmation(BuildContext context, DriverState state) {
    showDeleteAccountDialog(context, beforeSignOut: () async => state.deleteAccount());
  }

}


/// The driver's initials (no stock photo stands in for a real person).
String _initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  return (parts.first[0] + (parts.length > 1 ? parts.last[0] : '')).toUpperCase();
}
