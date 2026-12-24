import 'package:flutter/foundation.dart';

enum ProviderRole {
  doctor,
  nurse,
  lab,
  attendant,
  dietitian,
  equipment,
  rehab,
  orgStaff,
}

enum ServiceType { homeCare, rehabilitation }

enum BookingRoutingType {
  providerPool,
  customerSelected,
  centreDirect,
}

enum BookingState {
  newRequest,
  accepting,
  accepted,
  upcoming,
  inProgress,
  completed,
  cancelled,
  replacementArranging,
  replacementConfirmed,
  conflict,
  statusUnknown,
  proposed,
  confirmed,
}

enum TimelineStatus { completed, current, waiting, cancelled, attention }

enum NetworkMode { online, offline, slow }


enum Segment { newRequests, upcoming, past }

enum ServiceGroup {
  doctor,
  nurse,
  lab,
  attendant,
  dietitian,
  equipment,
  rehabilitation,
  operations,
}

extension ProviderRoleInfo on ProviderRole {
  String get label => switch (this) {
        ProviderRole.doctor => 'Doctor',
        ProviderRole.nurse => 'Nurse',
        ProviderRole.lab => 'Lab & Samples',
        ProviderRole.attendant => 'Attendant & Caregiver',
        ProviderRole.dietitian => 'Dietitian',
        ProviderRole.equipment => 'Equipment & Medicines',
        ProviderRole.rehab => 'Rehabilitation · Centre',
        ProviderRole.orgStaff => 'Operations · Organization Staff',
      };

  ServiceGroup get group => switch (this) {
        ProviderRole.doctor => ServiceGroup.doctor,
        ProviderRole.nurse => ServiceGroup.nurse,
        ProviderRole.lab => ServiceGroup.lab,
        ProviderRole.attendant => ServiceGroup.attendant,
        ProviderRole.dietitian => ServiceGroup.dietitian,
        ProviderRole.equipment => ServiceGroup.equipment,
        ProviderRole.rehab => ServiceGroup.rehabilitation,
        ProviderRole.orgStaff => ServiceGroup.operations,
      };

  bool get isDoctor => this == ProviderRole.doctor;
  bool get isRehab => this == ProviderRole.rehab;
  bool get isOrgStaff => this == ProviderRole.orgStaff;
}

extension ServiceGroupInfo on ServiceGroup {
  String get label => switch (this) {
        ServiceGroup.doctor => 'Doctor',
        ServiceGroup.nurse => 'Nurse',
        ServiceGroup.lab => 'Lab & Samples',
        ServiceGroup.attendant => 'Attendant & Caregiver',
        ServiceGroup.dietitian => 'Dietitian',
        ServiceGroup.equipment => 'Equipment & Medicines',
        ServiceGroup.rehabilitation => 'Rehabilitation (centre)',
        ServiceGroup.operations => 'Operations & Coordination',
      };

  List<String> get services => switch (this) {
        ServiceGroup.doctor => const [
            'Doctor Home Visit',
            'Medical Procedures at Home',
          ],
        ServiceGroup.nurse => const [
            'Nursing Care at Home',
            'Injection and IV Care',
            'ICU Setup at Home',
            'Specialised Nursing Care',
            'Mother & Child Care at Home',
            'Travel Nursing Support',
            'Nursing Procedures at Home',
            'Adult Vaccination at Home',
          ],
        ServiceGroup.lab => const [
            'Lab Tests at Home',
            'Health Check-ups at Home'
          ],
        ServiceGroup.attendant => const [
            'Elderly and Patient Care',
            'Trained Attendant at Home',
            'Senior Care Plan',
          ],
        ServiceGroup.dietitian => const ['Dietitian Consultation'],
        ServiceGroup.equipment => const [
            'Medical Equipment at Home',
            'Prescribed Medicine Delivery',
          ],
        ServiceGroup.rehabilitation => const ['Inpatient Rehabilitation'],
        ServiceGroup.operations => const [
            'Fleet & Staff Dispatch',
            'Roster Coordination',
          ],
      };
}

@immutable
class ProviderProfile {
  const ProviderProfile({
    required this.id,
    required this.role,
    required this.name,
    required this.initials,
    required this.coverageArea,
    required this.servicesOffered,
    this.verificationStatus = 'Verified',
    this.organizationName,
    this.details = const [],
  });

  /// Everything the server holds about this account, as label and value pairs for the Profile page.
  final List<(String, String)> details;

  final String id;
  final ProviderRole role;
  final String name;
  final String initials;
  final String coverageArea;
  final List<String> servicesOffered;
  final String verificationStatus;
  final String? organizationName;
  ServiceGroup get serviceGroup => role.group;
}

@immutable
class BookingTimelineItem {
  const BookingTimelineItem({
    required this.step,
    required this.timestamp,
    required this.status,
    this.note,
  });
  final String step;
  final String? timestamp;
  final TimelineStatus status;
  final String? note;

  BookingTimelineItem copyWith({
    String? timestamp,
    TimelineStatus? status,
    String? note,
  }) =>
      BookingTimelineItem(
        step: step,
        timestamp: timestamp ?? this.timestamp,
        status: status ?? this.status,
        note: note ?? this.note,
      );
}

@immutable
class ReleasedDetails {
  const ReleasedDetails({
    this.contactChannelAvailable = false,
    this.serviceLocationSummary,
    this.specialInstructions,
  });
  final bool contactChannelAvailable;
  final String? serviceLocationSummary;
  final String? specialInstructions;
}

@immutable
class ProviderShare {
  const ProviderShare({
    required this.providerPercent,
    required this.platformPercent,
    required this.currency,
    this.amount,
  });
  final int providerPercent;
  final int platformPercent;
  final String currency;
  final int? amount;
}

@immutable
class RehabDetails {
  const RehabDetails({
    this.proposedTimes = const [],
    this.confirmedTime,
    this.customerAgreedPaymentDirect = true,
    this.clinicalSuitabilityAssessed = true,
    this.suitabilityNotes,
  });
  final List<String> proposedTimes;
  final String? confirmedTime;
  final bool customerAgreedPaymentDirect;
  final bool clinicalSuitabilityAssessed;
  final String? suitabilityNotes;

  RehabDetails copyWith({
    List<String>? proposedTimes,
    String? confirmedTime,
    bool? clinicalSuitabilityAssessed,
    String? suitabilityNotes,
  }) =>
      RehabDetails(
        proposedTimes: proposedTimes ?? this.proposedTimes,
        confirmedTime: confirmedTime ?? this.confirmedTime,
        customerAgreedPaymentDirect: customerAgreedPaymentDirect,
        clinicalSuitabilityAssessed:
            clinicalSuitabilityAssessed ?? this.clinicalSuitabilityAssessed,
        suitabilityNotes: suitabilityNotes ?? this.suitabilityNotes,
      );
}


@immutable
class Booking {
  Booking({
    required this.id,
    required this.type,
    required this.group,
    required this.serviceName,
    required this.title,
    required this.summary,
    required this.state,
    required this.requestedDate,
    required this.dateLabel,
    required this.requestedTimeWindow,
    required DateTime startAtUtc,
    required DateTime endAtUtc,
    required this.broadArea,
    required this.bookingReference,
    required this.routingType,
    required this.priceBasisValid,
    required this.timeline,
    this.schedulingConstraint,
    this.doctorSelected = false,
    this.targetProviderId,
    this.offlineSyncPending = false,
    this.share,
    this.releasedDetails,
    this.rehabDetails,
    this.expiryTime,
  })  : startAtUtc = startAtUtc.toUtc(),
        endAtUtc = endAtUtc.toUtc();

  final ServiceType type;
  final String id;
  final ServiceGroup group;
  final String serviceName;
  final String title;
  final String summary;
  final BookingState state;
  final String requestedDate;
  final String dateLabel;
  final String requestedTimeWindow;
  final DateTime startAtUtc;
  final DateTime endAtUtc;
  final String broadArea;
  final String bookingReference;
  final String? schedulingConstraint;
  final bool doctorSelected;
  final String? targetProviderId;
  final BookingRoutingType routingType;
  final bool offlineSyncPending;
  final ProviderShare? share;
  final bool priceBasisValid;
  final ReleasedDetails? releasedDetails;
  final List<BookingTimelineItem> timeline;
  final RehabDetails? rehabDetails;
  final String? expiryTime;

  Booking copyWith({
    BookingState? state,
    bool? offlineSyncPending,
    ReleasedDetails? releasedDetails,
    List<BookingTimelineItem>? timeline,
    RehabDetails? rehabDetails,
    String? dateLabel,
  }) =>
      Booking(
        id: id,
        type: type,
        group: group,
        serviceName: serviceName,
        title: title,
        summary: summary,
        state: state ?? this.state,
        requestedDate: requestedDate,
        dateLabel: dateLabel ?? this.dateLabel,
        requestedTimeWindow: requestedTimeWindow,
        startAtUtc: startAtUtc,
        endAtUtc: endAtUtc,
        broadArea: broadArea,
        bookingReference: bookingReference,
        schedulingConstraint: schedulingConstraint,
        doctorSelected: doctorSelected,
        targetProviderId: targetProviderId,
        routingType: routingType,
        offlineSyncPending: offlineSyncPending ?? this.offlineSyncPending,
        share: share,
        priceBasisValid: priceBasisValid,
        releasedDetails: releasedDetails ?? this.releasedDetails,
        timeline: timeline ?? this.timeline,
        rehabDetails: rehabDetails ?? this.rehabDetails,
        expiryTime: expiryTime,
      );
}

@immutable
class NotificationItem {
  const NotificationItem({
    required this.id,
    required this.title,
    required this.description,
    required this.timestamp,
    required this.read,
    this.bookingId,
    this.group,
    this.targetProviderId,
  });
  final String id;
  final String title;
  final String description;
  final String timestamp;
  final bool read;
  final String? bookingId;
  final ServiceGroup? group;
  final String? targetProviderId;
  NotificationItem copyWith({bool? read}) => NotificationItem(
        id: id,
        title: title,
        description: description,
        timestamp: timestamp,
        read: read ?? this.read,
        bookingId: bookingId,
        group: group,
        targetProviderId: targetProviderId,
      );
}


