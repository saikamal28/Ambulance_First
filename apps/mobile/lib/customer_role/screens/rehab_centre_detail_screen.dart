import 'package:flutter/material.dart';
import '../data/contacts_data.dart';
import '../data/rehab_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class RehabCentreDetailScreen extends StatelessWidget {
  const RehabCentreDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final RehabCenter? found =
        kRehabCenters.where((c) => c.id == state.selectedRehabCenterId && c.verified).firstOrNull;
    if (found == null) {
      return Column(
        children: [
          SimpleScreenHeader(title: 'Rehabilitation centre', onBack: state.goBack),
          const Padding(
            padding: EdgeInsets.all(16),
            child: EmptyStateCard(
              title: 'Centre not found',
              description: 'This centre is no longer listed. Go back to see the verified centres.',
              icon: Icons.search_off_outlined,
            ),
          ),
        ],
      );
    }
    final RehabCenter centre = found;

    void requestAssessment() {
      state.attachRehabCenter(centre.id);
      state.setSelectedServiceForDetail(ServiceId.rehab);
      state.setActiveServiceKind('care');
      state.navigateTo(AppScreen.careWizardStep1);
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: centre.name,
          subtitle: '${centre.area}, ${centre.city}',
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
                104 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.rehabLightYellow,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.rehabBorderYellow),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 48,
                              height: 48,
                              decoration: BoxDecoration(
                                color: AppColors.rehabPillYellow,
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: const Icon(Icons.apartment_outlined,
                                  color: AppColors.rehabAmber, size: 26),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    centre.name,
                                    style: const TextStyle(
                                        fontSize: 17, fontWeight: FontWeight.w800),
                                  ),
                                  Text(
                                    centre.rating == null ? 'Verified Partner' : 'Verified Partner • ${centre.rating} ★',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.primaryTeal,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          centre.about,
                          style: const TextStyle(
                              fontSize: 13, color: AppColors.primaryDark, height: 1.4),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          'Address: ${centre.address} (${centre.pincode})',
                          style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                        Text(
                          'Phone: ${centre.phone}',
                          style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Action Row
                  Row(
                    children: [
                      Expanded(
                        child: SecondaryButton(
                          label: 'Call Centre',
                          leadingIcon: Icons.call_outlined,
                          onPressed: () => dialNumber(centre.phone.trim().isEmpty ? kOperationsContact.phone : centre.phone)
                              .then((m) {
                            if (m != null) state.showToast(m);
                          }),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: SecondaryButton(
                          label: 'Send Enquiry',
                          leadingIcon: Icons.chat_bubble_outline,
                          onPressed: () => state.navigateTo(AppScreen.inquiryModal),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  // Programmes
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'CLINICAL PROGRAMMES',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 10),
                        for (final prog in centre.programmes)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  prog['name'] ?? '',
                                  style: const TextStyle(
                                      fontSize: 13.5, fontWeight: FontWeight.w700),
                                ),
                                Text(
                                  prog['summary'] ?? '',
                                  style: const TextStyle(
                                      fontSize: 12, color: AppColors.secondaryText),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Facilities & Hours
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'FACILITIES & HOURS',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            for (final f in centre.facilities)
                              Container(
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppColors.backgroundLight,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(color: AppColors.cardBorder),
                                ),
                                child: Text(f, style: const TextStyle(fontSize: 11.5)),
                              ),
                          ],
                        ),
                        const Divider(height: 20, color: AppColors.cardBorder),
                        for (final hr in centre.hours)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 4),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(hr['days'] ?? '',
                                    style: const TextStyle(
                                        fontSize: 12, color: AppColors.secondaryText)),
                                Text(hr['time'] ?? '',
                                    style: const TextStyle(
                                        fontSize: 12, fontWeight: FontWeight.w600)),
                              ],
                            ),
                          ),
                        const Divider(height: 18, color: AppColors.cardBorder),
                        Text(
                          'Referral guidance: ${centre.doctorReferral}',
                          style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  PrimaryButton(
                    label: 'Request Assessment at this Centre',
                    onPressed: requestAssessment,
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
