import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../auth/af_accounts.dart';
import '../../auth/af_session.dart';
import '../data/providers_data.dart';
import '../data/rehab_data.dart';
import '../data/catalogue_loader.dart';
import '../data/contacts_data.dart';
import '../data/service_catalog_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';
import '../../shared/af_places.dart';
import '../../shared/af_bus.dart';
import '../../shared/af_contract.dart';
import '../../shared/af_slot_time.dart';
import 'customer_bus_adapter.dart';

class AppState extends ChangeNotifier {
  MainTab _activeTab = MainTab.home;
  AppScreen _currentScreen = AppScreen.main;
  final List<AppScreen> _screenStack = [];

  // Everything below starts empty and is filled from the API after sign-in (see loadFromServer).
  List<BookingData> _bookings = [];
  /// The server's copy each booking in [_bookings] was made from.
  final Map<String, String> _shown = {};
  BookingData _booking = kNoBooking;
  List<AppNotification> _notifications = [];
  WizardDraft _wizardDraft = const WizardDraft();

  ServiceId _selectedServiceForDetail = ServiceId.road;
  String _activeServiceKind = 'transport'; // 'transport' | 'care' | 'inquiry'

  String? _selectedProviderId;
  ProviderCategory _selectedProviderCategory = ProviderCategory.all;

  List<QuoteData> _quotes = [];
  String? _selectedQuoteId;

  List<InvoiceData> _invoices = [];
  String? _selectedInvoiceId;

  List<PaymentTransaction> _transactions = [];
  String? _selectedTransactionId;

  List<SupportCase> _supportCases = [];
  String? _selectedCaseId;

  List<SavedLocation> _savedLocations = [];
  List<SavedPatient> _savedPatients = [];
  List<EmergencyContact> _emergencyContacts = [];

  // User profile details
  String userName = '';
  String userMobile = '';
  String userEmail = '';
  bool isGuestUser = false;

  /// Canonical customer id (CUS-xxxx) set by the shared sign-in. Bookings on
  /// the shared bus are filtered by it.
  String customerId = '';
  bool _busAttached = false;

  InquiryDraft _inquiryDraft = const InquiryDraft();
  String _inquirySubmittedRef = '';
  String _careSubmittedRef = '';

  Map<String, dynamic> _serviceFormData = {};

  String _selectedCity = 'Hyderabad';
  String? _selectedRehabCenterId;
  String? _toastMessage;
  Timer? _toastTimer;

  // Preferences (U13)
  bool _highContrast = false;
  bool _largeText = false;
  bool _reduceMotion = false;
  bool _showTabLabels = true;
  bool _pushAlerts = true;

  // Offline status (user-controlled / graceful banner support)
  bool _isOffline = false;

  // Map picker targeting (U11)
  String _mapTargetField = 'pickup_address';

  // Trip completion & feedback session state (Phase 3)
  final Map<String, bool> _completedShownMap = {};
  final Map<String, bool> _feedbackPromptDismissedMap = {};
  final Map<String, bool> _feedbackSubmittedMap = {};

  // Active selected payment info for payment flow
  String selectedPaymentMethod = 'upi';

  // Getters
  MainTab get activeTab => _activeTab;
  AppScreen get currentScreen => _currentScreen;
  List<AppScreen> get screenStack => List.unmodifiable(_screenStack);
  BookingData get booking => _booking;
  List<BookingData> get bookings => List.unmodifiable(_bookings);
  List<AppNotification> get notifications => List.unmodifiable(_notifications);
  int get unreadNotificationCount => _notifications.where((n) => !n.read).length;
  WizardDraft get wizardDraft => _wizardDraft;
  bool get isTabBarVisible => !kScreensHidingTabBar.contains(_currentScreen);
  ServiceId get selectedServiceForDetail => _selectedServiceForDetail;
  String get activeServiceKind => _activeServiceKind;
  String? get selectedProviderId => _selectedProviderId;
  ProviderCategory get selectedProviderCategory => _selectedProviderCategory;
  List<QuoteData> get quotes => List.unmodifiable(_quotes);
  String? get selectedQuoteId => _selectedQuoteId;
  List<InvoiceData> get invoices => List.unmodifiable(_invoices);
  String? get selectedInvoiceId => _selectedInvoiceId;
  List<PaymentTransaction> get transactions => List.unmodifiable(_transactions);
  String? get selectedTransactionId => _selectedTransactionId;
  List<SupportCase> get supportCases => List.unmodifiable(_supportCases);
  String? get selectedCaseId => _selectedCaseId;
  List<SavedLocation> get savedLocations => List.unmodifiable(_savedLocations);
  List<SavedPatient> get savedPatients => List.unmodifiable(_savedPatients);
  List<EmergencyContact> get emergencyContacts => List.unmodifiable(_emergencyContacts);
  InquiryDraft get inquiryDraft => _inquiryDraft;
  String get inquirySubmittedRef => _inquirySubmittedRef;
  String get careSubmittedRef => _careSubmittedRef;
  Map<String, dynamic> get serviceFormData => Map.unmodifiable(_serviceFormData);
  String get selectedCity => _selectedCity;
  String? get selectedRehabCenterId => _selectedRehabCenterId;
  String? get toastMessage => _toastMessage;
  bool get highContrast => _highContrast;
  bool get largeText => _largeText;
  bool get reduceMotion => _reduceMotion;
  bool get showTabLabels => _showTabLabels;
  bool get pushAlerts => _pushAlerts;
  bool get isOffline => _isOffline;
  String get mapTargetField => _mapTargetField;
  Map<String, bool> get completedShownMap => Map.unmodifiable(_completedShownMap);
  Map<String, bool> get feedbackPromptDismissedMap => Map.unmodifiable(_feedbackPromptDismissedMap);
  Map<String, bool> get feedbackSubmittedMap => Map.unmodifiable(_feedbackSubmittedMap);

  // Navigation
  void setTab(MainTab tab) {
    _activeTab = tab;
    _currentScreen = AppScreen.main;
    _screenStack.clear();
    _pickHomeBooking();
    notifyListeners();
  }

  void navigateTo(AppScreen screen) {
    if (_currentScreen == screen) return;
    _screenStack.add(_currentScreen);
    _currentScreen = screen;
    notifyListeners();
  }

  void goBack() {
    if (_screenStack.isNotEmpty) {
      _currentScreen = _screenStack.removeLast();
    } else {
      _currentScreen = AppScreen.main;
    }
    _pickHomeBooking();
    notifyListeners();
  }

  bool get canGoBack => _screenStack.isNotEmpty || _currentScreen != AppScreen.main;

  // Services / Coming Soon Guard
  bool isServiceComingSoon(ServiceId id) {
    return id == ServiceId.air || id == ServiceId.train || id == ServiceId.pediatric;
  }

  bool startBookingForService(ServiceId id) {
    if (isServiceComingSoon(id)) {
      return false; // Caller shows coming-soon dialog; wizard never opens for comingSoon services
    }
    detachProvider();
    _selectedServiceForDetail = id;
    if (id == ServiceId.home) {
      _activeServiceKind = 'care';
      navigateTo(AppScreen.homeServiceRequest);
    } else if (id == ServiceId.rehab) {
      _activeServiceKind = 'care';
      navigateTo(AppScreen.rehabCentres);
    } else {
      _activeServiceKind = 'transport';
      _wizardDraft = _wizardDraft.copyWith(serviceType: id);
      navigateTo(AppScreen.wizardStep1);
    }
    return true;
  }

  void setSelectedServiceForDetail(ServiceId serviceId) {
    _selectedServiceForDetail = serviceId;
    notifyListeners();
  }

  void setActiveServiceKind(String kind) {
    _activeServiceKind = kind;
    notifyListeners();
  }

  // City & Preferences
  void setSelectedCity(String city) {
    _selectedCity = city;
    notifyListeners();
  }

  void setHighContrast(bool value) => _setPreference('highContrast', value);
  void setLargeText(bool value) => _setPreference('largeText', value);
  void setReduceMotion(bool value) => _setPreference('reduceMotion', value);
  void setShowTabLabels(bool value) => _setPreference('showTabLabels', value);
  Future<bool> setPushAlerts(bool value) => _setPreference('pushAlerts', value);

  void _applyPreference(String name, bool value) {
    switch (name) {
      case 'highContrast':
        _highContrast = value;
      case 'largeText':
        _largeText = value;
      case 'reduceMotion':
        _reduceMotion = value;
      case 'showTabLabels':
        _showTabLabels = value;
      case 'pushAlerts':
        _pushAlerts = value;
    }
  }

  /// Changes at once on screen, is stored with the account, and goes back when the server refuses it.
  /// A guest's choice lasts until the app is closed.
  Future<bool> _setPreference(String name, bool value) async {
    _applyPreference(name, value);
    notifyListeners();
    if (!_canSync) return true;
    try {
      await AfAppData.savePreference(name, value);
      return true;
    } on AfApiException catch (e) {
      _applyPreference(name, !value);
      notifyListeners();
      showToast(e.message);
      return false;
    }
  }

  void setIsOffline(bool value) {
    _isOffline = value;
    notifyListeners();
  }

  // Toast
  void showToast(String msg) {
    _toastTimer?.cancel();
    _toastMessage = msg;
    notifyListeners();
    _toastTimer = Timer(const Duration(milliseconds: 3500), () {
      if (_toastMessage == msg) {
        _toastMessage = null;
        notifyListeners();
      }
    });
  }

  void clearToast() {
    _toastTimer?.cancel();
    _toastMessage = null;
    notifyListeners();
  }

  // Map Targeting
  void setMapTargetField(String fieldId) {
    _mapTargetField = fieldId;
    notifyListeners();
  }

  void handleSelectMapAddress(String address, {double? lat, double? lng, String? city, String? pincode}) {
    updateServiceFormData(_mapTargetField, address);
    updateServiceFormData('${_mapTargetField}_lat', lat);
    updateServiceFormData('${_mapTargetField}_lng', lng);
    if (city != null && city.isNotEmpty) updateServiceFormData('${_mapTargetField}_city', city);
    if (pincode != null && pincode.isNotEmpty) updateServiceFormData('${_mapTargetField}_pincode', pincode);
    if (_mapTargetField == 'pickup_address' || _mapTargetField == 'pickup') {
      updateWizardDraft(pickupAddress: address);
    } else if (_mapTargetField == 'destination_address' || _mapTargetField == 'destination') {
      updateWizardDraft(destinationAddress: address);
    }
  }

  String? _filled(String key) {
    final v = (_serviceFormData[key] ?? '').toString().trim();
    return v.isEmpty ? null : v;
  }

  double? _coord(String key) {
    final v = _serviceFormData[key];
    return v is num ? v.toDouble() : double.tryParse('${v ?? ''}');
  }

  /// Pickup and destination coordinates from the booking form, when both were located on the map.
  ({double pLat, double pLng, double dLat, double dLng})? get wizardRouteCoords {
    final pLat = _coord('pickup_address_lat'), pLng = _coord('pickup_address_lng');
    final dLat = _coord('destination_address_lat'), dLng = _coord('destination_address_lng');
    if (pLat == null || pLng == null || dLat == null || dLng == null) return null;
    return (pLat: pLat, pLng: pLng, dLat: dLat, dLng: dLng);
  }

  /// Addresses typed but not picked from the list: take the best match so the distance can be worked out.
  Future<void> locateTypedAddresses() async {
    for (final field in const ['pickup_address', 'destination_address', 'service_address']) {
      final text = (_serviceFormData[field] ?? '').toString().trim();
      if (text.isEmpty || _coord('${field}_lat') != null) continue;
      final hit = await AfPlaces.best(text);
      if (hit == null) continue;
      updateServiceFormData('${field}_lat', hit.lat);
      updateServiceFormData('${field}_lng', hit.lng);
      if (hit.city.isNotEmpty) updateServiceFormData('${field}_city', hit.city);
      if (hit.pincode.isNotEmpty && (_serviceFormData['${field}_pincode'] ?? '').toString().isEmpty) {
        updateServiceFormData('${field}_pincode', hit.pincode);
      }
    }
  }

  // Form Data & Drafts
  void updateServiceFormData(String fieldId, dynamic value) {
    _serviceFormData = Map<String, dynamic>.from(_serviceFormData)..[fieldId] = value;
    notifyListeners();
  }

  void resetServiceFormData() {
    _serviceFormData = {};
    notifyListeners();
  }

  void updateWizardDraft({
    ServiceId? serviceType,
    CapabilityRequested? capabilityRequested,
    bool? oxygenThroughout,
    OxygenMethod? oxygenMethod,
    String? selectedCapability,
    bool? isUrgent,
    String? plannedDate,
    String? plannedTime,
    String? patientName,
    String? patientAge,
    String? patientGender,
    String? patientRelationship,
    String? patientMedicalNeeds,
    String? emergencyContact,
    String? pickupAddress,
    String? pickupCity,
    String? pickupPincode,
    String? pickupLandmark,
    String? destinationAddress,
    String? destinationCity,
    String? destinationPincode,
    String? destinationLandmark,
    bool? acknowledgedReviewOnly,
  }) {
    _wizardDraft = _wizardDraft.copyWith(
      serviceType: serviceType,
      capabilityRequested: capabilityRequested,
      oxygenThroughout: oxygenThroughout,
      oxygenMethod: oxygenMethod,
      selectedCapability: selectedCapability,
      isUrgent: isUrgent,
      plannedDate: plannedDate,
      plannedTime: plannedTime,
      patientName: patientName,
      patientAge: patientAge,
      patientGender: patientGender,
      patientRelationship: patientRelationship,
      patientMedicalNeeds: patientMedicalNeeds,
      emergencyContact: emergencyContact,
      pickupAddress: pickupAddress,
      pickupCity: pickupCity,
      pickupPincode: pickupPincode,
      pickupLandmark: pickupLandmark,
      destinationAddress: destinationAddress,
      destinationCity: destinationCity,
      destinationPincode: destinationPincode,
      destinationLandmark: destinationLandmark,
      acknowledgedReviewOnly: acknowledgedReviewOnly,
    );
    notifyListeners();
  }

  void resetWizardDraft() {
    _wizardDraft = const WizardDraft();
    notifyListeners();
  }

  void updateInquiryDraft({
    String? name,
    String? mobile,
    String? message,
    String? preferredTime,
  }) {
    _inquiryDraft = _inquiryDraft.copyWith(
      name: name,
      mobile: mobile,
      message: message,
      preferredTime: preferredTime,
    );
    notifyListeners();
  }

  /// Home shows the current booking. When there is none yet (the list has just loaded) or it has left the
  /// list, use the newest booking still in progress, else the newest one. Other screens keep what they opened.
  bool _pickHomeBooking() {
    if (_booking.id.isNotEmpty && _currentScreen != AppScreen.main) return false;
    if (_bookings.any((b) => b.id == _booking.id)) return false;
    final next = _bookings
            .where((b) => b.status != BookingStatus.completed && b.status != BookingStatus.cancelled)
            .firstOrNull ??
        _bookings.firstOrNull ??
        kNoBooking;
    if (next.id == _booking.id) return false;
    _booking = next;
    return true;
  }

  // Selections
  void selectBooking(String id) {
    for (final b in _bookings) {
      if (b.id == id) {
        _booking = b;
        notifyListeners();
        return;
      }
    }
  }

  void setSelectedQuoteId(String? id) {
    _selectedQuoteId = id;
    _focusQuotedBooking();
    notifyListeners();
  }

  /// The quote the Quote screen shows: the one picked, else the current booking's latest, else the first.
  QuoteData? get shownQuote {
    for (final q in _quotes) {
      if (q.id == _selectedQuoteId) return q;
    }
    for (final q in _quotes) {
      if (q.bookingRef == _booking.reference && q.status == 'pending') return q;
    }
    for (final q in _quotes) {
      if (q.bookingRef == _booking.reference) return q;
    }
    return _quotes.isNotEmpty ? _quotes.first : null;
  }

  bool _quotedBookingReady() {
    final q = shownQuote;
    if (q != null && q.bookingRef == _booking.reference && _booking.reference.isNotEmpty) return true;
    showToast('This booking is still loading. Please wait a moment and try again.');
    return false;
  }

  /// Makes the booking behind the shown quote the current booking, so accepting or declining
  /// the quote changes that booking and the detail page shows it.
  void _focusQuotedBooking() {
    final q = shownQuote;
    if (q == null || q.bookingRef == _booking.reference) return;
    for (final b in _bookings) {
      if (b.reference == q.bookingRef) {
        _booking = b;
        return;
      }
    }
  }

  void setSelectedInvoiceId(String? id) {
    _selectedInvoiceId = id;
    notifyListeners();
  }

  void setSelectedTransactionId(String? id) {
    _selectedTransactionId = id;
    notifyListeners();
  }

  void setSelectedCaseId(String? id) {
    _selectedCaseId = id;
    notifyListeners();
  }

  void setSelectedRehabCenterId(String? id) {
    _selectedRehabCenterId = id;
    notifyListeners();
  }

  void setSelectedProviderId(String? id) {
    _selectedProviderId = id;
    notifyListeners();
  }

  void setSelectedProviderCategory(ProviderCategory category) {
    _selectedProviderCategory = category;
    notifyListeners();
  }

  // Provider / Rehab Attachment
  void attachRehabCenter(String centerId) {
    for (final center in kRehabCenters) {
      if (center.id == centerId) {
        _selectedRehabCenterId = centerId;
        _serviceFormData = Map<String, dynamic>.from(_serviceFormData)
          ..['rehab_center_id'] = center.id
          ..['rehab_center_name'] = center.name
          ..['rehab_center_area'] = center.area
          ..['rehab_center_phone'] = center.phone
          ..['rehab_center_address'] = center.address
          ..['rehab_fallback_plan'] =
              _serviceFormData['rehab_fallback_plan'] ?? 'contact_first'
          ..['preferred_setting'] = 'Centre';
        notifyListeners();
        return;
      }
    }
  }

  void detachRehabCenter() {
    _selectedRehabCenterId = null;
    final copy = Map<String, dynamic>.from(_serviceFormData)
      ..remove('rehab_center_id')
      ..remove('rehab_center_name')
      ..remove('rehab_center_area')
      ..remove('rehab_center_phone')
      ..remove('rehab_center_address')
      ..remove('rehab_fallback_plan')
      ..['preferred_setting'] = 'Home';
    _serviceFormData = copy;
    notifyListeners();
  }

  void attachProvider(String providerId) {
    final p = getProviderById(providerId);
    if (p == null) return;
    _selectedProviderId = providerId;
    if (p.providerType == ProviderType.organization) {
      _selectedRehabCenterId = providerId;
    }
    _serviceFormData = Map<String, dynamic>.from(_serviceFormData)
      ..['provider_id'] = p.id
      ..['provider_name'] = p.name
      ..['provider_type'] = p.providerType == ProviderType.organization
          ? 'organization'
          : 'independent_clinician'
      ..['provider_category'] = p.category.name
      ..['provider_area'] = p.area
      ..['provider_phone'] = p.phone
      ..['preferred_setting'] =
          p.homeVisits ? (_serviceFormData['preferred_setting'] ?? 'Home') : 'Centre';
    notifyListeners();
  }

  void detachProvider() {
    _selectedProviderId = null;
    _selectedRehabCenterId = null;
    final copy = Map<String, dynamic>.from(_serviceFormData)
      ..remove('provider_id')
      ..remove('provider_name')
      ..remove('provider_type')
      ..remove('provider_category')
      ..remove('provider_area')
      ..remove('provider_phone');
    _serviceFormData = copy;
    notifyListeners();
  }

  // Booking Status & Lifecycle
  /// True once the server has stored the request; its own reference is then in [booking].
  Future<bool> submitWizardRequest() async {
    final svc = isServiceComingSoon(_wizardDraft.serviceType)
        ? ServiceId.road
        : _wizardDraft.serviceType;
    final newRef = afNewReference();
    final newId = 'bk-${DateTime.now().millisecondsSinceEpoch}';
    final cap = _wizardDraft.capabilityRequested ?? CapabilityRequested.unsure;

    final newBooking = BookingData(
      id: newId,
      reference: newRef,
      createdAt: 'Just now',
      lastUpdated: 'Just now',
      serviceType: svc,
      serviceName: svc == ServiceId.deadbody ? 'Transfer after death' : 'Road Ambulance',
      capabilityRequested: cap,
      confirmedTier: cap != CapabilityRequested.unsure ? cap : null,
      oxygenThroughout: _wizardDraft.oxygenThroughout,
      oxygenMethod: _wizardDraft.oxygenMethod,
      selectedCapability: cap.displayName,
      isUrgent: _wizardDraft.isUrgent,
      status: BookingStatus.pendingReview,
      patient: PatientInfo(
        name: (_serviceFormData['patient_name'] ??
                _serviceFormData['deceased_name'] ??
                _wizardDraft.patientName)
            .toString(),
        age: (_serviceFormData['patient_age'] ?? _wizardDraft.patientAge).toString(),
        gender: (_serviceFormData['patient_gender'] ?? _wizardDraft.patientGender).toString(),
        relationship: (_serviceFormData['relationship'] ??
                _serviceFormData['relationship_deceased'] ??
                _wizardDraft.patientRelationship)
            .toString(),
        medicalNeeds: _medicalNeedsSummary(svc),
        emergencyContact:
            (_serviceFormData['emergency_contact'] ?? _wizardDraft.emergencyContact).toString(),
      ),
      pickup: LocationInfo(
        address: (_serviceFormData['pickup_address'] ?? _wizardDraft.pickupAddress).toString(),
        city: (_serviceFormData['pickup_address_city'] ?? _wizardDraft.pickupCity).toString(),
        pincode:
            (_serviceFormData['pickup_address_pincode'] ?? _wizardDraft.pickupPincode).toString(),
        landmark: _wizardDraft.pickupLandmark,
        lat: _coord('pickup_address_lat'),
        lng: _coord('pickup_address_lng'),
      ),
      destination: LocationInfo(
        address: (_serviceFormData['destination_address'] ?? _wizardDraft.destinationAddress)
            .toString(),
        city: (_serviceFormData['destination_address_city'] ?? _wizardDraft.destinationCity)
            .toString(),
        pincode:
            (_serviceFormData['destination_address_pincode'] ?? _wizardDraft.destinationPincode)
                .toString(),
        landmark: _wizardDraft.destinationLandmark,
        lat: _coord('destination_address_lat'),
        lng: _coord('destination_address_lng'),
      ),
    );

    return _sendBooking(newBooking);
  }

  /// True once the server has stored the request; its reference is then in [careSubmittedRef].
  Future<bool> submitCareRequest() async {
    final isRehab = _selectedServiceForDetail == ServiceId.rehab;
    final newRef = afNewReference();

    RehabCenter? attachedCenter;
    if (_selectedRehabCenterId != null) {
      for (final c in kRehabCenters) {
        if (c.id == _selectedRehabCenterId) {
          attachedCenter = c;
          break;
        }
      }
    }

    final clinicianId =
        (_selectedProviderId ?? _serviceFormData['provider_id']?.toString() ?? '').trim();
    final CareProvider? attachedClinician =
        clinicianId.isNotEmpty ? getProviderById(clinicianId) : null;

    BookingProviderSummary? providerSummary;
    if (attachedClinician != null) {
      providerSummary = BookingProviderSummary(
        id: attachedClinician.id,
        name: attachedClinician.name,
        providerType: attachedClinician.providerType,
        category: attachedClinician.category,
        role: attachedClinician.professionalRole ?? attachedClinician.title,
        qualification: attachedClinician.qualificationOrType,
        phone: attachedClinician.phone,
        area: attachedClinician.area,
        city: attachedClinician.city,
        homeVisits: attachedClinician.homeVisits,
      );
    } else if (_serviceFormData['provider_name'] != null &&
        _serviceFormData['provider_name'].toString().isNotEmpty) {
      providerSummary = BookingProviderSummary(
        id: (_serviceFormData['provider_id'] ?? 'prov-custom').toString(),
        name: _serviceFormData['provider_name'].toString(),
        providerType: ProviderType.independentClinician,
        category: ProviderCategory.doctorVisit,
        role: (_serviceFormData['provider_role'] ?? 'Visiting Healthcare Professional').toString(),
        area: (_serviceFormData['provider_area'] ?? _selectedCity).toString(),
        phone: (_serviceFormData['provider_phone'] ?? '').toString(),
        homeVisits: true,
      );
    }

    final hasProvider = providerSummary != null;
    final forSelf = (_serviceFormData['who_care_for'] ?? 'Myself').toString() != 'Family member';

    final newBooking = BookingData(
      id: newRef,
      reference: newRef,
      createdAt: 'Just now',
      lastUpdated: 'Just now',
      serviceType: _selectedServiceForDetail,
      serviceName: _serviceFormData['care_type']?.toString().isNotEmpty == true
          ? _serviceFormData['care_type'].toString()
          : (isRehab ? 'Rehabilitation' : 'Home Care'),
      capabilityRequested: CapabilityRequested.unsure,
      oxygenThroughout: false,
      isUrgent: false,
      scheduledTime: _serviceFormData['care_schedule_slot']?.toString().isNotEmpty == true
          ? '${_serviceFormData['care_schedule_date'] ?? ''} at ${_serviceFormData['care_schedule_slot']}'
          : (_serviceFormData['care_schedule_window']?.toString()),
      status: _selectedServiceForDetail == ServiceId.home
          ? BookingStatus.awaitingAcceptance
          : BookingStatus.pendingReview,
      patient: PatientInfo(
        // Only what the customer entered: "Myself" is the signed-in customer, otherwise the family member's details.
        name: forSelf ? userName : (_serviceFormData['patient_name'] ?? '').toString().trim(),
        age: (_serviceFormData['patient_age'] ?? '').toString().trim(),
        gender: (_serviceFormData['patient_gender'] ?? '').toString(),
        relationship: forSelf
            ? 'Self'
            : (_serviceFormData['patient_relationship'] ?? _serviceFormData['relationship'] ?? '').toString(),
        medicalNeeds: _medicalNeedsSummary(_selectedServiceForDetail),
        emergencyContact:
            (_serviceFormData['contact_phone'] ?? '$userMobile ($userName)').toString(),
      ),
      pickup: LocationInfo(
        address: (_serviceFormData['service_address'] ?? '').toString(),
        city: _filled('service_address_city') ?? _selectedCity,
        pincode: _filled('service_pincode') ?? _filled('service_address_pincode') ?? '',
        lat: _coord('service_address_lat'),
        lng: _coord('service_address_lng'),
      ),
      destination: LocationInfo(
        address: attachedCenter != null
            ? '${attachedCenter.name}, ${attachedCenter.area}'
            : 'Home Visit',
        city: _selectedCity,
        pincode: attachedCenter?.pincode ?? '',
      ),
      rehabCenter: attachedCenter != null
          ? BookingRehabCenterSummary(
              id: attachedCenter.id,
              name: attachedCenter.name,
              area: attachedCenter.area,
              city: attachedCenter.city,
              phone: attachedCenter.phone,
              address: attachedCenter.address,
              fallbackPlan:
                  (_serviceFormData['rehab_fallback_plan'] ?? 'contact_first').toString(),
            )
          : null,
      provider: providerSummary,
      consent: hasProvider
          // The customer ticked "I authorize sharing the minimum booking details" before submitting.
          ? const ConsentRecord(
              status: ConsentStatus.granted,
              version: 'v1.0-2026',
              requestedAt: 'Just now',
              purpose: 'To coordinate clinical home services with the verified provider.',
              dataScope: [
                'Patient name and age',
                'Service locality',
                'Requested care assessment goals',
              ],
            )
          : null,
    );

    if (!await _sendBooking(newBooking)) return false;
    _careSubmittedRef = _booking.reference;
    return true;
  }

  /// Sends a callback request to Operations as a support ticket. Returns false (with a toast)
  /// when it could not be sent, e.g. for a guest who has no account yet.
  Future<bool> submitInquiry() async {
    if (isGuestUser || !AfApi.configured || AfSession.current == null) {
      final phone = kOperationsContact.phone;
      showToast(phone.isEmpty
          ? 'Please sign in to request a callback.'
          : 'Please sign in to request a callback, or call Operations on $phone.');
      return false;
    }
    final d = _inquiryDraft;
    try {
      final t = await AfAppData.openTicket({
        'subject': 'Callback request${d.preferredTime.trim().isEmpty ? '' : ' (${d.preferredTime.trim()})'}',
        'description': [
          if (d.message.trim().isNotEmpty) d.message.trim(),
          'Name: ${d.name.trim().isEmpty ? userName : d.name.trim()}',
          'Mobile: ${d.mobile.trim().isEmpty ? userMobile : d.mobile.trim()}',
        ].join('\n'),
        'category': 'callback',
        'priority': 'medium',
      });
      _inquirySubmittedRef = '${t['number'] ?? ''}';
      _supportCases = [_caseFromApi(t), ..._supportCases.where((c) => c.id != '${t['id']}')];
      notifyListeners();
      return true;
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
  }

  /// Quote, consent and cancellation: the server is asked first, and the screens change only from its answer.
  Future<bool> _sendChange(String id, void Function(AfBooking b) mutate, AfEvent event) async {
    final saved = await AfBus.instance.update(id, mutate, event: event);
    if (saved != null) return true;
    showToast('Not saved: ${AfBus.instance.lastError.value ?? 'this booking could not be found. Please refresh and try again.'}');
    return false;
  }

  Future<bool> acceptQuote() async {
    _focusQuotedBooking();
    if (!_quotedBookingReady() || !await _recordQuoteDecision(accepted: true)) return false;
    showToast(
      'Quote accepted. Operations is assigning your vehicle. Payment is collected after trip completion.',
    );
    navigateTo(AppScreen.bookingDetail);
    return true;
  }

  Future<bool> declineQuote(String reason) async {
    _focusQuotedBooking();
    if (!_quotedBookingReady() || !await _recordQuoteDecision(accepted: false, reason: reason)) return false;
    showToast('Quote declined ($reason). Operations will review alternatives.');
    navigateTo(AppScreen.main);
    return true;
  }

  /// Asks Operations to cancel. Returns the message to show.
  Future<({bool allowed, String message})> cancelActiveBooking(String reason) async {
    if (_booking.status.isEnRouteLocked) {
      return (
        allowed: false,
        message:
            'A vehicle is already en route. Please contact Customer Care immediately to modify or divert your transport.',
      );
    }
    final saved = await AfBus.instance.update(
      _booking.id,
      (b) => b.cancellationReason = reason,
      event: AfEvent(type: 'CANCELLATION_REQUESTED', actorRole: 'CUSTOMER', actorId: customerId, note: reason),
    );
    if (saved == null) {
      return (
        allowed: false,
        message: 'Not sent: ${AfBus.instance.lastError.value ?? 'this booking could not be found. Please refresh and try again.'}',
      );
    }
    return (
      allowed: true,
      message: 'Cancellation requested. Operations will confirm it and the update will appear here.',
    );
  }

  Future<void> markAllNotificationsRead() async {
    final before = _notifications;
    _notifications = _notifications.map((n) => n.copyWith(read: true)).toList();
    notifyListeners();
    if (_canSync) await AfAppData.markAllNotificationsRead().catchError((Object e) => _notificationsNotSaved(before, e));
  }

  Future<void> markNotificationRead(String id) async {
    final before = _notifications;
    _notifications =
        _notifications.map((n) => n.id == id ? n.copyWith(read: true) : n).toList();
    notifyListeners();
    if (_canSync && !id.startsWith('bus-')) {
      await AfAppData.markNotificationRead(id).catchError((Object e) => _notificationsNotSaved(before, e));
    }
  }

  void _notificationsNotSaved(List<AppNotification> before, Object e) {
    _notifications = before;
    notifyListeners();
    showToast(e is AfApiException ? e.message : 'Not saved. Please try again.');
  }

  /// Sends the customer's consent decision to the server so Operations and the provider see it.
  Future<bool> _recordConsent(String? bookingId, {required bool granted, String? reason}) {
    final target = bookingId ?? _booking.id;
    final id = _bookings.where((b) => b.id == target || b.reference == target).map((b) => b.id).firstOrNull ?? target;
    final now = DateTime.now().toUtc().toIso8601String();
    return _sendChange(
      id,
      (b) => b.care = b.care?.copyWith(consentStatus: granted ? 'GRANTED' : 'DECLINED', consentRecordedAt: now),
      AfEvent(
          type: granted ? 'CONSENT_GRANTED' : 'CONSENT_DECLINED', actorRole: 'CUSTOMER', actorId: customerId, note: reason),
    );
  }

  Future<bool> grantProviderConsent([String? bookingId]) => _recordConsent(bookingId, granted: true);

  Future<bool> declineProviderConsent(String reason, [String? bookingId]) =>
      _recordConsent(bookingId, granted: false, reason: reason);

  Future<String?> createSupportCase({
    required String category,
    required String subject,
    required String message,
    String? linkedBookingRef,
  }) async {
    if (isGuestUser || !AfApi.configured || AfSession.current == null) {
      showToast('Please sign in to contact support.');
      return null;
    }
    final ref = linkedBookingRef ?? (_booking.reference.isEmpty ? null : _booking.reference);
    try {
      final t = await AfAppData.openTicket({
        'subject': subject.trim().length < 3 ? '$category request' : subject.trim(),
        'description': message.trim().length < 3 ? subject : message.trim(),
        'category': category.toLowerCase(),
        'priority': 'medium',
        if (ref != null && ref.startsWith('AF-')) 'bookingReference': ref,
      });
      final c = _caseFromApi(t);
      _supportCases = [c, ..._supportCases.where((x) => x.id != c.id)];
      _selectedCaseId = c.id;
      notifyListeners();
      return c.caseNumber;
    } on AfApiException catch (e) {
      showToast(e.message);
      return null;
    }
  }

  /// Adds the customer's follow-up message to a support ticket.
  Future<bool> replyToSupportCase(String caseId, String message) async {
    if (!_canSync) {
      showToast('Please sign in to contact support.');
      return false;
    }
    try {
      final t = await AfAppData.replyToTicket(caseId, message);
      final c = _caseFromApi(t);
      _supportCases = [for (final x in _supportCases) x.id == c.id ? c : x];
      notifyListeners();
      return true;
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
  }

  // Feedback & Trip Completed session flags
  void markCompletedShown(String bookingId) {
    _completedShownMap[bookingId] = true;
  }

  void dismissFeedbackPrompt(String bookingId) {
    _feedbackPromptDismissedMap[bookingId] = true;
    notifyListeners();
  }

  /// The driver review already on the shared booking, if any.
  AfReview? reviewFor(String bookingId) => AfBus.instance.byId(bookingId)?.review;

  /// Saves the customer's rating of the driver. Returns null on success, or the message to show.
  Future<String?> submitDriverReview(String bookingId, int rating, List<String> tags, String comment) async {
    if (rating < 1 || rating > 5) return 'Choose from 1 to 5 stars.';
    if (AfBus.instance.byId(bookingId) == null) return 'This booking is not on the server, so it cannot be rated.';
    final error = await AfBus.instance.submitReview(
      bookingId,
      AfReview(rating: rating, tags: tags, comment: comment.trim().isEmpty ? null : comment.trim()),
      event: AfEvent(type: 'TRIP_REVIEWED', actorRole: 'CUSTOMER', actorId: customerId, note: '$rating/5'),
    );
    if (error == null) {
      _feedbackSubmittedMap[bookingId] = true;
      notifyListeners();
    }
    return error;
  }

  // Saved items: addresses and the emergency contact live on the server.
  Future<bool> addSavedLocation(SavedLocation loc) async {
    if (!_canSync) {
      showToast('Please sign in to save addresses.');
      return false;
    }
    try {
      final a = await AfAppData.addAddress({
        'label': loc.title,
        'line1': loc.address,
        'city': loc.city.isEmpty ? _selectedCity : loc.city,
        if (loc.pincode.isNotEmpty) 'postalCode': loc.pincode,
        'isDefault': loc.isDefault,
      });
      _savedLocations = [_locationFromApi(a), ..._savedLocations];
      notifyListeners();
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
    return true;
  }

  Future<void> removeSavedLocation(String id) async {
    final before = _savedLocations;
    _savedLocations = _savedLocations.where((l) => l.id != id).toList();
    notifyListeners();
    if (!_canSync) return;
    try {
      await AfAppData.deleteAddress(id);
    } on AfApiException catch (e) {
      _savedLocations = before;
      notifyListeners();
      showToast(e.message);
    }
  }

  /// Patients come from this customer's own bookings, plus the ones saved here. The saved ones, and the names
  /// taken off the list, are stored with the account (GET/PUT /me/patients).
  Future<bool> addSavedPatient(SavedPatient patient) {
    final name = patient.name.trim().toLowerCase();
    return _storePatients([..._addedPatients, patient], {..._removedPatients}..remove(name));
  }

  Future<bool> removeSavedPatient(String id) => _storePatients(
        _addedPatients.where((p) => p.id != id).toList(),
        {..._removedPatients, for (final p in _savedPatients.where((p) => p.id == id)) p.name.trim().toLowerCase()},
      );

  List<SavedPatient> _addedPatients = const [];
  Set<String> _removedPatients = const {};

  Future<bool> _storePatients(List<SavedPatient> added, Set<String> removed) async {
    if (!_canSync) {
      showToast('Please sign in to save a patient.');
      return false;
    }
    try {
      _applyPatients(await AfAppData.savePatients([
        for (final p in added)
          {'id': p.id, 'name': p.name, 'age': p.age, 'gender': p.gender, 'relationship': p.relationship, 'notes': p.mobilityNotes},
      ], removed.toList()));
      notifyListeners();
      return true;
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
  }

  void _applyPatients(Map<String, dynamic> r) {
    _removedPatients = {for (final n in (r['hidden'] as List? ?? const [])) '$n'};
    _addedPatients = [
      for (final e in (r['patients'] as List? ?? const []).cast<Map<String, dynamic>>())
        SavedPatient(
          id: '${e['id']}',
          name: '${e['name']}',
          age: '${e['age'] ?? ''}',
          gender: '${e['gender'] ?? ''}',
          relationship: '${e['relationship'] ?? ''}',
          mobilityNotes: '${e['notes'] ?? ''}',
        ),
    ];
    _listPatients();
  }

  /// Saved patients first, then the people in this customer's bookings who are not on that list.
  bool _listPatients() {
    final list = [..._addedPatients];
    for (final af in AfBus.instance.bookings.where((b) => b.customer.id == customerId)) {
      final name = af.patient.name.trim();
      final key = name.toLowerCase();
      if (name.isEmpty || _removedPatients.contains(key) || list.any((p) => p.name.trim().toLowerCase() == key)) continue;
      list.add(SavedPatient(
        id: 'pt-${af.id}',
        name: name,
        age: af.patient.age > 0 ? '${af.patient.age}' : '',
        gender: af.patient.gender,
        relationship: af.patient.relationshipToCustomer,
        mobilityNotes: af.patient.mobility == 'UNKNOWN' ? '' : af.patient.mobility,
      ));
    }
    final same = _sameOrder([for (final p in list) p.id], [for (final p in _savedPatients) p.id]);
    _savedPatients = list;
    return !same;
  }

  /// Older versions kept saved patients on the phone: they move to the account once.
  Future<void> _loadPatients() async {
    final r = await AfAppData.savedPatients();
    final prefs = await SharedPreferences.getInstance();
    final key = 'af_saved_patients_$customerId';
    final raw = prefs.getString(key);
    if (raw != null && r['saved'] != true) {
      try {
        final old = jsonDecode(raw) as Map<String, dynamic>;
        final list = (old['added'] as List? ?? const []).cast<Map<String, dynamic>>();
        _applyPatients(await AfAppData.savePatients(list, (old['removed'] as List? ?? const []).cast<String>()));
      } on FormatException {
        _applyPatients(r);
      }
    } else {
      _applyPatients(r);
    }
    if (raw != null) await prefs.remove(key);
  }

  /// The server keeps one emergency contact per customer, so a new one replaces the old.
  Future<bool> addEmergencyContact(EmergencyContact contact) async {
    if (!_canSync) {
      showToast('Please sign in to save an emergency contact.');
      return false;
    }
    try {
      final r = await AfAppData.saveCustomerProfile({
        'emergencyContactName': contact.relation.trim().isEmpty ? contact.name : '${contact.name} (${contact.relation})',
        'emergencyContactPhone': contact.phone,
      });
      _applyProfile(r);
      notifyListeners();
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
    return true;
  }

  Future<void> removeEmergencyContact(String id) async {
    _emergencyContacts = [];
    notifyListeners();
    if (!_canSync) return;
    try {
      await AfAppData.saveCustomerProfile({'emergencyContactName': null, 'emergencyContactPhone': null});
    } on AfApiException catch (e) {
      showToast(e.message);
    }
  }

  Future<bool> updateUserProfile({String? name, String? mobile, String? email}) async {
    if (name != null) userName = name;
    if (mobile != null) userMobile = mobile;
    notifyListeners();
    if (!_canSync) return true;
    try {
      final r = await AfAppData.updateMe(name: name, phone: mobile);
      userName = '${r['name'] ?? userName}';
      userMobile = '${r['phone'] ?? userMobile}';
      notifyListeners();
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // Server data (addresses, tickets, payments, invoices, notifications, catalogue)
  // ---------------------------------------------------------------------------

  bool get _canSync => !isGuestUser && AfApi.configured && AfSession.accessToken != null;

  /// Set when the last load from the server failed; screens may show it.
  String? loadError;
  bool _pingsAttached = false;

  /// Loads everything this customer sees from the API, all at once. Lists stay empty when the server has
  /// nothing; one part failing does not hold back the others.
  Future<void> loadFromServer() async {
    if (!AfApi.configured) {
      notifyListeners();
      return;
    }
    String? failed;
    Future<void> part(Future<void> Function() load) async {
      try {
        await load();
        notifyListeners(); // each part shows as soon as it is here
      } on AfApiException catch (e) {
        failed = e.message;
      }
    }

    await Future.wait([
      part(loadOperationsContact),
      part(loadCareCatalogue),
      if (_canSync) ...[
        part(() async => _applyProfile(await AfAppData.customerProfile())),
        part(_loadPatients),
        part(() async => _savedLocations = [for (final a in await AfAppData.addresses()) _locationFromApi(a)]),
        part(() async => _supportCases = [for (final t in await AfAppData.supportTickets()) _caseFromApi(t)]),
        part(_loadPayments),
        part(loadNotifications),
      ],
    ]);
    loadError = failed;
    if (!_pingsAttached) {
      _pingsAttached = true;
      AfBus.instance.notificationPings.addListener(_onNotificationPing);
      AfBus.instance.dataPings.addListener(_onDataPing);
    }
    notifyListeners();
  }

  Future<void> _loadPayments() async {
    final r = await Future.wait([AfAppData.payments(), AfAppData.invoices()]);
    _transactions = [for (final p in r[0]) _transactionFromApi(p)];
    _invoices = [for (final i in r[1]) _invoiceFromApi(i)];
    // A booking shows as paid from the payments the server recorded for it.
    _bookings = [for (final b in _bookings) _withPayment(b)];
    _booking = _withPayment(_booking);
  }

  /// Marks a booking paid when its recorded payments cover what it costs.
  BookingData _withPayment(BookingData b) {
    final paid = _transactions.where((t) => t.bookingRef == b.reference && t.status == 'success').toList();
    final af = AfBus.instance.byId(b.id);
    final cost = af?.quote?.total ?? af?.care?.fee ?? 0;
    final total = paid.fold<int>(0, (sum, t) => sum + t.amount);
    if (total == 0 || total < cost) return b.payment == null ? b : b.copyWith(clearPayment: true);
    return b.copyWith(
      payment: BookingPaymentSummary(
        amount: total,
        methodMask: paid.first.method,
        transactionId: paid.first.transactionRef,
        paidAt: paid.first.timestamp,
      ),
    );
  }

  /// Operations recording a payment or issuing an invoice also arrives as a notification.
  void _onNotificationPing() {
    if (!_canSync) return;
    Future.wait([loadNotifications(), _loadPayments()]).then((_) => notifyListeners()).catchError((_) {});
  }
  void _onDataPing() => loadFromServer().catchError((_) {});

  Future<void> loadNotifications() async {
    if (!_canSync) return;
    final list = await AfAppData.notifications();
    final server = [
      for (final n in list)
        AppNotification(
          id: '${n['id']}',
          title: '${n['title'] ?? ''}',
          body: '${n['message'] ?? ''}',
          timestamp: afDisplayTime(n['createdAt'] as String?),
          category: (n['bookingReference'] ?? '') == '' ? 'Account' : 'Booking',
          read: n['read'] == true,
        ),
    ];
    // Keep live booking updates that arrived over the socket and are not stored as notifications.
    _notifications = [..._notifications.where((n) => n.id.startsWith('bus-')), ...server];
  }

  /// From GET /me/customer-profile, for the Profile page.
  String profileDateOfBirth = '';
  String profileGender = '';
  String profileMemberSince = '';

  void _applyProfile(Map<String, dynamic> r) {
    for (final e in (r['preferences'] as Map? ?? const {}).entries) {
      if (e.value is bool) _applyPreference('${e.key}', e.value as bool);
    }
    profileDateOfBirth = afDisplayTime(r['dateOfBirth'] as String?).split(',').first;
    profileGender = '${r['gender'] ?? ''}';
    profileMemberSince = afDisplayTime(r['memberSince'] as String?).split(',').first;
    if ((r['name'] ?? '') != '') userName = '${r['name']}';
    if ((r['phone'] ?? '') != '') userMobile = '${r['phone']}';
    if ((r['email'] ?? '') != '') userEmail = '${r['email']}';
    final name = '${r['emergencyContactName'] ?? ''}'.trim();
    final phone = '${r['emergencyContactPhone'] ?? ''}'.trim();
    final m = RegExp(r'^(.*)\((.*)\)\s*$').firstMatch(name);
    _emergencyContacts = name.isEmpty && phone.isEmpty
        ? []
        : [
            EmergencyContact(
              id: 'emergency-contact',
              name: m == null ? name : m.group(1)!.trim(),
              relation: m == null ? '' : m.group(2)!.trim(),
              phone: phone,
              primary: true,
            ),
          ];
  }

  SavedLocation _locationFromApi(Map<String, dynamic> a) => SavedLocation(
        id: '${a['id']}',
        title: '${a['label'] ?? 'Address'}',
        address: [a['line1'], a['line2'], a['landmark']].where((x) => (x ?? '').toString().trim().isNotEmpty).join(', '),
        city: '${a['city'] ?? ''}',
        pincode: '${a['postalCode'] ?? ''}',
        isDefault: a['isDefault'] == true,
      );

  SupportCase _caseFromApi(Map<String, dynamic> t) {
    final msgs = (t['messages'] as List? ?? const []);
    return SupportCase(
      id: '${t['id']}',
      caseNumber: '${t['number'] ?? ''}',
      category: '${t['category'] ?? ''}',
      subject: '${t['subject'] ?? ''}',
      linkedBookingRef: t['bookingReference'] as String?,
      createdAt: afDisplayTime(t['createdAt'] as String?),
      status: _ticketStatus('${t['status'] ?? ''}'),
      lastMessage: msgs.isEmpty ? '${t['description'] ?? ''}' : '${(msgs.last as Map)['message'] ?? ''}',
      assignedTeam: 'Ambulance First Support',
    );
  }

  static String _ticketStatus(String s) => switch (s) {
        'open' => 'Open',
        'in_progress' => 'In progress',
        'waiting_for_customer' => 'Waiting for you',
        'resolved' => 'Resolved',
        'closed' => 'Closed',
        _ => s.isEmpty ? 'Open' : s,
      };

  PaymentTransaction _transactionFromApi(Map<String, dynamic> p) {
    final booking = _bookings.where((b) => b.reference == p['bookingReference']).firstOrNull;
    return PaymentTransaction(
      id: '${p['id']}',
      transactionRef: '${p['reference'] ?? ''}',
      bookingRef: '${p['bookingReference'] ?? ''}',
      serviceTitle: booking?.serviceName ?? 'Ambulance First service',
      amount: afRupees(p['amount']),
      method: '${p['method'] ?? ''}',
      timestamp: afDisplayTime((p['paidAt'] ?? p['createdAt']) as String?),
      status: switch ('${p['status']}') {
        'paid' || 'captured' || 'success' || 'completed' => 'success',
        'failed' => 'failed',
        'refunded' => 'refunded',
        _ => 'pending',
      },
      gatewayRef: '${p['reference'] ?? ''}',
      receiptNumber: '${p['reference'] ?? ''}',
    );
  }

  InvoiceData _invoiceFromApi(Map<String, dynamic> i) {
    final subtotal = afRupees(i['subtotal']);
    final tax = afRupees(i['tax']);
    final booking = _bookings.where((b) => b.reference == i['bookingReference']).firstOrNull;
    return InvoiceData(
      id: '${i['id']}',
      invoiceNumber: '${i['number'] ?? ''}',
      bookingRef: '${i['bookingReference'] ?? ''}',
      issuedAt: afDisplayTime(i['issuedAt'] as String?),
      issuerName: 'Ambulance First',
      issuerGstin: '',
      customerName: userName,
      serviceTitle: booking?.serviceName ?? 'Ambulance First service',
      subtotal: subtotal,
      gstRate: subtotal == 0 ? 0 : (tax * 100 / subtotal).round(),
      gstAmount: tax,
      totalAmount: afRupees(i['total']),
      status: switch ('${i['status']}') {
        'paid' => 'paid',
        'void' => 'void',
        _ => 'due',
      },
      pdfFilename: '${i['number'] ?? 'invoice'}.pdf',
    );
  }

  // ---------------------------------------------------------------------------
  // Shared booking bus (see lib/shared/af_bus.dart)
  // ---------------------------------------------------------------------------

  /// Form answers that go to the server in a field of their own; every other answer goes in the summary below.
  static const _ownField = {
    'patient_name', 'patient_age', 'patient_gender', 'patient_relationship', 'relationship', 'relationship_deceased',
    'deceased_name', 'pickup_setting', 'pickup_address', 'destination_address', 'service_address', 'emergency_contact',
    'contact_phone', 'care_type', 'start_date', 'who_care_for', 'breathing_normal', 'oxygen_ventilator_now',
  };

  /// Everything else the customer answered in this service's form, so Operations can verify and the crew
  /// or clinician can prepare.
  String _medicalNeedsSummary(ServiceId service) {
    String answer(String key) {
      final v = _serviceFormData[key];
      return (v is Iterable ? v.join(', ') : '${v ?? ''}').trim();
    }

    String line(String label, String key) => answer(key).isEmpty ? '' : '$label: ${answer(key)}';
    final parts = <String>[
      _wizardDraft.patientMedicalNeeds,
      for (final step in getServiceById(service).steps)
        for (final f in step.fields)
          if (!_ownField.contains(f.id))
            line(f.label.replaceAll(RegExp(r'\s*\(.*?\)|\?\s*$'), '').replaceFirst(RegExp(r'\?$'), ''), f.id),
      line('Medicine', 'injection_medicine_name'),
      if (service == ServiceId.rehab && _selectedRehabCenterId != null && answer('rehab_fallback_plan') == 'contact_first')
        'If this centre is full: contact the customer first',
    ];
    return parts.where((p) => p.trim().isNotEmpty).join('; ');
  }

  /// Starts listening for Operations / Driver / Provider updates.
  void attachSharedBookings() {
    if (_busAttached) return;
    _busAttached = true;
    AfBus.instance.addListener(_onBusChanged);
    AfBus.instance.ready.then((_) => _onBusChanged());
  }

  @override
  void dispose() {
    if (_busAttached) AfBus.instance.removeListener(_onBusChanged);
    if (_pingsAttached) {
      AfBus.instance.notificationPings.removeListener(_onNotificationPing);
      AfBus.instance.dataPings.removeListener(_onDataPing);
    }
    _toastTimer?.cancel();
    super.dispose();
  }

  /// The booking's time for the server: always ISO 8601 or null. Labels such as "Dec 16 at 10:00 AM"
  /// or a visit window stay in the booking for people to read and never go out as scheduledAt.
  String? _scheduledAtFor(BookingData b) {
    if (b.isUrgent) return null;
    if (b.serviceType == ServiceId.home || b.serviceType == ServiceId.rehab) {
      final at = (_serviceFormData['care_schedule_at'] ?? '').toString();
      if (afIsIsoDateTime(at)) return at;
      return afIsIsoDateTime(b.scheduledTime) ? b.scheduledTime : null;
    }
    if (afIsIsoDateTime(b.scheduledTime)) return b.scheduledTime;
    final day = _wizardDraft.plannedDate ?? '';
    if (day.isEmpty) return null;
    final time = (_wizardDraft.plannedTime ?? '').isEmpty ? '09:00' : _wizardDraft.plannedTime!;
    final iso = '${day}T$time:00';
    return afIsIsoDateTime(iso) ? iso : null;
  }

  AfBooking _toAf(BookingData b) {
    final contact = splitContact(b.patient.emergencyContact);
    final isTransport = afServiceLineFor(b.serviceType) == 'TRANSPORT';
    final breathingNormal = (_serviceFormData['breathing_normal'] ?? 'Yes').toString() != 'No';
    final onOxygenNow = (_serviceFormData['oxygen_ventilator_now'] ?? 'No').toString() == 'Yes';
    return AfBooking(
      id: b.id,
      reference: b.reference,
      serviceLine: afServiceLineFor(b.serviceType),
      serviceType: afServiceTypeFor(b.serviceType),
      status: switch (b.serviceType) {
        ServiceId.home => AfStatus.careOffered, // ordinary Home Care goes straight to providers
        ServiceId.rehab => AfStatus.careCoordinationPending,
        _ => AfStatus.newRequest,
      },
      requestedTier: afTierFor(b.capabilityRequested),
      priority: b.isUrgent ? 'HIGH' : 'MEDIUM',
      isUrgent: b.isUrgent,
      scheduledAt: _scheduledAtFor(b),
      intakeSource: 'CUSTOMER_APP',
      customer: AfPerson(id: customerId, name: userName, phone: userMobile, email: userEmail),
      caller: AfPerson(
        name: contact.label.isEmpty ? userName : contact.label,
        phone: contact.phone.isEmpty ? userMobile : contact.phone,
        // Home Care keeps the patient's relationship on the patient ("Grandparent" = the customer's grandparent),
        // so the requester is just "Self" or "Family member".
        relationship: isTransport
            ? b.patient.relationship
            : (b.patient.relationship == 'Self' ? 'Self' : 'Family member'),
      ),
      patient: AfPatient(
        name: b.patient.name,
        age: parseAge(b.patient.age),
        gender: normalizeGender(b.patient.gender),
        relationshipToCustomer: b.patient.relationship,
        conditionSummary: b.patient.medicalNeeds,
        mobility: normalizeMobility('${_serviceFormData['mobility_status'] ?? _serviceFormData['patient_mobility'] ?? ''} ${b.patient.medicalNeeds}'),
        breathingDifficulty: !breathingNormal,
      ),
      pickup: AfPlace(
        name: (_serviceFormData['pickup_setting'] ?? 'Home').toString(),
        address: b.pickup.address,
        city: b.pickup.city,
        pincode: b.pickup.pincode,
        landmark: b.pickup.landmark,
        // Typed without picking a place: the server looks the address up when the booking is saved.
        lat: b.pickup.lat,
        lng: b.pickup.lng,
        contactPhone: contact.phone.isEmpty ? userMobile : contact.phone,
      ),
      destination: isTransport
          ? AfPlace(
              name: b.destination.address.split(',').first.trim(),
              address: b.destination.address,
              city: b.destination.city,
              pincode: b.destination.pincode,
              landmark: b.destination.landmark,
              lat: b.destination.lat,
              lng: b.destination.lng,
            )
          : null,
      support: AfSupport(
        oxygenRequired: b.oxygenThroughout || onOxygenNow,
        oxygenMethod: b.oxygenMethod?.name.toUpperCase(),
        ventilatorRequired: b.capabilityRequested == CapabilityRequested.icu && onOxygenNow,
        paramedicRequired: b.capabilityRequested == CapabilityRequested.als || b.capabilityRequested == CapabilityRequested.icu,
      ),
      care: isTransport
          ? null
          : AfCare(
              category: b.serviceType == ServiceId.rehab ? 'REHABILITATION' : 'HOME_SERVICE',
              serviceName: b.serviceName ?? b.serviceType.displayName,
              routing: b.rehabCenter != null
                  ? 'CENTRE_DIRECT'
                  : (b.provider != null ? 'CUSTOMER_SELECTED' : 'PROVIDER_POOL'),
              providerGroup: b.serviceType == ServiceId.rehab ? 'rehabilitation' : _providerGroupFor(b),
              providerId: b.provider?.id ?? b.rehabCenter?.id,
              providerName: b.provider?.name ?? b.rehabCenter?.name,
              rehabCentreId: b.rehabCenter?.id,
              rehabCentreName: b.rehabCenter?.name,
              visitDate: [
                _serviceFormData['care_schedule_date_id']?.toString(),
                _serviceFormData['start_date']?.toString(),
                _serviceFormData['care_schedule_date']?.toString(),
              ].firstWhere((v) => (v ?? '').isNotEmpty, orElse: () => null),
              // The slot as the clinician's calendar offered it ("10:00 AM"); the date goes in visitDate.
              visitSlot: (_serviceFormData['care_schedule_slot'] ?? '').toString().isNotEmpty
                  ? _serviceFormData['care_schedule_slot'].toString()
                  : b.scheduledTime,
              visitHours: b.provider != null ? int.tryParse('${_serviceFormData['visit_hours'] ?? ''}') : null,
              consentStatus: switch (b.consent?.status) {
                null => 'NOT_REQUESTED',
                ConsentStatus.granted => 'GRANTED',
                ConsentStatus.declined => 'DECLINED',
                _ => 'REQUESTED',
              },
              consentRecordedAt: b.consent?.status == ConsentStatus.granted ||
                      b.consent?.status == ConsentStatus.declined
                  ? DateTime.now().toUtc().toIso8601String()
                  : null,
              consentVersion: b.consent?.version,
              consentScope: b.consent?.dataScope ?? const [],
              customerVisibleSummary: '${b.serviceName ?? 'Care'} for ${b.patient.name}',
            ),
      events: [
        AfEvent(type: 'BOOKING_CREATED', actorRole: 'CUSTOMER', actorId: customerId),
        if (b.pickup.lat == null)
          AfEvent(
            type: 'COORDINATES_APPROXIMATED',
            actorRole: 'SYSTEM',
            note: 'Pickup/destination coordinates estimated from the typed address. Operations should confirm the exact location.',
          ),
      ],
    );
  }

  String _providerGroupFor(BookingData b) {
    final careType = (b.serviceName ?? '').toLowerCase();
    if (careType.contains('doctor')) return 'doctor';
    if (careType.contains('lab') || careType.contains('sample')) return 'lab';
    if (careType.contains('attendant') || careType.contains('elder') || careType.contains('caregiver')) return 'attendant';
    if (careType.contains('diet')) return 'dietitian';
    if (careType.contains('equipment') || careType.contains('medicine')) return 'equipment';
    switch (b.provider?.category) {
      case ProviderCategory.doctorVisit:
        return 'doctor';
      case ProviderCategory.elderCare:
        return 'attendant';
      default:
        return 'nurse';
    }
  }

  ({String content, String id})? _unsentRequest;

  /// Stores a new booking on the server. The app shows it only once the server has it, with the
  /// server's own id and AF- reference.
  Future<bool> _sendBooking(BookingData b) async {
    if (isGuestUser) {
      showToast('Please sign in to send this request.');
      return false;
    }
    // The same request sent again keeps its id, so the server answers with the booking it already has when only the
    // answer was lost. Without this, trying again on a weak connection made a second booking.
    final content = jsonEncode(_toAf(b.copyWith(id: '', reference: '')).toJson()
      ..removeWhere((key, _) => const {'events', 'createdAt', 'updatedAt'}.contains(key)))
        .replaceAll(RegExp('"recordedAt":"[^"]*"'), ''); // the time of sending, not part of what is asked for
    if (_unsentRequest?.content == content) {
      b = b.copyWith(id: _unsentRequest!.id);
    } else {
      _unsentRequest = (content: content, id: b.id);
    }
    final saved = await AfBus.instance.upsert(_toAf(b));
    if (saved != null) _unsentRequest = null;
    if (saved == null) {
      final why = AfBus.instance.lastError.value;
      showToast('Your request could not be sent${why == null ? '' : ': $why'}. Please try again.');
      return false;
    }
    _booking = _fromServer(saved, b);
    _bookings = [_booking, ..._bookings.where((x) => x.id != saved.id)];
    _shown[saved.id] = jsonEncode(saved.toJson());
    notifyListeners();
    return true;
  }

  /// The server's copy is what is shown. Only contact details of the chosen provider or centre, which the
  /// booking itself does not carry, are kept from the catalogue entry the customer picked.
  BookingData _fromServer(AfBooking af, [BookingData? known]) {
    if (af.review != null) _feedbackSubmittedMap[af.id] = true;
    final b = _withPayment(bookingDataFromAf(af));
    final provider = known?.provider;
    final centre = known?.rehabCenter ??
        kRehabCenters
            .where((c) => c.id == b.rehabCenter?.id)
            .map((c) => BookingRehabCenterSummary(
                id: c.id, name: c.name, area: c.area, city: c.city, phone: c.phone, address: c.address))
            .firstOrNull;
    return b.copyWith(
      provider: provider != null && provider.id == b.provider?.id ? provider : null,
      rehabCenter: centre != null && centre.id == b.rehabCenter?.id ? centre : null,
    );
  }

  Future<bool> _recordQuoteDecision({required bool accepted, String? reason}) {
    final now = DateTime.now().toUtc().toIso8601String();
    return _sendChange(
      _booking.id,
      (b) {
        b.status = accepted ? AfStatus.customerAccepted : AfStatus.customerRejected;
        b.quote = b.quote?.copyWith(
          status: accepted ? 'ACCEPTED' : 'REJECTED',
          decision: accepted ? 'ACCEPTED' : 'REJECTED',
          decisionAt: now,
          rejectionReason: reason,
        );
      },
      AfEvent(
        type: accepted ? 'QUOTE_ACCEPTED' : 'QUOTE_REJECTED',
        actorRole: 'CUSTOMER',
        actorId: customerId,
        note: reason,
      ),
    );
  }

  void _onBusChanged() {
    final bus = AfBus.instance;
    final mine = bus.bookings.where((b) => b.customer.id == customerId).toList();
    // With the API, the server's list is the whole truth once it has loaded: nothing else is shown.
    final serverOnly = bus.remote && bus.remoteLoaded && !isGuestUser;
    if (mine.isEmpty && !serverOnly) return;
    var changed = _listPatients();
    for (final af in mine) {
      final copy = jsonEncode(af.toJson());
      final index = _bookings.indexWhere((b) => b.id == af.id);
      if (index == -1) {
        _bookings = [_fromServer(af), ..._bookings];
        _shown[af.id] = copy;
        changed = true;
      } else if (_shown[af.id] != copy) {
        final previous = _bookings[index];
        final next = _fromServer(af, previous);
        if (previous.status != next.status) {
          _notifications = [
            AppNotification(
              id: 'bus-${af.id}-${af.revision}',
              title: '${af.reference}: ${next.status.displayLabel}',
              body: af.events.isEmpty ? 'Your booking was updated.' : (af.events.last.note ?? 'Your booking was updated.'),
              timestamp: 'Just now',
              category: 'Booking',
              read: false,
            ),
            ..._notifications,
          ];
        }
        _bookings = [..._bookings]..[index] = next;
        if (_booking.id == previous.id) _booking = next;
        _shown[af.id] = copy;
        changed = true;
      }
      final quote = quoteDataFromAf(af);
      if (quote != null) {
        final qi = _quotes.indexWhere((q) => q.id == quote.id);
        if (qi == -1) {
          _quotes = [quote, ..._quotes];
          changed = true;
        } else if (_quotes[qi].status != quote.status || _quotes[qi].total != quote.total) {
          _quotes = [..._quotes]..[qi] = quote;
          changed = true;
        }
      }
    }
    if (serverOnly) {
      // Drop anything the server does not have (a send that failed, a request removed in the
      // database, another account's list) and keep the server's order, newest first.
      final order = <String, int>{for (var i = 0; i < mine.length; i++) mine[i].id: i};
      int? rank(BookingData b) => order[b.id] ?? order[bus.byId(b.id)?.id ?? ''];
      final kept = _bookings.where((b) => rank(b) != null).toList()
        ..sort((a, b) => (rank(a) ?? -1).compareTo(rank(b) ?? -1));
      final ids = kept.map((b) => b.id).toList();
      if (ids.length != _bookings.length || !_sameOrder(ids, _bookings.map((b) => b.id).toList())) {
        _bookings = kept;
        changed = true;
      }
      final quoteRefs = {for (final af in mine) af.reference};
      final quotesKept = _quotes.where((q) => quoteRefs.contains(q.bookingRef)).toList();
      if (quotesKept.length != _quotes.length) {
        _quotes = quotesKept;
        changed = true;
      }
    }
    if (_pickHomeBooking()) changed = true;
    if (changed) notifyListeners();
  }

  static bool _sameOrder(List<String> a, List<String> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }

  void signInAsGuest() {
    isGuestUser = true;
    userName = 'Guest';
    setTab(MainTab.home);
  }

  /// Adds the gate or landmark note to the pickup, where the crew sees it. The driver and Operations are notified.
  Future<bool> sendPickupNote(String bookingId, String note) async {
    final text = note.trim();
    final saved = await AfBus.instance.update(
      bookingId,
      (b) => b.pickup = b.pickup.copyWith(landmark: text),
      event: AfEvent(type: 'PICKUP_NOTE', actorRole: 'CUSTOMER', actorId: customerId, note: text),
    );
    return saved != null;
  }

  /// Ends every session of this account on the server, then signs out here.
  Future<String?> signOutEverywhere() async {
    if (AfApi.configured && AfSession.accessToken != null) {
      try {
        await AfApi.authed('POST', '/api/v1/auth/logout-all');
      } on AfApiException catch (e) {
        return e.message;
      }
    }
    signOutToAuth();
    return null;
  }

  /// Binds this app to a signed-in customer (after first-booking sign-up or sign-in).
  void adoptAccount(AfAccount account) {
    AfSession.start(account);
    isGuestUser = false;
    userName = account.name.isEmpty ? 'Customer' : account.name;
    customerId = account.subjectId;
    userEmail = account.email;
    if (account.phone != null && account.phone!.isNotEmpty) userMobile = account.phone!;
    notifyListeners();
    loadFromServer();
  }

  void signOutToAuth() {
    if (isGuestUser && AfSession.signInScreenBuilder != null) {
      AfSession.signOut();
      return;
    }
    if (AfSession.current != null) {
      AfSession.signOut();
      return;
    }
    navigateTo(AppScreen.welcomeAuth);
  }
}

class AppScope extends InheritedNotifier<AppState> {
  const AppScope({
    super.key,
    required AppState notifier,
    required super.child,
  }) : super(notifier: notifier);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope.of() called outside AppScope');
    return scope!.notifier!;
  }

  static AppState read(BuildContext context) {
    final element = context.getElementForInheritedWidgetOfExactType<AppScope>();
    final widget = element?.widget as AppScope?;
    assert(widget != null, 'AppScope.read() called outside AppScope');
    return widget!.notifier!;
  }
}
