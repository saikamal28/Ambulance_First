import 'package:flutter/material.dart';
import '../data/home_services_data.dart';
import '../data/providers_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../models/service_catalog_models.dart';
import '../state/app_state.dart';
import '../../auth/booking_account_gate.dart';
import '../theme/app_colors.dart';
import '../../shared/af_device_location.dart';
import '../../shared/af_places.dart';
import '../../shared/af_slot_time.dart';
import '../widgets/common_widgets.dart';

class HomeCareBookingFlow extends StatefulWidget {
  const HomeCareBookingFlow({super.key});

  @override
  State<HomeCareBookingFlow> createState() => _HomeCareBookingFlowState();
}

class _HomeCareBookingFlowState extends State<HomeCareBookingFlow> {
  // '1', '2', '3', '4', 'review'
  String _step = '1';
  String _selectedGroupId = '';
  String _selectedCategoryId = '';
  int _selectedDateIndex = 0;
  String _selectedDoctorId = '';
  String _selectedSlot = '';
  int _visitHours = 1;
  bool _careAcknowledged = true;
  bool _authorizedSharing = false;
  String? _sharingError;
  bool _isSubmitting = false;
  String? _detailsError;

  /// The patient and address fields the customer must fill in; nothing is filled in for them.
  List<String> _missingDetails(AppState state) {
    String f(String k) => (state.serviceFormData[k] ?? '').toString().trim();
    final family = f('who_care_for') == 'Family member';
    final age = int.tryParse(f('patient_age'));
    return [
      if (family && f('patient_name').isEmpty) 'patient name',
      if (family && f('patient_relationship').isEmpty) 'relationship',
      if (age == null || age < 0 || age > 120) 'age',
      if (f('patient_gender').isEmpty) 'gender',
      if (f('service_address').isEmpty) 'service address',
    ];
  }

  late final TextEditingController _patientNameCtrl;
  late final TextEditingController _patientAgeCtrl;
  late final TextEditingController _serviceAddressCtrl;
  late final TextEditingController _medicineCtrl;

  final List<AvailableDate> _next7Days = getNext7Days();

  @override
  void initState() {
    super.initState();
    _patientNameCtrl = TextEditingController();
    _patientAgeCtrl = TextEditingController();
    _serviceAddressCtrl = TextEditingController();
    _medicineCtrl = TextEditingController();
  }

  final _pins = AfAddressPins();

  void _serviceAddressTyped(AppState state, String text) {
    double? coord(String key) => double.tryParse('${state.serviceFormData[key] ?? ''}');
    final pin = _pins.afterEdit(
      'service_address',
      text,
      before: '${state.serviceFormData['service_address'] ?? ''}',
      lat: coord('service_address_lat'),
      lng: coord('service_address_lng'),
    );
    state.updateServiceFormData('service_address', text);
    state.updateServiceFormData('service_address_lat', pin?.lat);
    state.updateServiceFormData('service_address_lng', pin?.lng);
    if (pin == null) {
      state.updateServiceFormData('service_address_city', '');
      state.updateServiceFormData('service_address_pincode', '');
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final state = AppScope.of(context);
    final addr = (state.serviceFormData['service_address'] ?? '').toString();
    if (_serviceAddressCtrl.text != addr && addr.isNotEmpty) {
      _serviceAddressCtrl.text = addr;
    }
    if (_selectedCategoryId.isEmpty && (state.serviceFormData['care_category_id'] ?? '').toString().isNotEmpty) {
      final catId = state.serviceFormData['care_category_id'].toString();
      final cat = getHomeServiceCategoryById(catId);
      if (cat != null) {
        _selectedCategoryId = cat.id;
        for (final grp in kHomeCareGroups) {
          if (grp.categoryIds.contains(cat.id)) {
            _selectedGroupId = grp.id;
            break;
          }
        }
        _step = '3';
      }
    }
  }

  @override
  void dispose() {
    _patientNameCtrl.dispose();
    _patientAgeCtrl.dispose();
    _serviceAddressCtrl.dispose();
    _medicineCtrl.dispose();
    super.dispose();
  }

  String _groupDescription(String id) {
    switch (id) {
      case 'doctor':
        return 'Consultations and doctor-led procedures';
      case 'nurse':
        return 'Nursing, injections, ICU support, and maternal care';
      case 'lab':
        return 'Home sample collection and health checks';
      case 'attendant':
        return 'Daily living and patient support';
      case 'dietitian':
        return 'Nutrition and diet consultations';
      case 'equipment_delivery':
        return 'Equipment setup and prescribed medicine delivery';
      default:
        return 'Home healthcare services';
    }
  }

  void _selectGroup(AppState state, HomeCareGroupDef grp) {
    setState(() {
      _selectedGroupId = grp.id;
      _selectedCategoryId = '';
      _selectedDoctorId = '';
      _selectedSlot = '';
      _step = '2';
    });
    state.detachProvider();
    state.updateServiceFormData('provider_group_id', grp.id);
    state.updateServiceFormData('provider_group_name', grp.shortLabel);
    state.updateServiceFormData('care_type', '');
    state.updateServiceFormData('care_category_id', '');
    state.updateServiceFormData('care_schedule_slot', '');
    state.updateServiceFormData('care_schedule_at', '');
  }

  void _selectCategory(AppState state, HomeServiceCategoryDef cat) {
    setState(() {
      _selectedCategoryId = cat.id;
      _step = '3';
    });
    state.setSelectedServiceForDetail(ServiceId.home);
    state.setActiveServiceKind('care');
    state.updateServiceFormData('care_type', cat.name);
    state.updateServiceFormData('care_category_id', cat.id);
    state.updateServiceFormData('care_delivery_type', cat.deliveryType);
    state.updateServiceFormData('responsible_role', cat.responsibleRole);
    state.updateServiceFormData('provider_label', cat.providerLabel);
    state.updateServiceFormData('clinical_oversight', cat.clinicalOversight);
    state.updateServiceFormData('provider_selection', cat.providerSelection);

    if (cat.primaryProvider != 'doctor') {
      state.detachProvider();
      state.updateServiceFormData('provider_assigned_mode', 'direct_routing');
      if ((state.serviceFormData['care_schedule_date'] ?? '').toString().isEmpty) {
        state.updateServiceFormData('care_schedule_date', _next7Days.first.dateLabel);
        state.updateServiceFormData('care_schedule_date_id', _next7Days.first.dateId);
      }
      state.updateServiceFormData('care_schedule_at', '');
      if ((state.serviceFormData['care_schedule_window'] ?? '').toString().isEmpty) {
        state.updateServiceFormData(
          'care_schedule_window',
          cat.primaryProvider == 'lab'
              ? 'Early Morning (6 AM – 9 AM)'
              : 'Morning (8 AM – 12 PM)',
        );
      }
    }
  }

  void _selectDoctorSlot(AppState state, CareProvider doc, String slot, AvailableDate date) {
    setState(() {
      _selectedDoctorId = doc.id;
      _selectedSlot = slot;
    });
    state.attachProvider(doc.id);
    state.updateServiceFormData('provider_assigned_mode', 'specific_clinician');
    state.updateServiceFormData('selected_doctor_id', doc.id);
    state.updateServiceFormData('provider_id', doc.id);
    state.updateServiceFormData('provider_name', doc.name);
    state.updateServiceFormData('provider_role', doc.professionalRole ?? 'Provider');
    state.updateServiceFormData('visit_hours', '$_visitHours');
    state.updateServiceFormData('estimated_fare', doc.fareFor(_visitHours)?.toString() ?? '');
    state.updateServiceFormData('care_schedule_date', date.dateLabel);
    state.updateServiceFormData('care_schedule_date_id', date.dateId);
    state.updateServiceFormData('care_schedule_slot', slot);
    // The label above is for people; the server gets the slot as an ISO time in India time.
    state.updateServiceFormData('care_schedule_at', afSlotIso(date.dateId, slot) ?? '');
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    HomeCareGroupDef? selectedGroup;
    for (final g in kHomeCareGroups) {
      if (g.id == _selectedGroupId) {
        selectedGroup = g;
        break;
      }
    }
    final selectedCat = getHomeServiceCategoryById(_selectedCategoryId);
    // Every Home Care type lists its providers by name and fare; "doctor path" now means a provider was picked.
    final bool isDoctorPath = _selectedDoctorId.isNotEmpty;
    const int totalSteps = 4;

    if (_step == '1') {
      return _buildStep1(context, state, totalSteps);
    }
    if (_step == '2' && selectedGroup != null) {
      return _buildStep2(context, state, selectedGroup, isDoctorPath, totalSteps);
    }
    if (_step == '3' && selectedCat != null) {
      return _buildStep3Doctor(context, state, selectedCat);
    }
    if (_step == '4' && selectedCat != null) {
      return _buildStep4Details(context, state, selectedCat, isDoctorPath, totalSteps);
    }
    if (_step == 'review' && selectedCat != null) {
      return _buildReviewStep(context, state, selectedCat, isDoctorPath);
    }
    return _buildStep1(context, state, totalSteps);
  }

  Widget _buildStep1(BuildContext context, AppState state, int totalSteps) {
    return Column(
      children: [
        StepHeader(
          currentStep: 1,
          totalSteps: totalSteps,
          eyebrow: 'HOME CARE',
          title: 'Choose provider type',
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
                  const Text(
                    'PROVIDER TYPES (6)',
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.secondaryText,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 10),
                  for (final grp in kHomeCareGroups)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: InkWell(
                        onTap: () => _selectGroup(state, grp),
                        borderRadius: BorderRadius.circular(18),
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: AppColors.cardBorder),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 44,
                                height: 44,
                                decoration: BoxDecoration(
                                  color: AppColors.primaryTealLight,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Icon(mapAppIcon(grp.icon),
                                    size: 22, color: AppColors.primaryTeal),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Flexible(
                                          child: Text(
                                            grp.shortLabel,
                                            style: const TextStyle(
                                              fontSize: 15,
                                              fontWeight: FontWeight.w700,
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
                                            '${grp.categoryIds.length} ${grp.categoryIds.length == 1 ? "service" : "services"}',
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
                                      _groupDescription(grp.id),
                                      style: const TextStyle(
                                          fontSize: 12, color: AppColors.secondaryText),
                                    ),
                                    const Divider(height: 16, color: AppColors.cardBorder),
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          grp.id == 'doctor'
                                              ? 'Customer selects verified doctor'
                                              : 'Compare names and fares, then book',
                                          style: const TextStyle(
                                              fontSize: 11.5, color: AppColors.secondaryText),
                                        ),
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

  Widget _buildStep2(
    BuildContext context,
    AppState state,
    HomeCareGroupDef grp,
    bool isDoctorPath,
    int totalSteps,
  ) {
    final matching =
        kHomeServicesCategories.where((c) => grp.categoryIds.contains(c.id)).toList();

    return Column(
      children: [
        StepHeader(
          currentStep: 2,
          totalSteps: totalSteps,
          eyebrow: 'SELECT SERVICE',
          title: '${grp.shortLabel} Services',
          onBack: () => setState(() => _step = '1'),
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
                  for (final cat in matching)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: InkWell(
                        onTap: () => _selectCategory(state, cat),
                        borderRadius: BorderRadius.circular(18),
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: _selectedCategoryId == cat.id
                                  ? AppColors.primaryTeal
                                  : AppColors.cardBorder,
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    width: 40,
                                    height: 40,
                                    decoration: BoxDecoration(
                                      color: AppColors.primaryTealLight,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Icon(mapAppIcon(cat.icon),
                                        size: 20, color: AppColors.primaryTeal),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          cat.name,
                                          style: const TextStyle(
                                              fontSize: 14.5, fontWeight: FontWeight.w700),
                                        ),
                                        const SizedBox(height: 3),
                                        Text(
                                          cat.tagline,
                                          style: const TextStyle(
                                              fontSize: 12, color: AppColors.secondaryText),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: [
                                  _tag(cat.providerLabel, AppColors.backgroundLight,
                                      AppColors.primaryDark),
                                  if (cat.clinicalOversight != null)
                                    _tag(cat.clinicalOversight!, AppColors.warningLight,
                                        AppColors.warningAmber),
                                  if (cat.prescriptionRequired)
                                    _tag('Prescription required', AppColors.ambulanceLightRed,
                                        AppColors.ambulanceCrimson),
                                ],
                              ),
                              const Divider(height: 18, color: AppColors.cardBorder),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Text(
                                      cat.turnaroundEstimate,
                                      style: const TextStyle(
                                          fontSize: 11.5, color: AppColors.secondaryText),
                                    ),
                                  ),
                                  Text(
                                    'Choose provider ›',
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primaryTeal,
                                    ),
                                  ),
                                ],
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

  /// Providers of this service's type (any of the six Home Care types) who can visit on the date, cheapest first.
  List<CareProvider> _providersFor(AppState state, HomeServiceCategoryDef cat, AvailableDate date) {
    final list = kAllProviders.where((p) {
      if (!p.verified || !p.homeVisits || p.homeVisitSlots == null) return false;
      if (p.city.isNotEmpty && p.city.toLowerCase() != state.selectedCity.toLowerCase()) return false;
      if (!p.homeServiceCategories.contains(cat.id)) return false;
      return getDoctorSlotsForDate(p, date.dayIndex, dateId: date.dateId).isNotEmpty;
    }).toList()
      ..sort((a, b) {
        final fa = a.fareFor(_visitHours) ?? 1 << 30;
        final fb = b.fareFor(_visitHours) ?? 1 << 30;
        if (fa != fb) return fa.compareTo(fb);
        final sA = getDoctorSlotsForDate(a, date.dayIndex, dateId: date.dateId);
        final sB = getDoctorSlotsForDate(b, date.dayIndex, dateId: date.dateId);
        return parseSlotToMinutes(sA.first).compareTo(parseSlotToMinutes(sB.first));
      });
    return list;
  }

  String _groupLabel(HomeServiceCategoryDef cat) {
    for (final g in kHomeCareGroups) {
      if (g.id == cat.primaryProvider || g.categoryIds.contains(cat.id)) return g.shortLabel;
    }
    return 'Provider';
  }

  void _setHours(AppState state, int hours) {
    setState(() => _visitHours = hours);
    state.updateServiceFormData('visit_hours', '$hours');
    final picked = getProviderById(_selectedDoctorId);
    state.updateServiceFormData('estimated_fare', picked?.fareFor(hours)?.toString() ?? '');
  }

  /// No one of this type is free on the date: the request goes to any eligible provider (direct routing).
  void _sendToAnyProvider(AppState state, HomeServiceCategoryDef cat) {
    setState(() {
      _selectedDoctorId = '';
      _selectedSlot = '';
      _step = '4';
    });
    state.detachProvider();
    state.updateServiceFormData('provider_assigned_mode', 'direct_routing');
    state.updateServiceFormData('selected_doctor_id', '');
    state.updateServiceFormData('provider_id', '');
    state.updateServiceFormData('provider_name', '');
    state.updateServiceFormData('estimated_fare', '');
    state.updateServiceFormData('care_schedule_slot', '');
    state.updateServiceFormData('care_schedule_at', '');
  }

  Widget _buildStep3Doctor(
    BuildContext context,
    AppState state,
    HomeServiceCategoryDef cat,
  ) {
    final selectedDate = _next7Days[_selectedDateIndex];
    final availableDoctors = _providersFor(state, cat, selectedDate);
    final label = _groupLabel(cat);
    final isDoctor = cat.primaryProvider == 'doctor';
    final hourChoices = isDoctor || cat.primaryProvider == 'lab' || cat.primaryProvider == 'equipment_delivery'
        ? const [1, 2, 3]
        : const [1, 2, 3, 4, 6, 8, 12];

    return Column(
      children: [
        StepHeader(
          currentStep: 3,
          totalSteps: 4,
          eyebrow: '${label.toUpperCase()} & TIME',
          title: 'Choose who visits',
          onBack: () => setState(() => _step = '2'),
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                24 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // 7-day selector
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
                          'Select preferred visit date',
                          style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 10),
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              for (int i = 0; i < _next7Days.length; i++) ...[
                                InkWell(
                                  onTap: () => setState(() {
                                    _selectedDateIndex = i;
                                    _selectedSlot = '';
                                  }),
                                  borderRadius: BorderRadius.circular(14),
                                  child: Container(
                                    padding:
                                        const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                    decoration: BoxDecoration(
                                      color: _selectedDateIndex == i
                                          ? AppColors.primaryTeal
                                          : AppColors.surfaceSlate,
                                      borderRadius: BorderRadius.circular(14),
                                      border: Border.all(
                                        color: _selectedDateIndex == i
                                            ? AppColors.primaryTeal
                                            : AppColors.cardBorder,
                                      ),
                                    ),
                                    child: Column(
                                      children: [
                                        Text(
                                          _next7Days[i].dayName,
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w700,
                                            color: _selectedDateIndex == i
                                                ? Colors.white
                                                : AppColors.secondaryText,
                                          ),
                                        ),
                                        Text(
                                          _next7Days[i].dateLabel,
                                          style: TextStyle(
                                            fontSize: 10.5,
                                            color: _selectedDateIndex == i
                                                ? AppColors.primaryTealLight
                                                : AppColors.mutedText,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'How long do you need the visit?',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final h in hourChoices)
                        ChoiceChip(
                          key: ValueKey('hours-$h'),
                          label: Text(h == 1 ? '1 hour' : '$h hours'),
                          selected: _visitHours == h,
                          selectedColor: AppColors.primaryTeal,
                          labelStyle: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: _visitHours == h ? Colors.white : AppColors.primaryDark,
                          ),
                          onSelected: (_) => _setHours(state, h),
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'AVAILABLE ${label.toUpperCase()} (${availableDoctors.length}) · LOWEST FARE FIRST',
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.primaryDark,
                      letterSpacing: 0.4,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Fares are estimates set by each provider: first hour, then each extra hour.',
                    style: TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                  ),
                  const SizedBox(height: 10),
                  if (availableDoctors.isEmpty) ...[
                    EmptyStateCard(
                      title: 'No $label available on this date',
                      description: isDoctor
                          ? 'Please select another day from the date selector above.'
                          : 'Pick another day, or send the request to any available $label and the first one to accept will visit.',
                      icon: Icons.event_busy_outlined,
                    ),
                    if (!isDoctor) ...[
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed: () => _sendToAnyProvider(state, cat),
                        child: Text('Send to any available $label'),
                      ),
                    ],
                  ] else
                    for (final doc in availableDoctors) ...[
                      _buildDoctorSlotCard(state, doc, selectedDate),
                      const SizedBox(height: 12),
                    ],
                ],
              ),
            ),
          ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 14 + MediaQuery.of(context).padding.bottom),
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: AppColors.cardBorder)),
          ),
          child: PrimaryButton(
            label: 'Continue to Booking Details',
            trailingIcon: Icons.arrow_forward,
            onPressed: (_selectedDoctorId.isNotEmpty && _selectedSlot.isNotEmpty)
                ? () => setState(() => _step = '4')
                : null,
          ),
        ),
      ],
    );
  }

  Widget _buildDoctorSlotCard(
    AppState state,
    CareProvider doc,
    AvailableDate selectedDate,
  ) {
    final slots = getDoctorSlotsForDate(doc, selectedDate.dayIndex, dateId: selectedDate.dateId);
    final bool isDocSelected = _selectedDoctorId == doc.id;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isDocSelected ? AppColors.primaryTealLight.withAlpha(55) : Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: isDocSelected ? AppColors.primaryTeal : AppColors.cardBorder,
          width: isDocSelected ? 1.6 : 1.0,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.primaryTealLight,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Text(
                  doc.initials,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryTeal,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Flexible(
                          child: Text(
                            doc.name,
                            style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w700),
                          ),
                        ),
                        if (doc.rating != null)
                          Row(
                            children: [
                              const Icon(Icons.star, size: 13, color: AppColors.goldUnread),
                              const SizedBox(width: 2),
                              Text('${doc.rating}',
                                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                            ],
                          ),
                      ],
                    ),
                    Text(
                      doc.professionalRole ?? doc.qualificationOrType,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primaryTeal,
                      ),
                    ),
                    Text(
                      [
                        doc.qualificationOrType,
                        if (doc.experienceYears != null) '${doc.experienceYears}+ yrs',
                        if (doc.area.isNotEmpty) doc.area,
                      ].join(' • '),
                      style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                    ),
                    if (doc.visitFee != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        'Est. ₹${doc.fareFor(_visitHours)} for ${_visitHours == 1 ? '1 hour' : '$_visitHours hours'}',
                        key: ValueKey('fare-${doc.id}'),
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.primaryDark),
                      ),
                      Text(
                        '₹${doc.visitFee} first hour · ₹${doc.fareFor(2)! - doc.visitFee!} each extra hour',
                        style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const Divider(height: 18, color: AppColors.cardBorder),
          const Text(
            'Select time slot:',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final slot in slots)
                ChoiceChip(
                  label: Text(slot),
                  selected: isDocSelected && _selectedSlot == slot,
                  selectedColor: AppColors.primaryTeal,
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: (isDocSelected && _selectedSlot == slot)
                        ? Colors.white
                        : AppColors.primaryDark,
                  ),
                  onSelected: (_) => _selectDoctorSlot(state, doc, slot, selectedDate),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildStep4Details(
    BuildContext context,
    AppState state,
    HomeServiceCategoryDef cat,
    bool isDoctorPath,
    int totalSteps,
  ) {
    final String whoCareFor = (state.serviceFormData['who_care_for'] ?? 'Myself').toString();
    final bool isFamily = whoCareFor == 'Family member';
    final String mobility = (state.serviceFormData['patient_mobility'] ?? 'Walks independently').toString();
    final String schedWindow =
        (state.serviceFormData['care_schedule_window'] ?? 'Morning (8 AM – 12 PM)').toString();

    return Column(
      children: [
        StepHeader(
          currentStep: totalSteps,
          totalSteps: totalSteps,
          eyebrow: isDoctorPath ? 'BOOKING DETAILS' : 'DETAILS & SCHEDULE',
          title: isDoctorPath ? 'Enter booking details' : 'Enter basic details & schedule',
          onBack: () => setState(() => _step = '3'),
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
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(cat.name,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        Text('Role: ${cat.providerLabel}',
                            style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                        if (!isDoctorPath) ...[
                          const SizedBox(height: 10),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: AppColors.primaryTealLight.withAlpha(110),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Text(
                              'Your request will be routed directly to eligible staff for your selected service and time.',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryTeal,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  const Text('Care is for *',
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final who in ['Myself', 'Family member'])
                        ChoiceChip(
                          label: Text(who),
                          selected: whoCareFor == who,
                          onSelected: (_) =>
                              state.updateServiceFormData('who_care_for', who),
                        ),
                    ],
                  ),
                  if (isFamily) ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: _patientNameCtrl,
                      onChanged: (v) => state.updateServiceFormData('patient_name', v),
                      decoration: const InputDecoration(labelText: 'Patient Full Name *'),
                    ),
                    const SizedBox(height: 12),
                    const Text('Relationship to you *',
                        style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      children: [
                        for (final r in ['Parent', 'Spouse', 'Child', 'Sibling', 'Grandparent', 'Other'])
                          ChoiceChip(
                            label: Text(r),
                            selected: state.serviceFormData['patient_relationship'] == r,
                            onSelected: (_) => state.updateServiceFormData('patient_relationship', r),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 10),
                  TextField(
                    controller: _patientAgeCtrl,
                    keyboardType: TextInputType.number,
                    onChanged: (v) => state.updateServiceFormData('patient_age', v),
                    decoration: InputDecoration(labelText: isFamily ? 'Patient Age *' : 'Your Age *'),
                  ),
                  const SizedBox(height: 12),
                  Text(isFamily ? 'Patient Gender *' : 'Your Gender *',
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final g in ['Male', 'Female', 'Other'])
                        ChoiceChip(
                          label: Text(g),
                          selected: state.serviceFormData['patient_gender'] == g,
                          onSelected: (_) => state.updateServiceFormData('patient_gender', g),
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  const Text('Full Service Address *',
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: SizedBox(
                          height: 44,
                          child: OutlinedButton.icon(
                            onPressed: () async {
                              final loc = await afCurrentLocation();
                              if (loc == null) {
                                state.showToast(lastLocationError ?? 'Could not read your location.');
                                return;
                              }
                              final found = await AfPlaces.reverse(loc.lat, loc.lng);
                              if (!mounted) return;
                              final text = found?.address ?? loc.text;
                              _serviceAddressCtrl.text = text;
                              state.updateServiceFormData('service_address', text);
                              state.updateServiceFormData('service_address_lat', loc.lat);
                              state.updateServiceFormData('service_address_lng', loc.lng);
                              state.updateServiceFormData('service_address_city', found?.city ?? '');
                              state.updateServiceFormData('service_address_pincode', found?.pincode ?? '');
                              state.showToast('Location set. Please add the house or flat number.');
                            },
                            icon: const Icon(Icons.near_me_outlined,
                                size: 15, color: AppColors.primaryTeal),
                            label: const Text('Use my location',
                                style: TextStyle(fontSize: 12, color: AppColors.primaryTeal)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: SizedBox(
                          height: 44,
                          child: OutlinedButton.icon(
                            onPressed: () {
                              state.setMapTargetField('service_address');
                              state.navigateTo(AppScreen.wizardMapPicker);
                            },
                            icon: const Icon(Icons.location_on_outlined,
                                size: 15, color: AppColors.primaryTeal),
                            label: const Text('Locate on map',
                                style: TextStyle(fontSize: 12, color: AppColors.primaryDark)),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _serviceAddressCtrl,
                    maxLines: 2,
                    onChanged: (v) => _serviceAddressTyped(state, v),
                    decoration: const InputDecoration(
                      hintText: 'House/flat, building, street, locality',
                    ),
                  ),
                  const SizedBox(height: 14),

                  const Text('Patient Mobility',
                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final m in [
                        'Walks independently',
                        'Needs support / wheelchair',
                        'Bedridden',
                      ])
                        ChoiceChip(
                          label: Text(m),
                          selected: mobility == m,
                          onSelected: (_) =>
                              state.updateServiceFormData('patient_mobility', m),
                        ),
                    ],
                  ),

                  if (cat.prescriptionRequired) ...[
                    const SizedBox(height: 14),
                    TextField(
                      controller: _medicineCtrl,
                      onChanged: (v) =>
                          state.updateServiceFormData('injection_medicine_name', v),
                      decoration: const InputDecoration(
                        labelText: 'Prescribed medicine / IV details *',
                      ),
                    ),
                  ],

                  if (!isDoctorPath) ...[
                    const SizedBox(height: 14),
                    const Text('Preferred Visit Time Window',
                        style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final w in [
                          'Early Morning (6 AM – 9 AM)',
                          'Morning (8 AM – 12 PM)',
                          'Afternoon (12 PM – 4 PM)',
                          'Evening (4 PM – 8 PM)',
                        ])
                          ChoiceChip(
                            label: Text(w, style: const TextStyle(fontSize: 12)),
                            selected: schedWindow == w,
                            onSelected: (_) =>
                                state.updateServiceFormData('care_schedule_window', w),
                          ),
                      ],
                    ),
                  ],

                  const SizedBox(height: 20),
                  if (_detailsError != null) ...[
                    Text(_detailsError!,
                        style: const TextStyle(fontSize: 12.5, color: Colors.red, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 10),
                  ],
                  PrimaryButton(
                    label: 'Review Care Request',
                    onPressed: () {
                      final missing = _missingDetails(state);
                      setState(() {
                        _detailsError = missing.isEmpty ? null : 'Please enter: ${missing.join(', ')}.';
                        if (missing.isEmpty) _step = 'review';
                      });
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

  Widget _buildReviewStep(
    BuildContext context,
    AppState state,
    HomeServiceCategoryDef cat,
    bool isDoctorPath,
  ) {
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Review care request',
          subtitle: 'FINAL CONFIRMATION',
          onBack: () => setState(() => _step = '4'),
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
                        Text(cat.name,
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 6),
                        if (isDoctorPath && _selectedSlot.isNotEmpty)
                          Text(
                            '${state.serviceFormData["provider_role"] ?? "Provider"}: ${state.serviceFormData["provider_name"] ?? ""} • $_selectedSlot'
                            '${(state.serviceFormData["estimated_fare"] ?? "").toString().isNotEmpty ? " • Est. ₹${state.serviceFormData["estimated_fare"]} for ${state.serviceFormData["visit_hours"]} hr" : ""}',
                            style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryTeal),
                          ),
                        Text(
                          'Address: ${state.serviceFormData["service_address"] ?? ""}',
                          style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  CheckboxListTile(
                    value: _careAcknowledged,
                    activeColor: AppColors.primaryTeal,
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    onChanged: (v) => setState(() => _careAcknowledged = v ?? false),
                    title: const Text(
                      'I understand this is a request for a clinical home care assessment.',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                  CheckboxListTile(
                    value: _authorizedSharing,
                    activeColor: AppColors.primaryTeal,
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    onChanged: (v) => setState(() {
                      _authorizedSharing = v ?? false;
                      _sharingError = null;
                    }),
                    title: const Text(
                      'I authorize sharing the minimum booking details with the selected provider.',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                    ),
                  ),
                  if (_sharingError != null)
                    Text(
                      _sharingError!,
                      style: const TextStyle(fontSize: 12, color: AppColors.ambulanceCrimson),
                    ),
                  const SizedBox(height: 16),
                  PrimaryButton(
                    label: 'Submit Home Care Request',
                    loading: _isSubmitting,
                    onPressed: () async {
                      if (!_careAcknowledged) {
                        state.showToast(
                            'Please confirm that you understand this is a request for a care assessment.');
                        return;
                      }
                      if (!_authorizedSharing) {
                        setState(() {
                          _sharingError =
                              'Please authorize sharing the minimum booking details with your provider.';
                        });
                        return;
                      }
                      if (!await ensureCustomerAccount(context, state) || !mounted) return;
                      setState(() => _isSubmitting = true);
                      await state.locateTypedAddresses();
                      final sent = await state.submitCareRequest();
                      if (!mounted) return;
                      setState(() => _isSubmitting = false);
                      if (sent) state.navigateTo(AppScreen.careSubmitted);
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

  Widget _tag(String label, Color bg, Color fg) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Text(
        label,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }
}
