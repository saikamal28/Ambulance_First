import 'package:flutter/material.dart';
import '../data/home_services_data.dart';
import '../data/providers_data.dart';
import '../data/rehab_data.dart';
import '../data/service_catalog_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../models/service_catalog_models.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/ambulance_tier_picker.dart';
import '../widgets/common_widgets.dart';

class ServicesScreen extends StatefulWidget {
  final bool initialShowDetail;

  const ServicesScreen({super.key, this.initialShowDetail = false});

  @override
  State<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends State<ServicesScreen> {
  late bool _showDetail;
  String _homeCategorySearch = '';
  String _selectedHomeCareGroup = 'all';

  @override
  void initState() {
    super.initState();
    _showDetail = widget.initialShowDetail;
  }

  @override
  void didUpdateWidget(covariant ServicesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialShowDetail != oldWidget.initialShowDetail) {
      _showDetail = widget.initialShowDetail;
    }
  }

  void _showComingSoonSheet(BuildContext context, AppState state, ServiceDef service) {
    showAppBottomSheet<void>(
      context: context,
      title: service.title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(
              color: AppColors.backgroundLight,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: AppColors.cardBorder),
            ),
            child: const Text(
              'Coming soon',
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: AppColors.secondaryText,
              ),
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'We are not taking requests for this service yet.',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.primaryDark,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            service.summaryLong,
            style: const TextStyle(fontSize: 13, color: AppColors.secondaryText, height: 1.4),
          ),
          const SizedBox(height: 16),
          PrimaryButton(
            label: 'Request Road Ambulance instead',
            onPressed: () {
              Navigator.of(context).pop();
              state.startBookingForService(ServiceId.road);
            },
          ),
          const SizedBox(height: 8),
          SecondaryButton(
            label: 'Urgent help (112)',
            onPressed: () {
              Navigator.of(context).pop();
              state.navigateTo(AppScreen.urgentHelp);
            },
          ),
        ],
      ),
    );
  }

  void _openServiceDetail(AppState state, ServiceDef service) {
    if (service.comingSoon) {
      _showComingSoonSheet(context, state, service);
      return;
    }
    state.setSelectedServiceForDetail(service.id);
    state.setActiveServiceKind(service.kind);
    setState(() => _showDetail = true);
  }

  void _startRequest(AppState state, ServiceDef service) {
    if (service.comingSoon) {
      _showComingSoonSheet(context, state, service);
      return;
    }
    state.startBookingForService(service.id);
  }

  void _selectHomeCategory(AppState state, HomeServiceCategoryDef cat) {
    state.updateServiceFormData('care_type', cat.name);
    state.updateServiceFormData('care_category_id', cat.id);
    state.updateServiceFormData('care_delivery_type', cat.deliveryType);
    state.updateServiceFormData('responsible_role', cat.responsibleRole);
    state.updateServiceFormData('provider_label', cat.providerLabel);
    state.updateServiceFormData('primary_provider', cat.primaryProvider);
    state.updateServiceFormData('clinical_oversight', cat.clinicalOversight);
    state.setSelectedServiceForDetail(ServiceId.home);
    state.setActiveServiceKind('care');
    state.navigateTo(AppScreen.homeServiceRequest);
  }

  void _showInquirySheet(BuildContext context, AppState state) {
    final nameCtrl = TextEditingController(text: state.inquiryDraft.name);
    final mobileCtrl = TextEditingController(text: state.inquiryDraft.mobile);
    final msgCtrl = TextEditingController(text: state.inquiryDraft.message);

    showAppBottomSheet<void>(
      context: context,
      title: 'Speak with Customer Care',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Not sure which service or tier matches your patient? Send a quick request and our care desk will call back.',
            style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText, height: 1.4),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: nameCtrl,
            decoration: const InputDecoration(labelText: 'Your name'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: mobileCtrl,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(labelText: 'Mobile number'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: msgCtrl,
            maxLines: 3,
            decoration: const InputDecoration(labelText: 'How can we help?'),
          ),
          const SizedBox(height: 14),
          PrimaryButton(
            label: 'Send Callback Request',
            onPressed: () async {
              state.updateInquiryDraft(
                name: nameCtrl.text,
                mobile: mobileCtrl.text,
                message: msgCtrl.text,
              );
              if (!await state.submitInquiry()) return;
              if (context.mounted) Navigator.of(context).pop();
              state.navigateTo(AppScreen.inquirySubmitted);
            },
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final service = getServiceById(state.selectedServiceForDetail);

    if (_showDetail && !service.comingSoon) {
      return _buildServiceDetail(context, state, service);
    }

    final transport = kServiceCatalog.where((s) => s.kind == 'transport').toList();
    final care = kServiceCatalog.where((s) => s.kind == 'care').toList();

    return LayoutBuilder(
      builder: (context, constraints) {
        final bool wide = constraints.maxWidth >= 700;
        final bool narrow = constraints.maxWidth < 360;

        return ScrollConfiguration(
          behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              narrow ? 12 : 18,
              16,
              narrow ? 12 : 18,
              108 + MediaQuery.of(context).padding.bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Services',
                  style: TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryDark,
                    letterSpacing: -0.4,
                  ),
                ),
                const SizedBox(height: 2),
                const Text(
                  'Medical transport, home healthcare & recovery services',
                  style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                ),
                const SizedBox(height: 16),

                // Quick Not-Sure Inquiry Banner
                InkWell(
                  onTap: () => _showInquirySheet(context, state),
                  borderRadius: BorderRadius.circular(18),
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.primaryTealLight.withAlpha(110),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.primaryTeal.withAlpha(60)),
                    ),
                    child: const Row(
                      children: [
                        Icon(Icons.support_agent_outlined, color: AppColors.primaryTeal, size: 22),
                        SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Not sure which ambulance or care service you need?',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                              Text(
                                'Request a quick callback from our clinical coordination desk.',
                                style: TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                              ),
                            ],
                          ),
                        ),
                        Icon(Icons.chevron_right, color: AppColors.primaryTeal),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),

                // Section A: Medical Transport
                const Text(
                  'MEDICAL TRANSPORT',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryTeal,
                    letterSpacing: 0.6,
                  ),
                ),
                const SizedBox(height: 10),
                _responsiveGrid(
                  wide: wide,
                  children: [
                    for (final svc in transport) _buildServiceCard(context, state, svc),
                  ],
                ),
                const SizedBox(height: 22),

                // Section B: Care & Recovery
                const Text(
                  'CARE & RECOVERY',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryTeal,
                    letterSpacing: 0.6,
                  ),
                ),
                const SizedBox(height: 10),
                _responsiveGrid(
                  wide: wide,
                  children: [
                    for (final svc in care) _buildServiceCard(context, state, svc),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _responsiveGrid({required bool wide, required List<Widget> children}) {
    if (!wide) {
      return Column(
        children: [
          for (int i = 0; i < children.length; i++) ...[
            children[i],
            if (i < children.length - 1) const SizedBox(height: 12),
          ],
        ],
      );
    }

    final rows = <Widget>[];
    for (int i = 0; i < children.length; i += 2) {
      rows.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: children[i]),
              const SizedBox(width: 12),
              Expanded(
                child: i + 1 < children.length ? children[i + 1] : const SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
    }
    return Column(children: rows);
  }

  Widget _buildServiceCard(BuildContext context, AppState state, ServiceDef service) {
    final bool isDeadBody = service.id == ServiceId.deadbody;
    final bool isComingSoon = service.comingSoon;

    // Compact card for Coming Soon (Air, Train, Pediatric) & Transfer after death
    if (isComingSoon || isDeadBody) {
      return InkWell(
        onTap: () => _openServiceDetail(state, service),
        borderRadius: BorderRadius.circular(20),
        child: Opacity(
          opacity: isComingSoon ? 0.92 : 1.0,
          child: Container(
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
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        color: isDeadBody ? AppColors.primaryDark : AppColors.backgroundLight,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: isDeadBody ? AppColors.primaryDark : AppColors.cardBorder,
                        ),
                      ),
                      child: Icon(
                        mapAppIcon(isDeadBody ? 'Flower2' : service.icon),
                        size: 24,
                        color: isDeadBody ? AppColors.cardBorder : AppColors.secondaryText,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            service.title,
                            style: const TextStyle(
                              fontSize: 15.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryDark,
                            ),
                          ),
                          Text(
                            service.locationKicker ?? 'Transport Coordination',
                            style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppColors.backgroundLight,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.cardBorder),
                      ),
                      child: Text(
                        isComingSoon ? 'Coming soon' : 'Available',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: isComingSoon ? AppColors.secondaryText : AppColors.primaryDark,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  service.description,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, color: AppColors.secondaryText, height: 1.35),
                ),
                if (isDeadBody) ...[
                  const Divider(height: 18, color: AppColors.cardBorder),
                  const Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          'Dignified, coordinated transfer',
                          style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ),
                      SizedBox(width: 8),
                      Text(
                        'Book transfer ›',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      );
    }

    // Active Feature Card (Road Ambulance, Home Care, Rehabilitation)
    final Color heroBg = service.id == ServiceId.home
        ? AppColors.homeCareBorderGreen
        : (service.id == ServiceId.rehab
            ? AppColors.rehabPillYellow
            : AppColors.ambulanceBorderRed);
    final Color iconFill = service.id == ServiceId.home
        ? AppColors.primaryTeal
        : (service.id == ServiceId.rehab ? AppColors.rehabAmber : AppColors.ambulanceCrimson);

    return InkWell(
      onTap: () => _openServiceDetail(state, service),
      borderRadius: BorderRadius.circular(20),
      child: Container(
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
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              height: 164,
              width: double.infinity,
              color: heroBg,
              padding: const EdgeInsets.all(14),
              child: Stack(
                children: [
                  // At the bottom, so the two badges above never cover the icon on a narrow phone.
                  Align(
                    alignment: Alignment.bottomCenter,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            color: iconFill,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Icon(mapAppIcon(service.icon), color: Colors.white, size: 24),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          service.title,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        Text(
                          service.locationKicker ?? service.categoryBadge ?? '',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  Positioned(
                    top: 0,
                    left: 0,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: iconFill,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        service.statusBadge ?? 'Available',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),
                  if (service.categoryBadge != null)
                    Positioned(
                      top: 0,
                      right: 0,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppColors.primaryDark.withAlpha(210),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          service.categoryBadge!,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.location_on_outlined,
                          size: 15, color: AppColors.primaryTeal),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          service.locationKicker ?? 'Greater Hyderabad',
                          style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    service.title,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    service.description,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.secondaryText,
                      height: 1.35,
                    ),
                  ),
                  const Divider(height: 18, color: AppColors.cardBorder),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Wrap(
                          spacing: 10,
                          runSpacing: 4,
                          children: [
                            for (final sp in service.specs.take(2))
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(Icons.check, size: 14, color: AppColors.primaryTeal),
                                  const SizedBox(width: 3),
                                  Flexible(
                                    child: Text(
                                      sp.label,
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                          ],
                        ),
                      ),
                      const Text(
                        'Explore ›',
                        style: TextStyle(
                          fontSize: 13,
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
    );
  }

  Widget _buildServiceDetail(BuildContext context, AppState state, ServiceDef service) {
    final bool isDeadBody = service.id == ServiceId.deadbody;
    final bool isRoad = service.id == ServiceId.road;
    final bool isHome = service.id == ServiceId.home;
    final bool isRehab = service.id == ServiceId.rehab;

    return Column(
      children: [
        SimpleScreenHeader(
          title: service.title,
          subtitle: service.kind == 'care' ? 'Care & Recovery Service' : 'Medical Transport Service',
          onBack: () => setState(() => _showDetail = false),
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                108 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Overview Card
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: isDeadBody ? AppColors.primaryDark : Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: isDeadBody
                                    ? Colors.white.withAlpha(24)
                                    : AppColors.primaryTealLight,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Icon(
                                mapAppIcon(service.icon),
                                color: isDeadBody ? Colors.white : AppColors.primaryTeal,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    service.title,
                                    style: TextStyle(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w800,
                                      color: isDeadBody ? Colors.white : AppColors.primaryDark,
                                    ),
                                  ),
                                  Text(
                                    service.locationKicker ?? 'Greater Hyderabad',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: isDeadBody
                                          ? Colors.white70
                                          : AppColors.secondaryText,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          service.summaryLong,
                          style: TextStyle(
                            fontSize: 13,
                            height: 1.45,
                            color: isDeadBody ? Colors.white70 : AppColors.secondaryText,
                          ),
                        ),
                        const Divider(height: 22),
                        Text(
                          'Who it is for',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: isDeadBody ? Colors.white : AppColors.primaryDark,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          service.whoItIsFor,
                          style: TextStyle(
                            fontSize: 12.5,
                            height: 1.4,
                            color: isDeadBody ? Colors.white70 : AppColors.secondaryText,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  // ROAD: Tier Picker preview
                  if (isRoad) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.cardBorder),
                      ),
                      child: AmbulanceTierPicker(
                        selectedCapability: state.wizardDraft.capabilityRequested,
                        oxygenThroughout: state.wizardDraft.oxygenThroughout,
                        oxygenMethod: state.wizardDraft.oxygenMethod,
                        onOxygenChange: (v) => state.updateWizardDraft(oxygenThroughout: v),
                        onOxygenMethodChange: (m) => state.updateWizardDraft(oxygenMethod: m),
                        onSelectCapability: (cap) {
                          state.updateWizardDraft(serviceType: ServiceId.road, capabilityRequested: cap);
                          state.navigateTo(AppScreen.wizardStep1);
                        },
                      ),
                    ),
                    const SizedBox(height: 14),
                  ],

                  // HOME CARE: 18 Categories + Clinicians
                  if (isHome) ...[
                    _buildHomeServicesExplorer(state),
                    const SizedBox(height: 14),
                    _buildVerifiedCliniciansPreview(state),
                    const SizedBox(height: 14),
                  ],

                  // REHAB: 10 Disciplines + Verified Partner Centres
                  if (isRehab) ...[
                    _buildRehabDisciplinesPreview(state),
                    const SizedBox(height: 14),
                    _buildVerifiedRehabCentresPreview(state),
                    const SizedBox(height: 14),
                  ],

                  // What you will need to tell us
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'WHAT YOU WILL NEED TO TELL US',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                            letterSpacing: 0.5,
                          ),
                        ),
                        const SizedBox(height: 10),
                        for (int i = 0; i < service.requiredOverview.length; i++)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Container(
                                  width: 20,
                                  height: 20,
                                  alignment: Alignment.center,
                                  decoration: const BoxDecoration(
                                    color: AppColors.primaryTealLight,
                                    shape: BoxShape.circle,
                                  ),
                                  child: Text(
                                    '${i + 1}',
                                    style: const TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primaryTeal,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    service.requiredOverview[i],
                                    style: const TextStyle(fontSize: 12.5, height: 1.35),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        if (service.goodToKnow.isNotEmpty) ...[
                          const Divider(height: 20, color: AppColors.cardBorder),
                          const Text(
                            'GOOD TO KNOW',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: AppColors.secondaryText,
                            ),
                          ),
                          const SizedBox(height: 6),
                          for (final gk in service.goodToKnow)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 5),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text('• ',
                                      style: TextStyle(
                                          color: AppColors.primaryTeal,
                                          fontWeight: FontWeight.w700)),
                                  Expanded(
                                    child: Text(
                                      gk,
                                      style: const TextStyle(
                                          fontSize: 12, color: AppColors.secondaryText),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  PrimaryButton(
                    label: isHome
                        ? 'Book Home Care'
                        : (isRehab
                            ? 'Explore Rehabilitation Centres'
                            : (isDeadBody
                                ? 'Request Dignified Transfer'
                                : 'Request Road Ambulance')),
                    trailingIcon: Icons.arrow_forward,
                    backgroundColor: isDeadBody ? AppColors.primaryDark : AppColors.primaryTeal,
                    onPressed: () => _startRequest(state, service),
                  ),
                  const SizedBox(height: 8),
                  SecondaryButton(
                    label: 'Not sure? Ask Customer Care',
                    leadingIcon: Icons.support_agent_outlined,
                    onPressed: () => _showInquirySheet(context, state),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildHomeServicesExplorer(AppState state) {
    final filtered = kHomeServicesCategories.where((cat) {
      if (_selectedHomeCareGroup != 'all') {
        final grp = kHomeCareGroups.firstWhere((g) => g.id == _selectedHomeCareGroup);
        if (!grp.categoryIds.contains(cat.id)) return false;
      }
      if (_homeCategorySearch.trim().isNotEmpty) {
        final q = _homeCategorySearch.toLowerCase().trim();
        return cat.name.toLowerCase().contains(q) ||
            cat.responsibleRole.toLowerCase().contains(q) ||
            cat.tagline.toLowerCase().contains(q);
      }
      return true;
    }).toList();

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
              Expanded(
                child: Text(
                  'Types of Home Care (${kHomeServicesCategories.length})',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryDark,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              InkWell(
                onTap: () {
                  state.setSelectedProviderCategory(ProviderCategory.all);
                  state.setSelectedServiceForDetail(ServiceId.home);
                  state.setActiveServiceKind('care');
                  state.navigateTo(AppScreen.providerDirectory);
                },
                child: const Text(
                  'Directory ›',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryTeal,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          TextField(
            onChanged: (v) => setState(() => _homeCategorySearch = v),
            decoration: const InputDecoration(
              hintText: 'Search care types (e.g. Doctor, Nursing, IV care...)',
              prefixIcon: Icon(Icons.search, size: 18),
            ),
          ),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                ChoiceChip(
                  label: Text('All (${kHomeServicesCategories.length})'),
                  selected: _selectedHomeCareGroup == 'all',
                  onSelected: (_) => setState(() => _selectedHomeCareGroup = 'all'),
                ),
                const SizedBox(width: 6),
                for (final grp in kHomeCareGroups) ...[
                  ChoiceChip(
                    label: Text('${grp.shortLabel} (${grp.categoryIds.length})'),
                    selected: _selectedHomeCareGroup == grp.id,
                    onSelected: (_) => setState(() => _selectedHomeCareGroup = grp.id),
                  ),
                  const SizedBox(width: 6),
                ],
              ],
            ),
          ),
          const SizedBox(height: 10),
          for (final cat in filtered.take(8))
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: InkWell(
                onTap: () => _selectHomeCategory(state, cat),
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceSlate,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 36,
                        height: 36,
                        decoration: BoxDecoration(
                          color: AppColors.primaryTealLight,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Icon(mapAppIcon(cat.icon), size: 18, color: AppColors.primaryTeal),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              cat.name,
                              style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
                            ),
                            Text(
                              cat.tagline,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.chevron_right, color: AppColors.primaryTeal),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildVerifiedCliniciansPreview(AppState state) {
    final clinicians =
        kAllProviders.where((p) => p.providerType == ProviderType.independentClinician).take(4);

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
          const Text(
            'Verified Doctors & Nurses on Call',
            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryDark),
          ),
          const SizedBox(height: 10),
          for (final c in clinicians)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: InkWell(
                onTap: () {
                  state.setSelectedProviderId(c.id);
                  state.navigateTo(AppScreen.providerDetail);
                },
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceSlate,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: AppColors.primaryTealLight,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          c.initials,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryTeal,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    c.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                        fontSize: 13.5, fontWeight: FontWeight.w700),
                                  ),
                                ),
                                if (c.verified) ...[
                                  const SizedBox(width: 4),
                                  const Icon(Icons.verified, size: 15, color: AppColors.primaryTeal),
                                ],
                              ],
                            ),
                            Text(
                              c.professionalRole ?? c.qualificationOrType,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.infoBlue),
                            ),
                            Text(
                              '${c.area}, ${c.city}',
                              style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.chevron_right, color: AppColors.primaryTeal),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildRehabDisciplinesPreview(AppState state) {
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
              Expanded(
                child: Text(
                  'Rehabilitation Disciplines (${kRehabCategories.length})',
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                ),
              ),
              const SizedBox(width: 8),
              InkWell(
                onTap: () => state.navigateTo(AppScreen.rehabCentres),
                child: const Text(
                  'All centres ›',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryTeal,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final d in kRehabCategories)
                ActionChip(
                  avatar: Icon(mapAppIcon(d.icon), size: 15, color: AppColors.rehabAmber),
                  label: Text(d.name, style: const TextStyle(fontSize: 12)),
                  backgroundColor: AppColors.rehabLightYellow,
                  side: const BorderSide(color: AppColors.rehabBorderYellow),
                  onPressed: () {
                    state.updateServiceFormData('rehab_category', d.id);
                    state.navigateTo(AppScreen.rehabCentres);
                  },
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildVerifiedRehabCentresPreview(AppState state) {
    final verified = kRehabCenters.where((c) => c.verified).take(3);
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
          const Text(
            'Partner Rehabilitation Centres',
            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          for (final centre in verified)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: InkWell(
                onTap: () {
                  state.setSelectedRehabCenterId(centre.id);
                  state.navigateTo(AppScreen.rehabCentreDetail);
                },
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceSlate,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: AppColors.primaryTealLight,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(Icons.apartment_outlined, color: AppColors.primaryTeal),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    centre.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                        fontSize: 13.5, fontWeight: FontWeight.w700),
                                  ),
                                ),
                                const SizedBox(width: 4),
                                const Icon(Icons.verified, size: 15, color: AppColors.primaryTeal),
                              ],
                            ),
                            Text(
                              '${centre.area}, ${centre.city} · ${centre.programmes.length} programmes',
                              style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.chevron_right, color: AppColors.primaryTeal),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
