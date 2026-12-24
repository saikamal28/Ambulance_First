import 'package:flutter/material.dart';
import '../data/contacts_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';
import '../../shared/af_app_data.dart' show afDisplayTime;

class ProviderVisitScreen extends StatelessWidget {
  const ProviderVisitScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final b = state.booking;
    final visit = b.careVisit;

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Clinician Visit Details',
          subtitle: 'Ref ${b.reference}',
          onBack: state.goBack,
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                40 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.homeCareLightGreen,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.homeCareBorderGreen),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'SCHEDULED CARE VISIT',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryTeal,
                              ),
                            ),
                            StatusPill(
                              label: visit?.status.name.toUpperCase() ?? 'CONFIRMED',
                              variant: StatusPillVariant.success,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          visit?.providerName ??
                              b.provider?.name ??
                              b.rehabCenter?.name ??
                              'Verified Care Clinician',
                          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
                        ),
                        if (visit?.clinicianName != null)
                          Text(
                            'Assigned Clinician: ${visit!.clinicianName}',
                            style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryDark),
                          ),
                        const SizedBox(height: 6),
                        Text(
                          visit != null ? [visit.scheduledDate, visit.scheduledTimeWindow].where((x) => x.isNotEmpty).join(' • ') : (b.scheduledTime == null ? 'Time to be confirmed' : afDisplayTime(b.scheduledTime)),
                          style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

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
                          'VISIT ADDRESS & CLINICAL NOTES',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          visit?.serviceAddress ?? b.pickup.address,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                        ),
                        if (visit?.summaryNotes != null) ...[
                          const Divider(height: 18, color: AppColors.cardBorder),
                          Text(
                            visit!.summaryNotes!,
                            style: const TextStyle(
                                fontSize: 12.5, color: AppColors.secondaryText, height: 1.4),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  if (b.serviceType == ServiceId.rehab)
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppColors.rehabLightYellow,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.rehabBorderYellow),
                      ),
                      child: const Text(
                        'Session charges and follow-up timing are settled directly with your rehabilitation centre.',
                        style: TextStyle(fontSize: 12, color: AppColors.rehabAmber),
                      ),
                    ),
                  const SizedBox(height: 18),

                  PrimaryButton(
                    label: kOperationsContact.phone.isEmpty ? 'Call Care Coordinator' : 'Call Care Coordinator (${kOperationsContact.phone})',
                    onPressed: () => dialNumber(kOperationsContact.phone).then((m) { if (m != null) state.showToast(m); }),
                  ),
                  const SizedBox(height: 10),
                  SecondaryButton(
                    label: 'Report a Visit Issue',
                    onPressed: () async {
                      final number = await state.createSupportCase(
                        category: 'Home Care Visit',
                        subject: 'Visit enquiry for ${b.reference}',
                        message: 'Requesting update on clinician visit schedule.',
                        linkedBookingRef: b.reference,
                      );
                      if (number != null) state.navigateTo(AppScreen.supportCaseDetail);
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}
