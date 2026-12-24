import 'app_screen.dart';

enum BookingStatus {
  pendingReview,
  inReview,
  awaitingAcceptance,
  quoteReady,
  quoteAccepted,
  paymentDue,
  paymentConfirmed,
  scheduled,
  enRoute,
  arrived,
  pickedUp,
  inTransit,
  completed,
  cancellationPending,
  cancelled,
}

extension BookingStatusX on BookingStatus {
  String get rawValue {
    switch (this) {
      case BookingStatus.pendingReview:
        return 'pending_review';
      case BookingStatus.inReview:
        return 'in_review';
      case BookingStatus.awaitingAcceptance:
        return 'awaiting_acceptance';
      case BookingStatus.quoteReady:
        return 'quote_ready';
      case BookingStatus.quoteAccepted:
        return 'quote_accepted';
      case BookingStatus.paymentDue:
        return 'payment_due';
      case BookingStatus.paymentConfirmed:
        return 'payment_confirmed';
      case BookingStatus.scheduled:
        return 'scheduled';
      case BookingStatus.enRoute:
        return 'en_route';
      case BookingStatus.arrived:
        return 'arrived';
      case BookingStatus.pickedUp:
        return 'picked_up';
      case BookingStatus.inTransit:
        return 'in_transit';
      case BookingStatus.completed:
        return 'completed';
      case BookingStatus.cancellationPending:
        return 'cancellation_pending';
      case BookingStatus.cancelled:
        return 'cancelled';
    }
  }

  String get displayLabel {
    switch (this) {
      case BookingStatus.pendingReview:
        return 'Request received';
      case BookingStatus.inReview:
        return 'In review';
      case BookingStatus.awaitingAcceptance:
        return 'Awaiting acceptance';
      case BookingStatus.quoteReady:
        return 'Quote ready';
      case BookingStatus.quoteAccepted:
        // From here the request has an af_bookings row (booking_status 'confirmed').
        return 'Booking confirmed';
      case BookingStatus.paymentDue:
        return 'Payment due';
      case BookingStatus.paymentConfirmed:
        return 'Payment confirmed';
      case BookingStatus.scheduled:
        return 'Scheduled';
      case BookingStatus.enRoute:
        return 'En route';
      case BookingStatus.arrived:
        return 'At pickup';
      case BookingStatus.pickedUp:
        return 'Picked up';
      case BookingStatus.inTransit:
        return 'In transit';
      case BookingStatus.completed:
        return 'Completed';
      case BookingStatus.cancellationPending:
        return 'Cancellation requested';
      case BookingStatus.cancelled:
        return 'Cancelled';
    }
  }

  bool get isLiveTrackingStage =>
      this == BookingStatus.enRoute ||
      this == BookingStatus.arrived ||
      this == BookingStatus.pickedUp ||
      this == BookingStatus.inTransit;

  bool get isEnRouteLocked =>
      this == BookingStatus.enRoute ||
      this == BookingStatus.arrived ||
      this == BookingStatus.pickedUp ||
      this == BookingStatus.inTransit;
}

enum ServiceId {
  road,
  air,
  train,
  pediatric,
  deadbody,
  home,
  rehab,
}

extension ServiceIdX on ServiceId {
  String get rawValue => name;
  String get displayName {
    switch (this) {
      case ServiceId.road:
        return 'Road Ambulance';
      case ServiceId.air:
        return 'Air Ambulance';
      case ServiceId.train:
        return 'Train Ambulance';
      case ServiceId.pediatric:
        return 'Pediatric Ambulance Service';
      case ServiceId.deadbody:
        return 'Transfer after death';
      case ServiceId.home:
        return 'Home Care';
      case ServiceId.rehab:
        return 'Rehabilitation';
    }
  }
}

enum CapabilityRequested {
  bls,
  als,
  icu,
  nicu,
  unsure,
}

extension CapabilityRequestedX on CapabilityRequested {
  String get rawValue => name;
  String get displayName {
    switch (this) {
      case CapabilityRequested.bls:
        return 'Basic Life Support';
      case CapabilityRequested.als:
        return 'Advanced Life Support';
      case CapabilityRequested.icu:
        return 'ICU Ambulance';
      case CapabilityRequested.nicu:
        return 'Neonatal (NICU) Ambulance';
      case CapabilityRequested.unsure:
        return 'Customer Care Recommended';
    }
  }
}

enum OxygenMethod {
  nasal,
  mask,
  unsure,
}

enum ProviderType {
  organization,
  independentClinician,
}

enum ProviderCategory {
  rehab,
  nursing,
  physiotherapy,
  elderCare,
  doctorVisit,
  speechTherapy,
  all,
}

enum ConsentStatus {
  notRequested,
  requested,
  pending,
  granted,
  declined,
}

enum CareVisitStatus {
  requested,
  inCoordination,
  scheduled,
  confirmed,
  inProgress,
  completed,
  cancelled,
}

class PatientInfo {
  final String name;
  final String age;
  final String gender;
  final String relationship;
  final String medicalNeeds;
  final String emergencyContact;

  const PatientInfo({
    required this.name,
    required this.age,
    required this.gender,
    required this.relationship,
    this.medicalNeeds = '',
    required this.emergencyContact,
  });
}

class LocationInfo {
  final String address;
  final String city;
  final String pincode;
  final String? landmark;
  final double? lat;
  final double? lng;

  const LocationInfo({
    required this.address,
    required this.city,
    required this.pincode,
    this.landmark,
    this.lat,
    this.lng,
  });
}

class CareProvider {
  final String id;
  final String name;
  final ProviderType providerType;
  final ProviderCategory category;
  final List<String> homeServiceCategories;
  final List<String> rehabCategories;
  final String? professionalRole;
  final String? title;
  final String tagline;
  final String qualificationOrType;
  final int? experienceYears;
  final String about;
  final String city;
  final String area;
  final String? address;
  final String? pincode;
  final String phone;
  final String phoneTel;
  final String? email;
  final String? website;
  final bool verified;
  final String? verifiedAt;
  final double? rating;
  final bool homeVisits;
  final List<String> languages;
  final List<String> servicesOffered;
  final List<String> facilities;
  final List<Map<String, String>> hours;
  final String? doctorReferral;
  final Map<String, List<String>>? homeVisitSlots;
  /// Home visit fare in rupees for the first hour, set by the provider (null: quoted per visit).
  final int? visitFee;
  /// Fare for each hour after the first (server default: half the first hour).
  final int? extraHourFee;
  /// The customer app's Home Care group: doctor, nurse, lab, attendant, dietitian or equipment_delivery.
  final String? homeCareGroup;

  const CareProvider({
    required this.id,
    required this.name,
    required this.providerType,
    required this.category,
    this.homeServiceCategories = const [],
    this.rehabCategories = const [],
    this.professionalRole,
    this.title,
    required this.tagline,
    required this.qualificationOrType,
    this.experienceYears,
    required this.about,
    required this.city,
    required this.area,
    this.address,
    this.pincode,
    required this.phone,
    required this.phoneTel,
    this.email,
    this.website,
    required this.verified,
    this.verifiedAt,
    this.rating,
    required this.homeVisits,
    required this.languages,
    required this.servicesOffered,
    this.facilities = const [],
    this.hours = const [],
    this.doctorReferral,
    this.homeVisitSlots,
    this.visitFee,
    this.extraHourFee,
    this.homeCareGroup,
  });

  /// Estimated fare for a visit of [hours] hours: first hour + each extra hour.
  int? fareFor(int hours) {
    final first = visitFee;
    if (first == null) return null;
    final extra = extraHourFee ?? ((first / 20).round() * 10);
    return first + (hours < 1 ? 0 : hours - 1) * extra;
  }

  String get initials {
    final cleaned = name.replaceAll(RegExp(r'^(Dr\.|Dr|Mr\.|Mr|Ms\.|Ms|Mrs\.|Mrs|Nurse|Sister|Attendant|Dt\.)\s*', caseSensitive: false), '');
    final parts = cleaned
        .split(RegExp(r'[\s,]+'))
        .where((w) => w.isNotEmpty && !['&', 'and', 'the', 'of', 'md', 'dnb', 'rn', 'gnm', 'rd', 'pt', 'b.pharm', 'mlt', 'bme', 'gda', 'maslp', 'b.sc'].contains(w.toLowerCase()))
        .take(2)
        .toList();
    if (parts.isEmpty) return name.isNotEmpty ? name[0].toUpperCase() : 'P';
    return parts.map((e) => e[0].toUpperCase()).join();
  }
}

class RehabCenter {
  final String id;
  final String city;
  final String name;
  final String tagline;
  final String about;
  final String area;
  final String address;
  final String pincode;
  final double? lat;
  final double? lng;
  final String phone;
  final String phoneTel;
  final String? altPhone;
  final String? email;
  final String? website;
  final List<Map<String, String>> hours;
  final List<String> imageAlts;
  final List<String> focusAreas;
  final List<String> rehabCategories;
  final List<Map<String, String>> programmes;
  final List<String> facilities;
  final List<String> languages;
  final bool homeVisits;
  final String doctorReferral;
  final bool verified;
  final String? verifiedAt;
  final double? rating;

  const RehabCenter({
    required this.id,
    required this.city,
    required this.name,
    required this.tagline,
    required this.about,
    required this.area,
    required this.address,
    required this.pincode,
    this.lat,
    this.lng,
    required this.phone,
    required this.phoneTel,
    this.altPhone,
    this.email,
    this.website,
    required this.hours,
    this.imageAlts = const [],
    required this.focusAreas,
    this.rehabCategories = const [],
    required this.programmes,
    required this.facilities,
    required this.languages,
    required this.homeVisits,
    required this.doctorReferral,
    required this.verified,
    this.verifiedAt,
    this.rating,
  });
}

class ConsentRecord {
  final ConsentStatus status;
  final String version;
  final String? requestedAt;
  final String? updatedAt;
  final String? providerId;
  final String? providerName;
  final String purpose;
  final List<String> dataScope;
  final String? declineReason;

  const ConsentRecord({
    required this.status,
    required this.version,
    this.requestedAt,
    this.updatedAt,
    this.providerId,
    this.providerName,
    required this.purpose,
    required this.dataScope,
    this.declineReason,
  });

  ConsentRecord copyWith({
    ConsentStatus? status,
    String? updatedAt,
    String? declineReason,
  }) {
    return ConsentRecord(
      status: status ?? this.status,
      version: version,
      requestedAt: requestedAt,
      updatedAt: updatedAt ?? this.updatedAt,
      providerId: providerId,
      providerName: providerName,
      purpose: purpose,
      dataScope: dataScope,
      declineReason: declineReason ?? this.declineReason,
    );
  }
}

class CareVisitInfo {
  final String id;
  final String providerId;
  final String providerName;
  final ProviderType providerType;
  final String? clinicianName;
  final String? clinicianPhone;
  final CareVisitStatus status;
  final String scheduledDate;
  final String scheduledTimeWindow;
  final String serviceAddress;
  final String? customerSummary;
  final String? summaryNotes;
  final String? nextRecommendedVisit;
  final String permittedContactPhone;
  final String lastUpdated;

  const CareVisitInfo({
    required this.id,
    required this.providerId,
    required this.providerName,
    required this.providerType,
    this.clinicianName,
    this.clinicianPhone,
    required this.status,
    required this.scheduledDate,
    required this.scheduledTimeWindow,
    required this.serviceAddress,
    this.customerSummary,
    this.summaryNotes,
    this.nextRecommendedVisit,
    required this.permittedContactPhone,
    required this.lastUpdated,
  });
}

class QuoteData {
  final String id;
  final String bookingRef;
  final String revision;
  final String serviceTitle;
  final ServiceId serviceType;
  final String status; // pending, accepted, declined, expired, superseded
  final String issuedAt;
  final String validUntil;
  final int baseFare;
  final int? distanceKm;
  final int? distanceFare;
  final int? equipmentFare;
  final int subtotal;
  final int tax;
  final int total;
  final String terms;

  const QuoteData({
    required this.id,
    required this.bookingRef,
    required this.revision,
    required this.serviceTitle,
    required this.serviceType,
    required this.status,
    required this.issuedAt,
    required this.validUntil,
    required this.baseFare,
    this.distanceKm,
    this.distanceFare,
    this.equipmentFare,
    required this.subtotal,
    required this.tax,
    required this.total,
    required this.terms,
  });

  QuoteData copyWith({String? status}) {
    return QuoteData(
      id: id,
      bookingRef: bookingRef,
      revision: revision,
      serviceTitle: serviceTitle,
      serviceType: serviceType,
      status: status ?? this.status,
      issuedAt: issuedAt,
      validUntil: validUntil,
      baseFare: baseFare,
      distanceKm: distanceKm,
      distanceFare: distanceFare,
      equipmentFare: equipmentFare,
      subtotal: subtotal,
      tax: tax,
      total: total,
      terms: terms,
    );
  }
}

class InvoiceData {
  final String id;
  final String invoiceNumber;
  final String bookingRef;
  final String issuedAt;
  final String? paidAt;
  final String issuerName;
  final String issuerGstin;
  final String customerName;
  final String serviceTitle;
  final int subtotal;
  final int gstRate;
  final int gstAmount;
  final int totalAmount;
  final String status; // paid, due, refunded
  final String pdfFilename;

  const InvoiceData({
    required this.id,
    required this.invoiceNumber,
    required this.bookingRef,
    required this.issuedAt,
    this.paidAt,
    required this.issuerName,
    required this.issuerGstin,
    required this.customerName,
    required this.serviceTitle,
    required this.subtotal,
    required this.gstRate,
    required this.gstAmount,
    required this.totalAmount,
    required this.status,
    required this.pdfFilename,
  });
}

class PaymentTransaction {
  final String id;
  final String transactionRef;
  final String bookingRef;
  final String serviceTitle;
  final int amount;
  final String method;
  final String timestamp;
  final String status; // success, failed, pending, refunded
  final String gatewayRef;
  final String receiptNumber;
  final String? refundStatus;
  final int? refundAmount;
  final String? refundReason;
  final String? refundRef;
  final String? refundDate;

  const PaymentTransaction({
    required this.id,
    required this.transactionRef,
    required this.bookingRef,
    required this.serviceTitle,
    required this.amount,
    required this.method,
    required this.timestamp,
    required this.status,
    required this.gatewayRef,
    required this.receiptNumber,
    this.refundStatus,
    this.refundAmount,
    this.refundReason,
    this.refundRef,
    this.refundDate,
  });
}

class SupportCase {
  final String id;
  final String caseNumber;
  final String category;
  final String subject;
  final String? linkedBookingRef;
  final String createdAt;
  final String status;
  final String lastMessage;
  final String assignedTeam;

  const SupportCase({
    required this.id,
    required this.caseNumber,
    required this.category,
    required this.subject,
    this.linkedBookingRef,
    required this.createdAt,
    required this.status,
    required this.lastMessage,
    required this.assignedTeam,
  });
}

class DriverAssignment {
  final String driverName;
  final double driverRating;

  /// Trips the driver has completed; null when the server did not say.
  final int? completedTrips;
  final String vehiclePlate;
  final String supportType;
  final int etaMinutes;
  final String lastUpdated;

  /// The driver accepted the trip in the Driver app (their phone now shares its location with this booking).
  final bool accepted;

  const DriverAssignment({
    required this.driverName,
    required this.driverRating,
    this.completedTrips,
    required this.vehiclePlate,
    required this.supportType,
    required this.etaMinutes,
    required this.lastUpdated,
    this.accepted = false,
  });
}

class BookingQuoteSummary {
  final String revision;
  final String validUntil;
  final int baseFare;
  final int? distanceKm;
  final int? distanceFare;
  final int? equipmentFare;
  final int subtotal;
  final int tax;
  final int total;

  const BookingQuoteSummary({
    required this.revision,
    required this.validUntil,
    required this.baseFare,
    this.distanceKm,
    this.distanceFare,
    this.equipmentFare,
    required this.subtotal,
    required this.tax,
    required this.total,
  });
}

class BookingPaymentSummary {
  final int amount;
  final String methodMask;
  final String transactionId;
  final String paidAt;

  const BookingPaymentSummary({
    required this.amount,
    required this.methodMask,
    required this.transactionId,
    required this.paidAt,
  });
}

class BookingProviderSummary {
  final String id;
  final String name;
  final ProviderType providerType;
  final ProviderCategory category;
  final String? role;
  final String? qualification;
  final String phone;
  final String area;
  final String? city;
  final String? address;
  final bool homeVisits;

  const BookingProviderSummary({
    required this.id,
    required this.name,
    required this.providerType,
    required this.category,
    this.role,
    this.qualification,
    required this.phone,
    required this.area,
    this.city,
    this.address,
    required this.homeVisits,
  });
}

class BookingRehabCenterSummary {
  final String id;
  final String name;
  final String area;
  final String? city;
  final String phone;
  final String? address;
  final String? fallbackPlan;

  const BookingRehabCenterSummary({
    required this.id,
    required this.name,
    required this.area,
    this.city,
    required this.phone,
    this.address,
    this.fallbackPlan,
  });
}

class BookingData {
  final String id;
  final String reference;
  final String createdAt;
  final String lastUpdated;
  final ServiceId serviceType;
  final CapabilityRequested capabilityRequested;
  final CapabilityRequested? confirmedTier;
  final bool oxygenThroughout;
  final OxygenMethod? oxygenMethod;
  final String? selectedCapability;
  final bool isUrgent;
  final String? scheduledTime;
  final PatientInfo patient;
  final LocationInfo pickup;
  final LocationInfo destination;
  final BookingStatus status;
  final String? serviceName;
  final BookingProviderSummary? provider;
  final ConsentRecord? consent;
  final CareVisitInfo? careVisit;
  final BookingQuoteSummary? quote;
  final BookingPaymentSummary? payment;
  final DriverAssignment? assignment;
  final BookingRehabCenterSummary? rehabCenter;

  const BookingData({
    required this.id,
    required this.reference,
    required this.createdAt,
    required this.lastUpdated,
    required this.serviceType,
    required this.capabilityRequested,
    this.confirmedTier,
    this.oxygenThroughout = false,
    this.oxygenMethod,
    this.selectedCapability,
    this.isUrgent = false,
    this.scheduledTime,
    required this.patient,
    required this.pickup,
    required this.destination,
    required this.status,
    this.serviceName,
    this.provider,
    this.consent,
    this.careVisit,
    this.quote,
    this.payment,
    this.assignment,
    this.rehabCenter,
  });

  String get formattedPrivatePatientName {
    final fullName = patient.name.trim();
    if (fullName.isEmpty) return 'Patient';
    final parts = fullName.split(RegExp(r'\s+'));
    if (parts.length > 1) {
      return '${parts.first} ${parts.last[0]}.';
    }
    return fullName;
  }

  BookingData copyWith({
    String? id,
    String? reference,
    BookingStatus? status,
    String? lastUpdated,
    DriverAssignment? assignment,
    BookingQuoteSummary? quote,
    BookingPaymentSummary? payment,
    bool clearPayment = false,
    ConsentRecord? consent,
    BookingProviderSummary? provider,
    BookingRehabCenterSummary? rehabCenter,
  }) {
    return BookingData(
      id: id ?? this.id,
      reference: reference ?? this.reference,
      createdAt: createdAt,
      lastUpdated: lastUpdated ?? this.lastUpdated,
      serviceType: serviceType,
      capabilityRequested: capabilityRequested,
      confirmedTier: confirmedTier,
      oxygenThroughout: oxygenThroughout,
      oxygenMethod: oxygenMethod,
      selectedCapability: selectedCapability,
      isUrgent: isUrgent,
      scheduledTime: scheduledTime,
      patient: patient,
      pickup: pickup,
      destination: destination,
      status: status ?? this.status,
      serviceName: serviceName,
      provider: provider ?? this.provider,
      consent: consent ?? this.consent,
      careVisit: careVisit,
      quote: quote ?? this.quote,
      payment: clearPayment ? null : (payment ?? this.payment),
      assignment: assignment ?? this.assignment,
      rehabCenter: rehabCenter ?? this.rehabCenter,
    );
  }
}

class AppNotification {
  final String id;
  final String title;
  final String body;
  final String timestamp;
  final String category; // Booking, Quote, Payment, Assignment, Support
  final bool read;
  final AppScreen? targetScreen;

  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.timestamp,
    required this.category,
    required this.read,
    this.targetScreen,
  });

  AppNotification copyWith({bool? read}) {
    return AppNotification(
      id: id,
      title: title,
      body: body,
      timestamp: timestamp,
      category: category,
      read: read ?? this.read,
      targetScreen: targetScreen,
    );
  }
}

class SavedLocation {
  final String id;
  final String title;
  final String address;
  final String city;
  final String pincode;
  final bool isDefault;

  const SavedLocation({
    required this.id,
    required this.title,
    required this.address,
    required this.city,
    required this.pincode,
    this.isDefault = false,
  });
}

class SavedPatient {
  final String id;
  final String name;
  final String age;
  final String gender;
  final String relationship;
  final String mobilityNotes;

  const SavedPatient({
    required this.id,
    required this.name,
    required this.age,
    required this.gender,
    required this.relationship,
    required this.mobilityNotes,
  });
}

class EmergencyContact {
  final String id;
  final String name;
  final String relation;
  final String phone;
  final bool primary;

  const EmergencyContact({
    required this.id,
    required this.name,
    required this.relation,
    required this.phone,
    this.primary = false,
  });
}

class WizardDraft {
  final ServiceId serviceType;
  final CapabilityRequested? capabilityRequested;
  final bool oxygenThroughout;
  final OxygenMethod? oxygenMethod;
  final String? selectedCapability;
  final bool isUrgent;
  final String? plannedDate;
  final String? plannedTime;
  final String patientName;
  final String patientAge;
  final String patientGender;
  final String patientRelationship;
  final String patientMedicalNeeds;
  final String emergencyContact;
  final String pickupAddress;
  final String pickupCity;
  final String pickupPincode;
  final String pickupLandmark;
  final String destinationAddress;
  final String destinationCity;
  final String destinationPincode;
  final String destinationLandmark;
  final bool acknowledgedReviewOnly;

  const WizardDraft({
    this.serviceType = ServiceId.road,
    this.capabilityRequested,
    this.oxygenThroughout = false,
    this.oxygenMethod,
    this.selectedCapability,
    this.isUrgent = true,
    this.plannedDate = '',
    this.plannedTime = '',
    this.patientName = '',
    this.patientAge = '',
    this.patientGender = '',
    this.patientRelationship = '',
    this.patientMedicalNeeds = '',
    this.emergencyContact = '',
    this.pickupAddress = '',
    this.pickupCity = 'Hyderabad',
    this.pickupPincode = '',
    this.pickupLandmark = '',
    this.destinationAddress = '',
    this.destinationCity = 'Hyderabad',
    this.destinationPincode = '',
    this.destinationLandmark = '',
    this.acknowledgedReviewOnly = false,
  });

  WizardDraft copyWith({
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
    return WizardDraft(
      serviceType: serviceType ?? this.serviceType,
      capabilityRequested: capabilityRequested ?? this.capabilityRequested,
      oxygenThroughout: oxygenThroughout ?? this.oxygenThroughout,
      oxygenMethod: oxygenMethod ?? this.oxygenMethod,
      selectedCapability: selectedCapability ?? this.selectedCapability,
      isUrgent: isUrgent ?? this.isUrgent,
      plannedDate: plannedDate ?? this.plannedDate,
      plannedTime: plannedTime ?? this.plannedTime,
      patientName: patientName ?? this.patientName,
      patientAge: patientAge ?? this.patientAge,
      patientGender: patientGender ?? this.patientGender,
      patientRelationship: patientRelationship ?? this.patientRelationship,
      patientMedicalNeeds: patientMedicalNeeds ?? this.patientMedicalNeeds,
      emergencyContact: emergencyContact ?? this.emergencyContact,
      pickupAddress: pickupAddress ?? this.pickupAddress,
      pickupCity: pickupCity ?? this.pickupCity,
      pickupPincode: pickupPincode ?? this.pickupPincode,
      pickupLandmark: pickupLandmark ?? this.pickupLandmark,
      destinationAddress: destinationAddress ?? this.destinationAddress,
      destinationCity: destinationCity ?? this.destinationCity,
      destinationPincode: destinationPincode ?? this.destinationPincode,
      destinationLandmark: destinationLandmark ?? this.destinationLandmark,
      acknowledgedReviewOnly: acknowledgedReviewOnly ?? this.acknowledgedReviewOnly,
    );
  }
}

class InquiryDraft {
  final String name;
  final String mobile;
  final String message;
  final String preferredTime;

  const InquiryDraft({
    this.name = '',
    this.mobile = '',
    this.message = '',
    this.preferredTime = 'Morning (9 AM - 12 PM)',
  });

  InquiryDraft copyWith({
    String? name,
    String? mobile,
    String? message,
    String? preferredTime,
  }) {
    return InquiryDraft(
      name: name ?? this.name,
      mobile: mobile ?? this.mobile,
      message: message ?? this.message,
      preferredTime: preferredTime ?? this.preferredTime,
    );
  }
}

String formatInr(int amount) {
  final str = amount.toString();
  if (str.length <= 3) return str;
  final lastThree = str.substring(str.length - 3);
  final rest = str.substring(0, str.length - 3);
  final reg = RegExp(r'\B(?=(\d{2})+(?!\d))');
  return '${rest.replaceAll(reg, ',')},$lastThree';
}


/// Placeholder for "no booking selected yet". Screens check [BookingData.id] is empty.
const BookingData kNoBooking = BookingData(
  id: '',
  reference: '',
  createdAt: '',
  lastUpdated: '',
  serviceType: ServiceId.road,
  capabilityRequested: CapabilityRequested.unsure,
  patient: PatientInfo(name: '', age: '', gender: '', relationship: '', emergencyContact: ''),
  pickup: LocationInfo(address: '', city: '', pincode: ''),
  destination: LocationInfo(address: '', city: '', pincode: ''),
  status: BookingStatus.pendingReview,
);


extension BookingLiveTracking on BookingData {
  /// The driver accepted but has not set off for the pickup yet.
  bool get driverAcceptedNotStarted => status == BookingStatus.scheduled && assignment?.accepted == true;

  /// The customer can watch the ambulance on the live map: from the moment the driver accepts until handover.
  bool get canTrackLive => status.isLiveTrackingStage || driverAcceptedNotStarted;
}
