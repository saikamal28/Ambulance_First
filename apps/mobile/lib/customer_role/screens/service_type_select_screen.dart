import 'package:flutter/material.dart';
import '../data/rehab_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../models/service_catalog_models.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class ServiceTypeSelectScreen extends StatefulWidget {
  const ServiceTypeSelectScreen({super.key});

  @override
  State<ServiceTypeSelectScreen> createState() => _ServiceTypeSelectScreenState();
}

class _ServiceTypeSelectScreenState extends State<ServiceTypeSelectScreen> {
  String _currentView = 'types'; // 'types' | 'rehab_disciplines'

  void _selectAmbulance(AppState state) {
    state.detachProvider();
    state.updateServiceFormData('provider_group_id', '');
    state.updateServiceFormData('care_category_id', '');
    state.updateServiceFormData('care_type', '');
    state.updateServiceFormData('selected_doctor_id', null);
    state.setSelectedServiceForDetail(ServiceId.road);
    state.setActiveServiceKind('transport');
    state.startBookingForService(ServiceId.road);
  }

  void _selectHomeCare(AppState state) {
    state.detachProvider();
    state.updateServiceFormData('provider_group_id', '');
    state.updateServiceFormData('care_category_id', '');
    state.updateServiceFormData('care_type', '');
    state.updateServiceFormData('selected_doctor_id', null);
    state.updateServiceFormData('provider_id', null);
    state.updateServiceFormData('provider_name', null);
    state.updateServiceFormData('care_schedule_slot', '');
    state.updateServiceFormData('care_schedule_at', '');
    state.setSelectedServiceForDetail(ServiceId.home);
    state.setActiveServiceKind('care');
    state.navigateTo(AppScreen.homeServiceRequest);
  }

  void _selectDiscipline(AppState state, RehabCategoryDef cat) {
    state.detachProvider();
    state.updateServiceFormData('rehab_category', cat.id);
    state.updateServiceFormData('rehab_need', cat.name);
    state.updateServiceFormData('care_type', 'Rehab: ${cat.name}');
    state.updateServiceFormData(
      'preferred_setting',
      cat.deliveryMode == 'home_preferred' ? 'Home' : 'Centre',
    );
    state.setSelectedServiceForDetail(ServiceId.rehab);
    state.setActiveServiceKind('care');
    state.navigateTo(AppScreen.rehabCentres);
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);

    if (_currentView == 'rehab_disciplines') {
      return _buildRehabDisciplinesView(state);
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Choose service',
          subtitle: 'BOOKING SERVICE',
          onBack: state.goBack,
          trailing: _cityChip(state.selectedCity),
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                96 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Select what type of medical care you need today:',
                    style: TextStyle(fontSize: 14, color: AppColors.secondaryText),
                  ),
                  const SizedBox(height: 14),
                  _ChoiceCard(
                    icon: Icons.local_hospital_outlined,
                    iconBg: AppColors.ambulanceBorderRed,
                    iconColor: AppColors.ambulanceCrimson,
                    title: 'Ambulance',
                    badgeText: 'Fastest dispatch',
                    badgeColor: AppColors.ambulanceCrimson,
                    description: 'Emergency and transport booking',
                    metaLeft: 'Road & Dignified Transfer',
                    metaIcon: Icons.schedule,
                    metaRight: '24/7 Available',
                    ctaText: 'Start ambulance request',
                    onTap: () => _selectAmbulance(state),
                  ),
                  const SizedBox(height: 12),
                  _ChoiceCard(
                    icon: Icons.favorite_outline,
                    iconBg: AppColors.primaryTealLight,
                    iconColor: AppColors.primaryTeal,
                    title: 'Home Care',
                    badgeText: 'At doorstep',
                    badgeColor: AppColors.primaryTeal,
                    description:
                        'Doctors, nurses, lab services, attendants, and other in-home care',
                    metaLeft: '6 Provider Types',
                    metaIcon: Icons.auto_awesome_outlined,
                    metaRight: 'Verified Professionals',
                    ctaText: 'Select provider type',
                    onTap: () => _selectHomeCare(state),
                  ),
                  const SizedBox(height: 12),
                  _ChoiceCard(
                    icon: Icons.apartment_outlined,
                    iconBg: AppColors.warningLight,
                    iconColor: AppColors.warningAmber,
                    title: 'Rehabilitation Center',
                    badgeText: 'Specialized care',
                    badgeColor: AppColors.warningAmber,
                    description:
                        'In-clinic and home-based recovery across 10 clinical disciplines',
                    metaLeft: '10 Disciplines',
                    metaIcon: Icons.auto_awesome_outlined,
                    metaRight: 'Partner Centres & Home Visits',
                    ctaText: 'Explore rehabilitation disciplines',
                    onTap: () => setState(() => _currentView = 'rehab_disciplines'),
                  ),
                  const SizedBox(height: 16),

                  // Emergency SOS Banner
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.ambulanceLightRed,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.ambulanceBorderRed),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.warning_amber_rounded,
                                color: AppColors.ambulanceCrimson, size: 20),
                            SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                'Immediate life danger? Contact national emergency dispatch or tap Emergency SOS.',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.secondaryText,
                                  height: 1.35,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        SizedBox(
                          width: double.infinity,
                          height: 44,
                          child: ElevatedButton(
                            onPressed: () => state.navigateTo(AppScreen.urgentHelp),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.ambulanceCrimson,
                              foregroundColor: Colors.white,
                              elevation: 0,
                              shape: const StadiumBorder(),
                            ),
                            child: const Text(
                              'Emergency SOS',
                              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildRehabDisciplinesView(AppState state) {
    return Column(
      children: [
        StepHeader(
          currentStep: 1,
          totalSteps: 2,
          eyebrow: 'REHABILITATION',
          title: 'Rehabilitation disciplines',
          onBack: () => setState(() => _currentView = 'types'),
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                96 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'CLINICAL DISCIPLINES (${kRehabCategories.length})',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: AppColors.secondaryText,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 10),
                  for (final d in kRehabCategories)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: InkWell(
                        onTap: () => _selectDiscipline(state, d),
                        borderRadius: BorderRadius.circular(20),
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: AppColors.cardBorder),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 44,
                                height: 44,
                                decoration: BoxDecoration(
                                  color: AppColors.warningLight,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Icon(
                                  mapAppIcon(d.icon),
                                  size: 20,
                                  color: AppColors.warningAmber,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            d.name,
                                            style: const TextStyle(
                                              fontSize: 15,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.primaryDark,
                                            ),
                                          ),
                                        ),
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                              horizontal: 8, vertical: 3),
                                          decoration: BoxDecoration(
                                            color: AppColors.backgroundLight,
                                            borderRadius: BorderRadius.circular(999),
                                            border: Border.all(color: AppColors.cardBorder),
                                          ),
                                          child: Text(
                                            d.deliveryMode == 'home_preferred'
                                                ? 'Home & Clinic'
                                                : (d.deliveryMode == 'centre_preferred'
                                                    ? 'Centre Care'
                                                    : 'Clinic & Home'),
                                            style: const TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w700,
                                              color: AppColors.primaryTeal,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      d.tagline,
                                      style: const TextStyle(
                                          fontSize: 12, color: AppColors.secondaryText),
                                    ),
                                    const Divider(height: 16, color: AppColors.cardBorder),
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Expanded(
                                          child: Text(
                                            d.typicalGoals.isNotEmpty
                                                ? d.typicalGoals.first
                                                : d.suitableFor,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                                fontSize: 12, color: AppColors.secondaryText),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        const Text(
                                          'Select ›',
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.primaryTeal,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _cityChip(String city) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.backgroundLight,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.location_on_outlined, size: 15, color: AppColors.primaryTeal),
          const SizedBox(width: 4),
          Text(
            city,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.secondaryText,
            ),
          ),
        ],
      ),
    );
  }
}

class _ChoiceCard extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final Color iconColor;
  final String title;
  final String badgeText;
  final Color badgeColor;
  final String description;
  final String metaLeft;
  final IconData metaIcon;
  final String metaRight;
  final String ctaText;
  final VoidCallback onTap;

  const _ChoiceCard({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.title,
    required this.badgeText,
    required this.badgeColor,
    required this.description,
    required this.metaLeft,
    required this.metaIcon,
    required this.metaRight,
    required this.ctaText,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.cardBorder),
          boxShadow: [
            BoxShadow(
              color: AppColors.primaryDark.withAlpha(10),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: iconColor, size: 24),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Flexible(
                        child: Text(
                          title,
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                      ),
                      Text(
                        badgeText,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: badgeColor,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    description,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.secondaryText,
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        metaLeft,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const Text('·', style: TextStyle(color: AppColors.cardBorder)),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(metaIcon, size: 14, color: AppColors.primaryTeal),
                          const SizedBox(width: 4),
                          Flexible(
                            child: Text(
                              metaRight,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.secondaryText,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const Divider(height: 20, color: AppColors.cardBorder),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          ctaText,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryTeal,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        width: 30,
                        height: 30,
                        decoration: const BoxDecoration(
                          color: AppColors.primaryTeal,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.arrow_forward, size: 16, color: Colors.white),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
