import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../auth/af_session.dart';
import '../../shared/af_bus.dart';
import '../../shared/af_contract.dart';
import '../../shared/af_slot_time.dart';
import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';
import '../domain/models.dart';

@immutable
class AppState {
  AppState({
    this.role = ProviderRole.doctor,
    List<Booking>? bookings,
    List<NotificationItem>? notifications,
    this.segment = Segment.newRequests,
    this.serviceFilter = 'all',
    String? selectedDate,
    this.serverProfile,
    this.network = NetworkMode.online,
    this.dataStale = false,
    this.lastUpdated = 'just now',
    this.accepting = false,
    this.acceptOutcome,
    this.acceptFailure,
    this.toast,
  }) : bookings = bookings ?? const [],
       notifications = notifications ?? const [],
       selectedDate = selectedDate ?? DateTime.now().toIso8601String().split('T').first;

  /// The provider's own record from the API (GET /providers/me). Null until it loads.
  final ProviderProfile? serverProfile;

  final ProviderRole role;
  final List<Booking> bookings;
  final List<NotificationItem> notifications;
  final Segment segment;
  final String serviceFilter;
  final String selectedDate;
  final NetworkMode network;
  final bool dataStale;
  final String lastUpdated;
  final bool accepting;
  final String? acceptOutcome;
  final String? acceptFailure;
  final String? toast;

  ProviderProfile get profile => serverProfile ?? _profileFromSignIn(role);
  bool get isOnline => network != NetworkMode.offline;
  int get unreadCount => scopedNotifications.where((item) => !item.read).length;
  List<Booking> get scopedBookings => bookings
      .where((booking) {
        if (role == ProviderRole.orgStaff) return true;
        if (booking.group != profile.serviceGroup) return false;
        if (booking.targetProviderId != null &&
            booking.targetProviderId != profile.id) {
          return false;
        }
        return true;
      })
      .toList(growable: false);
  List<NotificationItem> get scopedNotifications => notifications
      .where((item) {
        if (role == ProviderRole.orgStaff) return true;
        if (item.targetProviderId != null &&
            item.targetProviderId != profile.id) {
          return false;
        }
        return item.group == null || item.group == profile.serviceGroup;
      })
      .toList(growable: false);

  bool get canAcceptHomeCare =>
      role != ProviderRole.rehab && role != ProviderRole.orgStaff;
  bool get canCancelHomeCare => role == ProviderRole.doctor;
  bool get canRespondRehab => role == ProviderRole.rehab;
  bool get canViewTeam =>
      role == ProviderRole.rehab || role == ProviderRole.orgStaff;
  bool get canReportIssue => true;
  bool get canStartVisit => canAcceptHomeCare;
  bool get canCompleteVisit => canAcceptHomeCare;

  AppState copyWith({
    ProviderRole? role,
    List<Booking>? bookings,
    List<NotificationItem>? notifications,
    Segment? segment,
    String? serviceFilter,
    String? selectedDate,
    NetworkMode? network,
    bool? dataStale,
    String? lastUpdated,
    bool? accepting,
    String? acceptOutcome,
    String? acceptFailure,
    String? toast,
    ProviderProfile? serverProfile,
    bool clearToast = false,
    bool clearAcceptResult = false,
  }) => AppState(
    role: role ?? this.role,
    bookings: bookings ?? this.bookings,
    notifications: notifications ?? this.notifications,
    segment: segment ?? this.segment,
    serviceFilter: serviceFilter ?? this.serviceFilter,
    selectedDate: selectedDate ?? this.selectedDate,
    network: network ?? this.network,
    dataStale: dataStale ?? this.dataStale,
    lastUpdated: lastUpdated ?? this.lastUpdated,
    accepting: accepting ?? this.accepting,
    acceptOutcome: clearAcceptResult
        ? null
        : (acceptOutcome ?? this.acceptOutcome),
    acceptFailure: clearAcceptResult
        ? null
        : (acceptFailure ?? this.acceptFailure),
    toast: clearToast ? null : (toast ?? this.toast),
    serverProfile: serverProfile ?? this.serverProfile,
  );
}

/// Until /providers/me answers: only what the sign-in told us.
ProviderProfile _profileFromSignIn(ProviderRole role) {
  final account = AfSession.current;
  final name = account?.name ?? '';
  return ProviderProfile(
    id: account?.subjectId ?? '',
    role: role,
    name: name,
    initials: _initials(name),
    coverageArea: '',
    servicesOffered: const [],
    verificationStatus: '',
  );
}

String _initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).take(2);
  return parts.isEmpty ? '?' : parts.map((p) => p[0].toUpperCase()).join();
}

final appStateProvider = StateNotifierProvider<AppController, AppState>(
  (ref) => AppController(),
);

class AppController extends StateNotifier<AppState> {
  AppController({ProviderRole role = ProviderRole.doctor, AfBus? bus})
      // A named parameter cannot be private (this._bus) on the Dart versions this app supports.
      // ignore: prefer_initializing_formals
      : _bus = bus,
        super(AppState(role: role)) {
    final b = _bus;
    if (b != null) {
      b.addListener(_syncFromBus);
      b.ready.then((_) => _syncFromBus());
      b.notificationPings.addListener(_loadNotifications);
    }
    if (AfApi.configured && AfSession.accessToken != null) {
      loadFromServer();
    }
  }

  /// Loads the provider's own record and notifications. Lists stay empty when the server has nothing.
  Future<void> loadFromServer() => Future.wait([_loadProfile(), _loadNotifications()]);

  Future<void> _loadProfile() async {
    try {
      final r = await AfAppData.providerMe();
      if (!mounted) return;
      final prof = r['professional'] is Map ? Map<String, dynamic>.from(r['professional'] as Map) : null;
      final name = '${r['name'] ?? ''}'.isEmpty ? '${r['providerName'] ?? ''}' : '${r['name']}';
      final verification = '${prof?['verification'] ?? r['verification'] ?? ''}';
      state = state.copyWith(
        serverProfile: ProviderProfile(
          id: '${r['providerId'] ?? ''}',
          role: state.role,
          name: name,
          initials: _initials(name),
          coverageArea: '${r['city'] ?? ''}',
          servicesOffered: [
            if ('${prof?['specialization'] ?? ''}'.isNotEmpty) '${prof!['specialization']}',
          ],
          verificationStatus: verification.isEmpty ? '' : verification[0].toUpperCase() + verification.substring(1),
          organizationName: '${r['providerName'] ?? ''}' == name ? null : r['providerName'] as String?,
          details: [
            for (final (label, value) in <(String, Object?)>[
              ('Mobile', r['phone']),
              ('Email', r['email']),
              ('Organisation', r['providerName']),
              ('Organisation type', r['providerType']),
              ('Address', [r['address'], r['city']].where((x) => '${x ?? ''}'.isNotEmpty).join(', ')),
              ('Centre phone', r['contactPhone']),
              ('Centre email', r['contactEmail']),
              ('Profession', prof?['type']),
              ('Qualification', prof?['qualification']),
              ('Specialisation', prof?['specialization']),
              ('Registration number', prof?['registrationNumber']),
              ('Experience', prof?['yearsOfExperience'] == null ? null : '${prof!['yearsOfExperience']} years'),
              ('Requests received', r['requests']),
              ('Accepted', r['accepted']),
              ('Completed', r['completed']),
            ])
              if ('${value ?? ''}'.trim().isNotEmpty) (label, '$value'),
          ],
        ),
        lastUpdated: 'just now',
        dataStale: false,
      );
    } on AfApiException catch (e) {
      if (mounted) showToast(e.message);
    }
  }

  Future<void> _loadNotifications() async {
    if (!AfApi.configured || AfSession.accessToken == null) return;
    try {
      final list = await AfAppData.notifications();
      if (!mounted) return;
      state = state.copyWith(notifications: [
        for (final n in list)
          NotificationItem(
            id: '${n['id']}',
            title: '${n['title'] ?? ''}',
            description: '${n['message'] ?? ''}',
            timestamp: afDisplayTime(n['createdAt'] as String?),
            read: n['read'] == true,
            bookingId: n['bookingId'] as String?,
          ),
      ]);
    } on AfApiException {
      // Keep what is shown; the next ping or refresh tries again.
    }
  }

  /// Shared booking bus; set when the provider signed in through the shared
  /// sign-in screen, so customer Home Care / Rehab requests reach them.
  final AfBus? _bus;
  final Set<String> _busIds = {};
  Timer? _toastTimer;

  bool isSharedBooking(String id) => _busIds.contains(id);

  void _syncFromBus() {
    final bus = _bus;
    if (bus == null || !mounted) return;
    final incoming = <Booking>[];
    for (final af in bus.bookings) {
      if (af.care == null) continue;
      _busIds.add(af.id);
      incoming.add(providerBookingFromAf(af));
    }
    // The server's list is the whole truth: a visit it no longer returns is gone from here too.
    _busIds.retainAll({for (final b in incoming) b.id});
    state = state.copyWith(bookings: incoming);
  }

  Future<bool> _writeCareResponse(String id, {required bool accepted, String? reason, String? slot, int? fee}) async {
    final bus = _bus;
    if (bus == null) return false;
    final profile = state.profile;
    final now = DateTime.now().toUtc().toIso8601String();
    final saved = await bus.update(
      id,
      (b) {
        b.care = b.care?.copyWith(
          fee: accepted ? fee : null,
          providerId: accepted ? profile.id : null,
          providerName: accepted ? profile.name : null,
          providerResponse: accepted ? 'ACCEPTED' : 'DECLINED',
          providerResponseAt: now,
          providerDeclineReason: reason,
          visitSlot: slot,
        );
        b.status = accepted ? AfStatus.careScheduled : AfStatus.careException;
      },
      event: AfEvent(
        type: accepted ? 'PROVIDER_ACCEPTED' : 'PROVIDER_DECLINED',
        actorRole: 'PROVIDER',
        actorId: profile.id,
        note: reason ?? slot,
      ),
    );
    return saved != null;
  }

  void showToast(String message) {
    _toastTimer?.cancel();
    state = state.copyWith(toast: message);
    _toastTimer = Timer(
      const Duration(seconds: 4),
      () => state = state.copyWith(clearToast: true),
    );
  }

  void setRole(ProviderRole role) {
    if (!kDebugMode) return;
    state = state.copyWith(role: role, serviceFilter: 'all');
  }

  void setSegment(Segment segment) => state = state.copyWith(segment: segment);
  void setServiceFilter(String value) =>
      state = state.copyWith(serviceFilter: value);
  void setDate(String value) => state = state.copyWith(selectedDate: value);
  void resetAcceptResult() => state = state.copyWith(clearAcceptResult: true);
  Booking? bookingById(String id) {
    for (final booking in state.scopedBookings) {
      if (booking.id == id) return booking;
    }
    return null;
  }

  ({bool conflict, Booking? booking, String? reason}) checkScheduleConflict(
    Booking candidate,
  ) {
    const buffer = Duration(
      minutes: 30,
    ); // Advisory hint only; server owns policy.
    for (final existing in state.scopedBookings) {
      if (existing.id == candidate.id ||
          existing.requestedDate != candidate.requestedDate) {
        continue;
      }
      const active = {
        BookingState.accepted,
        BookingState.upcoming,
        BookingState.inProgress,
        BookingState.replacementArranging,
        BookingState.replacementConfirmed,
      };
      if (!active.contains(existing.state)) continue;
      final overlap =
          candidate.startAtUtc.isBefore(existing.endAtUtc.add(buffer)) &&
          candidate.endAtUtc.isAfter(existing.startAtUtc.subtract(buffer));
      if (overlap) {
        return (
          conflict: true,
          booking: existing,
          reason:
              'Possible schedule conflict: allow a 30-minute travel buffer around your existing appointment (${existing.requestedTimeWindow}). The server must make the final decision.',
        );
      }
    }
    return (conflict: false, booking: null, reason: null);
  }

  Future<String> acceptBooking(String bookingId, {int? fee}) async {
    final target = state.bookings.where((b) => b.id == bookingId).firstOrNull;
    if (target == null ||
        !state.canAcceptHomeCare ||
        !state.scopedBookings.any((b) => b.id == bookingId) ||
        target.state != BookingState.newRequest) {
      state = state.copyWith(
        acceptOutcome: 'conflict',
        acceptFailure: 'This booking is not available to the current provider.',
      );
      return 'conflict';
    }
    if (state.network == NetworkMode.offline) {
      state = state.copyWith(
        acceptOutcome: 'offline',
        acceptFailure: 'You are offline. The booking has not been accepted. Reconnect and retry.',
      );
      showToast('Offline: booking remains unaccepted.');
      return 'offline';
    }

    if (isSharedBooking(bookingId)) {
      state = state.copyWith(accepting: true);
      final ok = await _writeCareResponse(bookingId, accepted: true, fee: fee);
      if (!ok) {
        final why = _bus?.lastError.value;
        state = state.copyWith(
          accepting: false,
          acceptOutcome: 'unavailable',
          acceptFailure: why == null ? 'The server did not confirm. The booking has not been accepted.' : 'Not accepted: $why',
        );
        return 'unavailable';
      }
      showToast('Accepted. The customer and Operations can see your confirmation.');
      state = state.copyWith(accepting: false, acceptOutcome: 'success', acceptFailure: null);
      return 'success';
    }

    state = state.copyWith(
      accepting: false,
      acceptOutcome: 'unavailable',
      acceptFailure: 'This booking is not on the server, so it cannot be accepted.',
    );
    return 'unavailable';
  }

  /// Marks the visit as started on the server (CARE_VISIT_IN_PROGRESS).
  Future<bool> startVisit(String id) => _advanceVisit(
        id,
        from: const [BookingState.accepted, BookingState.upcoming, BookingState.confirmed],
        status: AfStatus.careVisitInProgress,
        event: 'CARE_VISIT_STARTED',
        done: 'Visit started. Operations and the customer can see it.',
      );

  /// Marks the visit as completed on the server (CARE_COMPLETED).
  Future<bool> completeVisit(String id) => _advanceVisit(
        id,
        from: const [BookingState.inProgress],
        status: AfStatus.careCompleted,
        event: 'CARE_VISIT_COMPLETED',
        done: 'Visit completed. Operations and the customer can see it.',
      );

  Future<bool> _advanceVisit(
    String id, {
    required List<BookingState> from,
    required String status,
    required String event,
    required String done,
  }) async {
    final booking = state.bookings.where((item) => item.id == id).firstOrNull;
    final bus = _bus;
    if (!state.canStartVisit ||
        bus == null ||
        booking == null ||
        !isSharedBooking(id) ||
        !state.scopedBookings.any((item) => item.id == id) ||
        booking.type != ServiceType.homeCare ||
        !from.contains(booking.state)) {
      showToast('This visit is not available to the current provider.');
      return false;
    }
    if (state.network == NetworkMode.offline) {
      showToast("You're offline. Nothing was sent.");
      return false;
    }
    final saved = await bus.update(
      id,
      (b) => b.status = status,
      event: AfEvent(type: event, actorRole: 'PROVIDER', actorId: state.profile.id),
    );
    if (saved == null) {
      showToast(bus.lastError.value ?? 'The server did not accept the update. Please try again.');
      return false;
    }
    showToast(done);
    return true;
  }

  /// Sends an issue to Operations as a support ticket.
  Future<bool> reportIssue(String bookingId, String issue) async {
    if (!AfApi.configured || AfSession.accessToken == null) {
      showToast('Sign in to report an issue.');
      return false;
    }
    final booking = state.bookings.where((item) => item.id == bookingId).firstOrNull;
    try {
      await AfAppData.openTicket({
        'subject': issue,
        'description': 'Reported from the Provider app by ${state.profile.name}.',
        'category': 'provider_issue',
        'priority': 'high',
        if (booking != null) 'bookingReference': booking.bookingReference,
      });
      showToast('Issue sent to Operations.');
      return true;
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
  }

  Future<bool> cancelDoctorAppointment(String id, String reason) async {
    if (!state.canCancelHomeCare) {
      showToast('Only doctors may request Home Care appointment cancellation.');
      return false;
    }
    if (state.network == NetworkMode.offline) {
      showToast("You're offline. Cancellation was not submitted.");
      return false;
    }
    final booking = state.bookings.where((item) => item.id == id).firstOrNull;
    if (booking == null ||
        booking.type != ServiceType.homeCare ||
        !state.scopedBookings.any((item) => item.id == id)) {
      showToast('This appointment is unavailable.');
      return false;
    }
    if (!isSharedBooking(id) || !AfApi.configured) {
      showToast('This appointment is not on the server. Call the Operations desk to cancel.');
      return false;
    }
    // The server checks that this doctor accepted the visit and that it starts more than
    // 2 hours from now (India time); Operations is alerted to find a replacement.
    try {
      await AfAppData.providerCancel(id, reason);
      await _bus?.refresh();
      showToast('Appointment cancelled. Operations will arrange another doctor.');
      return true;
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
  }

  /// Proposes a new visit time; the customer must accept it before the visit moves.
  Future<bool> proposeReschedule(String id, String slot, {String? visitDate, String? reason}) async {
    if (state.network == NetworkMode.offline) {
      showToast("You're offline. The proposal was not sent.");
      return false;
    }
    if (!isSharedBooking(id) || !AfApi.configured) {
      showToast('This visit is not on the server. Call the Operations desk to move it.');
      return false;
    }
    try {
      await AfAppData.proposeReschedule(id, slot, visitDate: visitDate, reason: reason);
      await _bus?.refresh();
      showToast('New time sent. The visit moves once the customer accepts.');
      return true;
    } on AfApiException catch (e) {
      showToast(e.message);
      return false;
    }
  }

  Future<bool> respondRehabilitation(
    String id,
    String action, {
    List<String> times = const [],
  }) async {
    if (state.network == NetworkMode.offline) {
      showToast("You're offline. No response was submitted.");
      return false;
    }
    final booking = state.bookings.where((item) => item.id == id).firstOrNull;
    if (booking == null ||
        booking.type != ServiceType.rehabilitation ||
        state.role != ProviderRole.rehab ||
        !state.scopedBookings.any((item) => item.id == id)) {
      showToast('This rehabilitation request is unavailable.');
      return false;
    }
    if (isSharedBooking(id)) {
      final accepted = action != 'decline';
      final saved = await _writeCareResponse(
        id,
        accepted: accepted,
        reason: accepted ? null : 'Declined by centre',
        slot: times.isEmpty ? null : times.first,
      );
      if (!saved) {
        showToast('Not saved: ${_bus?.lastError.value ?? 'the server did not confirm. Please try again.'}');
        return false;
      }
      showToast(accepted ? 'Response sent to the customer and Operations.' : 'Declined. Operations will find another centre.');
      return true;
    }
    showToast('This request is not on the server any more. Pull to refresh.');
    return false;
  }

  Future<void> markNotificationRead(String id) async {
    final before = state.notifications;
    state = state.copyWith(
      notifications: before.map((item) => item.id == id ? item.copyWith(read: true) : item).toList(),
    );
    if (!AfApi.configured || AfSession.accessToken == null) return;
    try {
      await AfAppData.markNotificationRead(id);
    } on AfApiException catch (e) {
      if (!mounted) return;
      state = state.copyWith(notifications: before);
      showToast(e.message);
    }
  }

  Future<void> refreshData() async {
    await Future.wait([?_bus?.refresh(), loadFromServer()]);
    final problem = _bus?.lastError.value;
    if (mounted) showToast(problem ?? 'Your data is up to date');
  }

  @override
  void dispose() {
    _bus?.removeListener(_syncFromBus);
    _bus?.notificationPings.removeListener(_loadNotifications);
    _toastTimer?.cancel();
    super.dispose();
  }
}

extension _FirstOrNull<T> on Iterable<T> {
  T? get firstOrNull => isEmpty ? null : first;
}


/// Canonical Home Care / Rehab booking -> the Provider app's Booking.
/// Only what a provider may see before acceptance: broad area, service,
/// time window and a customer-visible summary (no phone or full address).
Booking providerBookingFromAf(AfBooking af) {
  final care = af.care!;
  final rehab = care.category == 'REHABILITATION';
  final group = switch (care.providerGroup) {
    'doctor' => ServiceGroup.doctor,
    'lab' => ServiceGroup.lab,
    'attendant' => ServiceGroup.attendant,
    'dietitian' => ServiceGroup.dietitian,
    'equipment' => ServiceGroup.equipment,
    'rehabilitation' => ServiceGroup.rehabilitation,
    _ => rehab ? ServiceGroup.rehabilitation : ServiceGroup.nurse,
  };
  final accepted = care.providerResponse == 'ACCEPTED';
  final bookingState = switch (af.status) {
    AfStatus.cancelled => BookingState.cancelled,
    AfStatus.careCompleted => BookingState.completed,
    AfStatus.careVisitInProgress => BookingState.inProgress,
    AfStatus.careScheduled => rehab ? BookingState.confirmed : BookingState.upcoming,
    _ => accepted ? BookingState.accepted : (rehab ? BookingState.newRequest : BookingState.newRequest),
  };
  final created = DateTime.tryParse(af.createdAt)?.toUtc() ?? DateTime.now().toUtc();
  // The agreed time when there is one; otherwise the requested day, whose hour is still to be agreed.
  final date = (care.visitDate ?? af.createdAt).split('T').first;
  final start = DateTime.tryParse(afSlotIso(date, care.visitSlot ?? '') ?? af.scheduledAt ?? '')?.toUtc() ??
      DateTime.tryParse(date)?.toUtc() ??
      created;
  final released = accepted;
  return Booking(
    id: af.id,
    type: rehab ? ServiceType.rehabilitation : ServiceType.homeCare,
    group: group,
    serviceName: care.serviceName,
    title: care.serviceName,
    summary: care.customerVisibleSummary ?? 'Requested through the Customer app.',
    state: bookingState,
    requestedDate: date,
    dateLabel: care.visitDate ?? 'Requested ${created.day}/${created.month}',
    requestedTimeWindow: care.visitSlot ?? 'To be agreed',
    startAtUtc: start,
    endAtUtc: start.add(Duration(hours: care.visitHours ?? 1)),
    broadArea: '${af.pickup.city} area',
    bookingReference: af.reference,
    routingType: switch (care.routing) {
      'CENTRE_DIRECT' => BookingRoutingType.centreDirect,
      'CUSTOMER_SELECTED' => BookingRoutingType.customerSelected,
      _ => BookingRoutingType.providerPool,
    },
    doctorSelected: care.routing == 'CUSTOMER_SELECTED',
    targetProviderId: care.routing == 'PROVIDER_POOL' ? null : (care.providerId ?? care.rehabCentreId),
    priceBasisValid: care.fee != null,
    share: rehab
        ? null
        : ProviderShare(providerPercent: 90, platformPercent: 10, currency: '₹', amount: care.fee),
    releasedDetails: released
        ? ReleasedDetails(
            contactChannelAvailable: true,
            serviceLocationSummary: af.pickup.address,
            specialInstructions: af.patient.conditionSummary.isEmpty ? null : af.patient.conditionSummary,
          )
        : null,
    rehabDetails: rehab ? RehabDetails(confirmedTime: accepted ? care.visitSlot : null) : null,
    timeline: [
      BookingTimelineItem(step: 'Requested', timestamp: af.createdAt.split('T').first, status: TimelineStatus.completed),
      BookingTimelineItem(
        step: 'Accepted',
        timestamp: care.providerResponseAt?.split('T').first,
        status: accepted ? TimelineStatus.completed : TimelineStatus.current,
        note: accepted ? null : 'Awaiting your acceptance',
      ),
      BookingTimelineItem(
        step: 'Scheduled',
        timestamp: null,
        status: switch (af.status) {
          AfStatus.careScheduled => TimelineStatus.current,
          AfStatus.careVisitInProgress || AfStatus.careCompleted => TimelineStatus.completed,
          _ => TimelineStatus.waiting,
        },
      ),
      BookingTimelineItem(
        step: 'Completed',
        timestamp: af.status == AfStatus.careCompleted ? af.updatedAt.split('T').first : null,
        status: switch (af.status) {
          AfStatus.careCompleted => TimelineStatus.completed,
          AfStatus.careVisitInProgress => TimelineStatus.current,
          _ => TimelineStatus.waiting,
        },
      ),
    ],
  );
}

/// True once a provider has signed in through the shared sign-in screen.
bool get providerMockSessionAllowed => AfSession.current != null;
