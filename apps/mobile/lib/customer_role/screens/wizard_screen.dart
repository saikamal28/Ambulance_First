import 'package:flutter/material.dart';
import '../data/rehab_data.dart';
import '../data/service_catalog_data.dart';
import '../data/tiers_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../models/service_catalog_models.dart';
import '../state/app_state.dart';
import '../../auth/booking_account_gate.dart';
import '../theme/app_colors.dart';
import '../widgets/ambulance_tier_picker.dart';
import '../widgets/common_widgets.dart';
import '../../shared/af_device_location.dart';
import '../../shared/af_places.dart';
import '../widgets/dynamic_intake_form.dart';
import '../widgets/place_picker.dart';

class WizardScreen extends StatefulWidget {
  const WizardScreen({super.key});

  @override
  State<WizardScreen> createState() => _WizardScreenState();
}

class _WizardScreenState extends State<WizardScreen> {
  bool _isSubmitting = false;
  bool _careAcknowledged = false;
  bool _careAuthorizedSharing = false;
  String? _careSharingError;

  // Map picker pin & locality choices

  Future<void> _handleTransportSubmit(AppState state) async {
    if (!state.wizardDraft.acknowledgedReviewOnly) {
      state.showToast('Please confirm that you understand this is a request for review.');
      return;
    }
    if (!await ensureCustomerAccount(context, state) || !mounted) return;
    setState(() => _isSubmitting = true);
    await state.locateTypedAddresses();
    final sent = await state.submitWizardRequest();
    if (!mounted) return;
    setState(() => _isSubmitting = false);
    if (sent) state.navigateTo(AppScreen.wizardSubmitted);
  }

  Future<void> _handleCareSubmit(AppState state) async {
    if (!_careAcknowledged) {
      state.showToast('Please confirm that you understand this is a request for a care assessment.');
      return;
    }
    if (!_careAuthorizedSharing) {
      setState(() {
        _careSharingError = 'Please authorize sharing the minimum booking details with your provider.';
      });
      return;
    }
    setState(() => _careSharingError = null);
    if (!await ensureCustomerAccount(context, state) || !mounted) return;
    setState(() {
      _isSubmitting = true;
    });
    await state.locateTypedAddresses();
    final sent = await state.submitCareRequest();
    if (!mounted) return;
    setState(() => _isSubmitting = false);
    if (sent) state.navigateTo(AppScreen.careSubmitted);
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final screen = state.currentScreen;

    // Gate any coming-soon selection safely back to road ambulance
    ServiceDef serviceDef = getServiceById(state.selectedServiceForDetail);
    if (serviceDef.comingSoon &&
        (screen == AppScreen.wizardStep1 ||
            screen == AppScreen.wizardStep2 ||
            screen == AppScreen.wizardStep3 ||
            screen == AppScreen.wizardStep4)) {
      serviceDef = getServiceById(ServiceId.road);
    }

    switch (screen) {
      case AppScreen.wizardStep1:
        return _buildTransportStep1(context, state, serviceDef);
      case AppScreen.wizardStep2:
        return _buildTransportStep2(context, state, serviceDef);
      case AppScreen.wizardStep3:
        return _buildTransportStep3(context, state, serviceDef);
      case AppScreen.wizardMapPicker:
        return _buildMapPicker(context, state);
      case AppScreen.wizardStep4:
        return _buildTransportStep4(context, state, serviceDef);
      case AppScreen.wizardSubmitted:
        return _buildWizardSubmitted(context, state);
      case AppScreen.careWizardStep1:
      case AppScreen.rehabServiceRequest:
        return _buildCareStep1(context, state, serviceDef);
      case AppScreen.careWizardStep2:
        return _buildCareStep2(context, state, serviceDef);
      case AppScreen.careSubmitted:
        return _buildCareSubmitted(context, state);
      case AppScreen.inquiryModal:
        return _buildInquiryModal(context, state);
      case AppScreen.inquirySubmitted:
        return _buildInquirySubmitted(context, state);
      default:
        return _buildTransportStep1(context, state, serviceDef);
    }
  }

  // ---------------------------------------------------------------------------
  // TRANSPORT STEP 1
  // ---------------------------------------------------------------------------
  Widget _buildTransportStep1(BuildContext context, AppState state, ServiceDef serviceDef) {
    final bool isRoad = serviceDef.id == ServiceId.road;
    final bool isDeadBody = serviceDef.id == ServiceId.deadbody;
    final bool continueDisabled = isRoad && state.wizardDraft.capabilityRequested == null;
    final StepDef? step1 = serviceDef.steps.isNotEmpty ? serviceDef.steps[0] : null;
    final transportOptions =
        kServiceCatalog.where((s) => s.kind == 'transport' && !s.comingSoon).toList();

    return Column(
      children: [
        StepHeader(
          currentStep: 1,
          totalSteps: 4,
          title: 'Select service & details',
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
                  // Service Selector Card
                  Container(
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
                          'What service do you need?',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        const Text(
                          'Choose the service you need to tailor the request inputs',
                          style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'MEDICAL TRANSPORT',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryTeal,
                            letterSpacing: 0.5,
                          ),
                        ),
                        const SizedBox(height: 8),
                        for (final svc in transportOptions) ...[
                          InkWell(
                            onTap: () {
                              state.setSelectedServiceForDetail(svc.id);
                              state.setActiveServiceKind('transport');
                              state.updateWizardDraft(serviceType: svc.id);
                            },
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: serviceDef.id == svc.id
                                    ? AppColors.primaryTealLight.withAlpha(90)
                                    : AppColors.surfaceSlate,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: serviceDef.id == svc.id
                                      ? AppColors.primaryTeal
                                      : AppColors.cardBorder,
                                  width: serviceDef.id == svc.id ? 1.5 : 1.0,
                                ),
                              ),
                              child: Row(
                                children: [
                                  Container(
                                    width: 42,
                                    height: 42,
                                    decoration: BoxDecoration(
                                      color: serviceDef.id == svc.id
                                          ? AppColors.primaryTeal
                                          : (svc.id == ServiceId.deadbody
                                              ? AppColors.primaryDark
                                              : AppColors.ambulanceBorderRed),
                                      borderRadius: BorderRadius.circular(10),
                                    ),
                                    child: Icon(
                                      mapAppIcon(svc.icon),
                                      size: 20,
                                      color: serviceDef.id == svc.id ||
                                              svc.id == ServiceId.deadbody
                                          ? Colors.white
                                          : AppColors.ambulanceCrimson,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          svc.title,
                                          style: TextStyle(
                                            fontSize: 13.5,
                                            fontWeight: FontWeight.w700,
                                            color: serviceDef.id == svc.id
                                                ? AppColors.primaryTeal
                                                : AppColors.primaryDark,
                                          ),
                                        ),
                                        Text(
                                          svc.description,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                              fontSize: 11.5, color: AppColors.secondaryText),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Icon(
                                    serviceDef.id == svc.id
                                        ? Icons.check_circle
                                        : Icons.radio_button_unchecked,
                                    size: 20,
                                    color: serviceDef.id == svc.id
                                        ? AppColors.primaryTeal
                                        : AppColors.cardBorder,
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 8),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  if (isRoad) ...[
                    AmbulanceTierPicker(
                      selectedCapability: state.wizardDraft.capabilityRequested,
                      oxygenThroughout: state.wizardDraft.oxygenThroughout,
                      oxygenMethod: state.wizardDraft.oxygenMethod,
                      onSelectCapability: (cap) =>
                          state.updateWizardDraft(capabilityRequested: cap),
                      onOxygenChange: (v) => state.updateWizardDraft(oxygenThroughout: v),
                      onOxygenMethodChange: (m) => state.updateWizardDraft(oxygenMethod: m),
                    ),
                    const SizedBox(height: 16),
                  ],

                  if (step1 != null && step1.fields.isNotEmpty) ...[
                    DynamicIntakeForm(
                      fields: step1.fields,
                      formData: state.serviceFormData,
                      onChange: state.updateServiceFormData,
                      onOpenMapPicker: (fid) {
                        state.setMapTargetField(fid);
                        state.navigateTo(AppScreen.wizardMapPicker);
                      },
                    ),
                  ],

                  // Urgency Toggle
                  Container(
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
                          'Transport Urgency',
                          style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.all(4),
                          decoration: BoxDecoration(
                            color: AppColors.backgroundLight,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: _urgencyTab(
                                  label: 'Urgent Priority',
                                  selected: state.wizardDraft.isUrgent,
                                  activeColor: AppColors.ambulanceCrimson,
                                  onTap: () => state.updateWizardDraft(isUrgent: true),
                                ),
                              ),
                              Expanded(
                                child: _urgencyTab(
                                  label: 'Planned Schedule',
                                  selected: !state.wizardDraft.isUrgent,
                                  activeColor: AppColors.primaryTeal,
                                  onTap: () => state.updateWizardDraft(isUrgent: false),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        if (state.wizardDraft.isUrgent)
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AppColors.ambulanceLightRed,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.ambulanceBorderRed),
                            ),
                            child: const Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.warning_amber_rounded,
                                    size: 18, color: AppColors.ambulanceCrimson),
                                SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    'Urgent is a priority request. It is NOT a guaranteed instant dispatch. No response time is promised before operations review.',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: AppColors.ambulanceCrimson,
                                      height: 1.35,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          )
                        else
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: TextField(
                                      controller: TextEditingController(
                                        text: state.wizardDraft.plannedDate,
                                      ),
                                      onChanged: (v) => state.updateWizardDraft(plannedDate: v),
                                      decoration: const InputDecoration(labelText: 'Date'),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: TextField(
                                      controller: TextEditingController(
                                        text: state.wizardDraft.plannedTime,
                                      ),
                                      onChanged: (v) => state.updateWizardDraft(plannedTime: v),
                                      decoration: const InputDecoration(labelText: 'Time (IST)'),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              const Text(
                                'Note: Planned schedules require operations desk review before crew assignment.',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontStyle: FontStyle.italic,
                                  color: AppColors.secondaryText,
                                ),
                              ),
                            ],
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),

                  PrimaryButton(
                    label: isDeadBody
                        ? 'Continue to Deceased Details'
                        : 'Continue to Patient Details',
                    onPressed: continueDisabled
                        ? null
                        : () => state.navigateTo(AppScreen.wizardStep2),
                  ),
                  if (continueDisabled)
                    const Padding(
                      padding: EdgeInsets.only(top: 8),
                      child: Center(
                        child: Text(
                          'Select an ambulance support level or choose "I\'m not sure" to continue.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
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

  Widget _urgencyTab({
    required String label,
    required bool selected,
    required Color activeColor,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        height: 40,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: selected ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: selected ? activeColor : AppColors.secondaryText,
          ),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------------------
  // TRANSPORT STEP 2
  // ---------------------------------------------------------------------------
  Widget _buildTransportStep2(BuildContext context, AppState state, ServiceDef serviceDef) {
    final bool isDeadBody = serviceDef.id == ServiceId.deadbody;
    final StepDef? step2 = serviceDef.steps.length > 1 ? serviceDef.steps[1] : null;

    return Column(
      children: [
        StepHeader(
          currentStep: 2,
          totalSteps: 4,
          title: step2?.title ?? (isDeadBody ? 'Deceased and family details' : 'Patient details'),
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
                children: [
                  if (step2 != null)
                    DynamicIntakeForm(
                      fields: step2.fields,
                      formData: state.serviceFormData,
                      onChange: state.updateServiceFormData,
                      onOpenMapPicker: (fid) {
                        state.setMapTargetField(fid);
                        state.navigateTo(AppScreen.wizardMapPicker);
                      },
                    ),
                  const SizedBox(height: 16),
                  PrimaryButton(
                    label: 'Continue to Locations',
                    onPressed: () => state.navigateTo(AppScreen.wizardStep3),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  // ---------------------------------------------------------------------------
  // TRANSPORT STEP 3
  // ---------------------------------------------------------------------------
  Widget _buildTransportStep3(BuildContext context, AppState state, ServiceDef serviceDef) {
    final StepDef? step3 = serviceDef.steps.length > 2 ? serviceDef.steps[2] : null;

    return Column(
      children: [
        StepHeader(
          currentStep: 3,
          totalSteps: 4,
          title: step3?.title ?? 'Pickup and destination',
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
                children: [
                  if (step3 != null)
                    DynamicIntakeForm(
                      fields: step3.fields,
                      formData: state.serviceFormData,
                      onChange: state.updateServiceFormData,
                      onOpenMapPicker: (fid) {
                        state.setMapTargetField(fid);
                        state.navigateTo(AppScreen.wizardMapPicker);
                      },
                    ),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Text(
                            'Need help finding your exact pickup address?',
                            style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                          ),
                        ),
                        TextButton.icon(
                          onPressed: () async {
                            final loc = await afCurrentLocation();
                            if (loc == null) {
                              state.showToast(lastLocationError ?? 'Could not read your location.');
                              return;
                            }
                            final found = await AfPlaces.reverse(loc.lat, loc.lng);
                            state.setMapTargetField('pickup_address');
                            state.handleSelectMapAddress(found?.address ?? loc.text,
                                lat: loc.lat, lng: loc.lng, city: found?.city, pincode: found?.pincode);
                            state.showToast('Location set. Please add the house or flat number.');
                          },
                          icon: const Icon(Icons.my_location_outlined,
                              size: 16, color: AppColors.primaryTeal),
                          label: const Text(
                            'Use GPS',
                            style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryTeal),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  _RouteDistanceCard(coords: state.wizardRouteCoords),
                  const SizedBox(height: 20),
                  PrimaryButton(
                    label: 'Continue to Review',
                    onPressed: () async {
                      await state.locateTypedAddresses();
                      state.navigateTo(AppScreen.wizardStep4);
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

  // ---------------------------------------------------------------------------
  // INTERACTIVE MAP PICKER (Works for ANY target fieldId)
  // ---------------------------------------------------------------------------
  Widget _buildMapPicker(BuildContext context, AppState state) {
    final targetField = state.mapTargetField;
    final bool isDest = targetField.toLowerCase().contains('dest');
    return PlacePicker(
      title: isDest ? 'Find destination' : 'Find address',
      initialText: (state.serviceFormData[targetField] ?? '').toString(),
      onBack: state.goBack,
      onMessage: state.showToast,
      onPicked: (place) {
        state.handleSelectMapAddress(place.address,
            lat: place.lat, lng: place.lng, city: place.city, pincode: place.pincode);
        state.showToast('Location set. Add the house or flat number if needed.');
        state.goBack();
      },
    );
  }

  // ---------------------------------------------------------------------------
  // TRANSPORT STEP 4: REVIEW
  // ---------------------------------------------------------------------------
  Widget _buildTransportStep4(BuildContext context, AppState state, ServiceDef serviceDef) {
    final draft = state.wizardDraft;
    final bool isRoad = serviceDef.id == ServiceId.road;
    final bool isDeadBody = serviceDef.id == ServiceId.deadbody;
    AmbulanceTier? tier;
    for (final t in kAmbulanceTiers) {
      if (t.id == draft.capabilityRequested) {
        tier = t;
        break;
      }
    }

    return Column(
      children: [
        StepHeader(
          currentStep: 4,
          totalSteps: 4,
          title: 'Review transport request',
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
                  _reviewSection(
                    title: 'SERVICE & TIMING',
                    onEdit: () => state.navigateTo(AppScreen.wizardStep1),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(serviceDef.title,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        Text(
                          draft.isUrgent
                              ? 'Urgent Priority Request (Operations desk immediate review)'
                              : 'Scheduled for ${(draft.plannedDate ?? "").isEmpty ? "(date not set)" : draft.plannedDate} at ${(draft.plannedTime ?? "").isEmpty ? "(time not set)" : draft.plannedTime} IST',
                          style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                        ),
                        if (isRoad) ...[
                          const Divider(height: 18, color: AppColors.cardBorder),
                          Text(
                            tier != null
                                ? '${tier.name} (${tier.shortLabel})'
                                : 'Customer Care recommendation requested',
                            style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
                          ),
                          if (draft.oxygenThroughout)
                            const Padding(
                              padding: EdgeInsets.only(top: 4),
                              child: Text(
                                '• Continuous medical oxygen throughout the journey',
                                style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: AppColors.primaryTeal),
                              ),
                            ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  _reviewSection(
                    title: isDeadBody ? 'DECEASED & REPRESENTATIVE' : 'PATIENT DETAILS',
                    onEdit: () => state.navigateTo(AppScreen.wizardStep2),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${state.serviceFormData["patient_name"] ?? state.serviceFormData["deceased_name"] ?? draft.patientName}',
                          style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Relationship: ${state.serviceFormData["relationship"] ?? state.serviceFormData["relationship_deceased"] ?? draft.patientRelationship}',
                          style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  _reviewSection(
                    title: 'ROUTE',
                    onEdit: () => state.navigateTo(AppScreen.wizardStep3),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              margin: const EdgeInsets.only(top: 5),
                              decoration: const BoxDecoration(
                                  color: AppColors.primaryTeal, shape: BoxShape.circle),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                (state.serviceFormData['pickup_address'] ?? draft.pickupAddress)
                                    .toString(),
                                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              margin: const EdgeInsets.only(top: 5),
                              decoration: const BoxDecoration(
                                  color: AppColors.brightCoral, shape: BoxShape.circle),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                (state.serviceFormData['destination_address'] ??
                                        draft.destinationAddress)
                                    .toString(),
                                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  _RouteDistanceCard(coords: state.wizardRouteCoords),
                  const SizedBox(height: 12),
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
                          'WHAT CUSTOMER CARE WILL CONFIRM WITH YOU',
                          style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 8),
                        for (final c in serviceDef.confirmLater)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 5),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text('• ',
                                    style: TextStyle(
                                        color: AppColors.primaryTeal, fontWeight: FontWeight.w700)),
                                Expanded(
                                  child: Text(c,
                                      style: const TextStyle(
                                          fontSize: 12, color: AppColors.secondaryText)),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.navCream,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.ambulanceBorderRed),
                    ),
                    child: const Text(
                      'This is a request for review. It is not a priced or dispatched booking. Customer Care will review it, send a quote, and collect payment only after trip completion.',
                      style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText, height: 1.4),
                    ),
                  ),
                  const SizedBox(height: 10),
                  CheckboxListTile(
                    value: draft.acknowledgedReviewOnly,
                    activeColor: AppColors.primaryTeal,
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    onChanged: (v) =>
                        state.updateWizardDraft(acknowledgedReviewOnly: v ?? false),
                    title: const Text(
                      'I understand this is a request, not a confirmed booking.',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                  ),
                  const SizedBox(height: 12),
                  PrimaryButton(
                    label: 'Submit request',
                    loading: _isSubmitting,
                    backgroundColor: isDeadBody ? AppColors.primaryDark : AppColors.primaryTeal,
                    onPressed: draft.acknowledgedReviewOnly
                        ? () => _handleTransportSubmit(state)
                        : null,
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _reviewSection({
    required String title,
    required VoidCallback onEdit,
    required Widget child,
  }) {
    return Container(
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
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: AppColors.secondaryText,
                  letterSpacing: 0.5,
                ),
              ),
              InkWell(
                onTap: onEdit,
                child: const Text(
                  'Edit',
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
          child,
        ],
      ),
    );
  }

  // ---------------------------------------------------------------------------
  // WIZARD SUBMITTED
  // ---------------------------------------------------------------------------
  Widget _buildWizardSubmitted(BuildContext context, AppState state) {
    return ScrollConfiguration(
      behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 36, 20, 40 + MediaQuery.of(context).padding.bottom),
        child: Column(
          children: [
            Container(
              width: 68,
              height: 68,
              decoration: const BoxDecoration(
                color: AppColors.primaryTealLight,
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle_outline,
                  color: AppColors.primaryTeal, size: 38),
            ),
            const SizedBox(height: 16),
            const Text(
              'Request received',
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: AppColors.primaryDark,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Reference ${state.booking.reference}',
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryTeal,
              ),
            ),
            const SizedBox(height: 12),
            const Text(
              'Customer Care is reviewing your request now. They will send you a transport quote before assigning a vehicle. Payment is collected only after trip completion.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13.5, color: AppColors.secondaryText, height: 1.45),
            ),
            const SizedBox(height: 28),
            PrimaryButton(
              label: 'Track Request Status',
              onPressed: () => state.navigateTo(AppScreen.bookingDetail),
            ),
            const SizedBox(height: 10),
            SecondaryButton(
              label: 'Back to Home',
              onPressed: () => state.setTab(MainTab.home),
            ),
          ],
        ),
      ),
    );
  }

  // ---------------------------------------------------------------------------
  // CARE / REHAB STEP 1 & 2 & SUBMITTED
  // ---------------------------------------------------------------------------
  Widget _buildCareStep1(BuildContext context, AppState state, ServiceDef serviceDef) {
    final centerId = state.serviceFormData['rehab_center_id'] ?? state.selectedRehabCenterId;
    RehabCenter? attachedCenter;
    if (centerId != null) {
      for (final c in kRehabCenters) {
        if (c.id == centerId) {
          attachedCenter = c;
          break;
        }
      }
    }
    final step1 = serviceDef.steps.isNotEmpty ? serviceDef.steps[0] : null;
    final fields = (attachedCenter != null && step1 != null)
        ? step1.fields.where((f) => f.id != 'preferred_setting').toList()
        : (step1?.fields ?? const <IntakeField>[]);

    return Column(
      children: [
        StepHeader(
          currentStep: 1,
          totalSteps: 2,
          title: step1?.title ?? 'Care requirements',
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
                  if (attachedCenter != null) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: AppColors.primaryTeal.withAlpha(110)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text(
                                'PREFERRED CENTRE',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.primaryTeal,
                                ),
                              ),
                              Row(
                                children: [
                                  InkWell(
                                    onTap: () => state.navigateTo(AppScreen.rehabCentres),
                                    child: const Text('Change',
                                        style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.primaryTeal)),
                                  ),
                                  const SizedBox(width: 10),
                                  InkWell(
                                    onTap: state.detachRehabCenter,
                                    child: const Text('Remove',
                                        style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.ambulanceCrimson)),
                                  ),
                                ],
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            attachedCenter.name,
                            style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                          ),
                          Text(
                            '${attachedCenter.area}, ${attachedCenter.city}',
                            style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],
                  DynamicIntakeForm(
                    fields: fields,
                    formData: state.serviceFormData,
                    onChange: state.updateServiceFormData,
                    onOpenMapPicker: (fid) {
                      state.setMapTargetField(fid);
                      state.navigateTo(AppScreen.wizardMapPicker);
                    },
                  ),
                  const SizedBox(height: 16),
                  PrimaryButton(
                    label: 'Continue to Review',
                    onPressed: () => state.navigateTo(AppScreen.careWizardStep2),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCareStep2(BuildContext context, AppState state, ServiceDef serviceDef) {
    final bool hasCenter = (state.serviceFormData['rehab_center_name'] ?? '').toString().isNotEmpty;
    return Column(
      children: [
        StepHeader(
          currentStep: 2,
          totalSteps: 2,
          title: 'Review care request',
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
                        Text(
                          (state.serviceFormData['care_type'] ?? serviceDef.title).toString(),
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Patient: ${state.serviceFormData["patient_name"] ?? ""}',
                          style: const TextStyle(fontSize: 13, color: AppColors.secondaryText),
                        ),
                        if (hasCenter)
                          Text(
                            'Centre: ${state.serviceFormData["rehab_center_name"]}',
                            style: const TextStyle(fontSize: 13, color: AppColors.primaryTeal),
                          ),
                        const SizedBox(height: 4),
                        Text(
                          'Address: ${state.serviceFormData["service_address"] ?? ""}',
                          style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (hasCenter) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppColors.rehabLightYellow,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.rehabBorderYellow),
                      ),
                      child: const Text(
                        'Session charges and schedules are confirmed directly with the rehabilitation centre after assessment.',
                        style: TextStyle(fontSize: 12, color: AppColors.rehabAmber, height: 1.4),
                      ),
                    ),
                    const SizedBox(height: 14),
                  ],
                  CheckboxListTile(
                    value: _careAcknowledged,
                    activeColor: AppColors.primaryTeal,
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    onChanged: (v) => setState(() => _careAcknowledged = v ?? false),
                    title: const Text(
                      'I understand this is a request for an initial care assessment.',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                  CheckboxListTile(
                    value: _careAuthorizedSharing,
                    activeColor: AppColors.primaryTeal,
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    onChanged: (v) => setState(() {
                      _careAuthorizedSharing = v ?? false;
                      _careSharingError = null;
                    }),
                    title: const Text(
                      'I authorize sharing my minimum booking details with the selected provider.',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                  if (_careSharingError != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Text(
                        _careSharingError!,
                        style: const TextStyle(fontSize: 12, color: AppColors.ambulanceCrimson),
                      ),
                    ),
                  const SizedBox(height: 12),
                  PrimaryButton(
                    label: 'Submit Care Request',
                    loading: _isSubmitting,
                    onPressed: () => _handleCareSubmit(state),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCareSubmitted(BuildContext context, AppState state) {
    final bool hasProviderConsent = state.booking.consent?.status == ConsentStatus.requested;
    return ScrollConfiguration(
      behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 36, 20, 40 + MediaQuery.of(context).padding.bottom),
        child: Column(
          children: [
            Container(
              width: 68,
              height: 68,
              decoration: const BoxDecoration(
                color: AppColors.primaryTealLight,
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle_outline,
                  color: AppColors.primaryTeal, size: 38),
            ),
            const SizedBox(height: 16),
            const Text(
              'Care request submitted',
              style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(
              'Reference ${state.careSubmittedRef}',
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryTeal,
              ),
            ),
            const SizedBox(height: 12),
            const Text(
              'We are coordinating your care request with eligible verified providers and will share schedule confirmation shortly.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13.5, color: AppColors.secondaryText, height: 1.45),
            ),
            const SizedBox(height: 24),
            if (hasProviderConsent) ...[
              PrimaryButton(
                label: 'Review Provider Data Consent',
                onPressed: () => state.navigateTo(AppScreen.providerConsent),
              ),
              const SizedBox(height: 10),
            ],
            PrimaryButton(
              label: 'View Request Details',
              onPressed: () => state.navigateTo(AppScreen.bookingDetail),
            ),
            const SizedBox(height: 10),
            SecondaryButton(
              label: 'Back to Home',
              onPressed: () => state.setTab(MainTab.home),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInquiryModal(BuildContext context, AppState state) {
    final nameCtrl = TextEditingController(text: state.inquiryDraft.name);
    final mobileCtrl = TextEditingController(text: state.inquiryDraft.mobile);
    final msgCtrl = TextEditingController(text: state.inquiryDraft.message);

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Speak with Customer Care',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(18),
            child: Column(
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: mobileCtrl,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Mobile Number'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: msgCtrl,
                  maxLines: 4,
                  decoration: const InputDecoration(labelText: 'Describe transport or care needs'),
                ),
                const SizedBox(height: 18),
                PrimaryButton(
                  label: 'Request Callback',
                  onPressed: () async {
                    state.updateInquiryDraft(
                      name: nameCtrl.text,
                      mobile: mobileCtrl.text,
                      message: msgCtrl.text,
                    );
                    if (await state.submitInquiry()) state.navigateTo(AppScreen.inquirySubmitted);
                  },
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildInquirySubmitted(BuildContext context, AppState state) {
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.support_agent_outlined, size: 54, color: AppColors.primaryTeal),
          const SizedBox(height: 16),
          const Text(
            'Callback request received',
            style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          Text(
            'Enquiry Ref ${state.inquirySubmittedRef}',
            style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primaryTeal),
          ),
          const SizedBox(height: 10),
          const Text(
            'A medical coordinator will call you back to discuss your needs and recommend the safest option.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.secondaryText, height: 1.45),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: 'Back to Home',
            onPressed: () => state.setTab(MainTab.home),
          ),
        ],
      ),
    );
  }
}

/// Pickup -> destination distance, worked out as soon as both places are located. Read-only.
class _RouteDistanceCard extends StatefulWidget {
  final ({double pLat, double pLng, double dLat, double dLng})? coords;

  const _RouteDistanceCard({required this.coords});

  @override
  State<_RouteDistanceCard> createState() => _RouteDistanceCardState();
}

class _RouteDistanceCardState extends State<_RouteDistanceCard> {
  Future<AfRouteInfo?>? _route;
  Object? _key;

  void _load() {
    final c = widget.coords;
    if (c == _key) return;
    _key = c;
    _route = c == null ? null : AfPlaces.route(c.pLat, c.pLng, c.dLat, c.dLng);
  }

  @override
  Widget build(BuildContext context) {
    _load();
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          const Icon(Icons.route_outlined, color: AppColors.primaryTeal, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: _route == null
                ? const Text('Distance appears here once the pickup and destination are located.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText))
                : FutureBuilder<AfRouteInfo?>(
                    future: _route,
                    builder: (context, snap) {
                      if (snap.connectionState != ConnectionState.done) {
                        return const Text('Working out the distance…',
                            style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText));
                      }
                      final r = snap.data;
                      if (r == null) {
                        return const Text('Distance will be worked out when the request is sent.',
                            style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText));
                      }
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Distance: ${r.label}',
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
                          if (r.estimated)
                            const Text('Estimated; Operations confirms the road distance.',
                                style: TextStyle(fontSize: 11.5, color: AppColors.secondaryText)),
                        ],
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
