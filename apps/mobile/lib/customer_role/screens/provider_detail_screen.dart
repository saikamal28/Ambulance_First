import 'package:flutter/material.dart';
import '../data/contacts_data.dart';
import '../data/providers_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class ProviderDetailScreen extends StatelessWidget {
  const ProviderDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final CareProvider? found = getProviderById(state.selectedProviderId ?? '');
    if (found == null) {
      return Column(
        children: [
          SimpleScreenHeader(title: 'Provider', onBack: state.goBack),
          const Padding(
            padding: EdgeInsets.all(16),
            child: EmptyStateCard(
              title: 'Provider not found',
              description: 'This provider is no longer listed. Go back to see the verified providers.',
              icon: Icons.search_off_outlined,
            ),
          ),
        ],
      );
    }
    final CareProvider provider = found;
    final bool isOrg = provider.providerType == ProviderType.organization;

    return Column(
      children: [
        SimpleScreenHeader(
          title: provider.name,
          subtitle: provider.professionalRole ?? provider.qualificationOrType,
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
                              width: 56,
                              height: 56,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: isOrg
                                    ? AppColors.rehabPillYellow
                                    : AppColors.primaryTealLight,
                                borderRadius: BorderRadius.circular(16),
                              ),
                              child: isOrg
                                  ? const Icon(Icons.apartment_outlined,
                                      color: AppColors.rehabAmber, size: 28)
                                  : Text(
                                      provider.initials,
                                      style: const TextStyle(
                                        fontSize: 20,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.primaryTeal,
                                      ),
                                    ),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          provider.name,
                                          style: const TextStyle(
                                              fontSize: 17, fontWeight: FontWeight.w800),
                                        ),
                                      ),
                                      if (provider.verified) ...[
                                        const SizedBox(width: 4),
                                        const Icon(Icons.verified,
                                            size: 16, color: AppColors.primaryTeal),
                                      ],
                                    ],
                                  ),
                                  Text(
                                    provider.qualificationOrType,
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.infoBlue,
                                    ),
                                  ),
                                  Text(
                                    [provider.area, provider.city, if (provider.experienceYears != null) '${provider.experienceYears}+ yrs', if (provider.rating != null) '${provider.rating} ★'].where((x) => x.isNotEmpty).join(' • '),
                                    style: const TextStyle(
                                        fontSize: 12, color: AppColors.secondaryText),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const Divider(height: 22, color: AppColors.cardBorder),
                        Text(
                          provider.about,
                          style: const TextStyle(
                              fontSize: 13, color: AppColors.secondaryText, height: 1.45),
                        ),
                        if (provider.languages.isNotEmpty) ...[
                          const SizedBox(height: 10),
                          Text(
                            'Languages: ${provider.languages.join(", ")}',
                            style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryDark),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Services Offered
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
                          'SERVICES OFFERED',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 8),
                        for (final svc in provider.servicesOffered)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 6),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Icon(Icons.check_circle_outline,
                                    size: 16, color: AppColors.primaryTeal),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(svc, style: const TextStyle(fontSize: 13)),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  PrimaryButton(
                    label: 'Request Visit with ${provider.name.split(",").first}',
                    onPressed: () {
                      state.attachProvider(provider.id);
                      state.setSelectedServiceForDetail(
                        isOrg ? ServiceId.rehab : ServiceId.home,
                      );
                      state.setActiveServiceKind('care');
                      state.navigateTo(
                        isOrg ? AppScreen.careWizardStep1 : AppScreen.homeServiceRequest,
                      );
                    },
                  ),
                  const SizedBox(height: 10),
                  SecondaryButton(
                    label: 'Call Operations',
                    leadingIcon: Icons.call_outlined,
                    onPressed: () => dialNumber(kOperationsContact.phone).then((m) {
                              if (m != null) state.showToast(m);
                            }),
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
