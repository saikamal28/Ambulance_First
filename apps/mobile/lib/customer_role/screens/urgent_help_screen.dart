import 'package:flutter/material.dart';
import '../data/contacts_data.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class UrgentHelpScreen extends StatelessWidget {
  const UrgentHelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Urgent Emergency Help',
          subtitle: 'Immediate Response Guidance',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // National Emergency 112 Card (kept strictly separate from Operations)
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: AppColors.ambulanceCrimson,
                    borderRadius: BorderRadius.circular(22),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.emergency_outlined,
                              color: Colors.white, size: 26),
                          SizedBox(width: 10),
                          Text(
                            'National Emergency Dispatch',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Call 112 Immediately',
                        style: TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        kEmergencyContact.description,
                        style: TextStyle(
                          fontSize: 13,
                          color: Colors.white.withAlpha(235),
                          height: 1.4,
                        ),
                      ),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        height: 46,
                        child: ElevatedButton.icon(
                          onPressed: () => state.showToast(
                              'Dialling 112 National Emergency Services...'),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.white,
                            foregroundColor: AppColors.ambulanceCrimson,
                            shape: const StadiumBorder(),
                          ),
                          icon: const Icon(Icons.call, size: 18),
                          label: const Text(
                            'Dial 112 Now',
                            style: TextStyle(
                                fontSize: 15, fontWeight: FontWeight.w800),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 18),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'When to request a Road Ambulance instead',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        '• Inter-hospital ICU or ALS patient transfers\n'
                        '• Assisted hospital discharge or planned stretcher move\n'
                        '• Oxygen-supported transport with clinical paramedic crew',
                        style: TextStyle(
                          fontSize: 13,
                          color: AppColors.secondaryText,
                          height: 1.55,
                        ),
                      ),
                      const SizedBox(height: 14),
                      PrimaryButton(
                        label: 'Request Road Ambulance',
                        trailingIcon: Icons.arrow_forward,
                        onPressed: () =>
                            state.startBookingForService(ServiceId.road),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceSlate,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        kOperationsContact.label,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${kOperationsContact.verificationNotice} • $operationsPhoneText',
                        style: const TextStyle(
                            fontSize: 12.5, color: AppColors.secondaryText),
                      ),
                      const SizedBox(height: 12),
                      SecondaryButton(
                        label:
                            'Call Operations Desk ($operationsPhoneText)',
                        leadingIcon: Icons.headset_mic_outlined,
                        onPressed: () => dialNumber(kOperationsContact.phone).then((m) { if (m != null) state.showToast(m); }),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
