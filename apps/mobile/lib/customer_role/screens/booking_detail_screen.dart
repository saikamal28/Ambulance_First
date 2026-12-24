import 'package:flutter/material.dart';
import '../data/contacts_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';
import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';

class BookingDetailScreen extends StatelessWidget {
  const BookingDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final b = state.booking;

    final bool isDeadbody = b.serviceType == ServiceId.deadbody;
    final bool isHome = b.serviceType == ServiceId.home;
    final bool isRehab = b.serviceType == ServiceId.rehab;
    final bool isPaid = b.payment != null;
    final bool needsPayment = !isRehab &&
        (b.status == BookingStatus.paymentDue ||
            (b.status == BookingStatus.completed && !isPaid));
    final bool feedbackDone = state.feedbackSubmittedMap[b.id] == true ||
        state.reviewFor(b.id) != null ||
        state.feedbackPromptDismissedMap[b.id] == true;

    Color tintBg = AppColors.ambulanceLightRed;
    Color tintBorder = AppColors.ambulanceBorderRed;
    Color tintAccent = AppColors.ambulanceCrimson;
    if (isHome) {
      tintBg = AppColors.homeCareLightGreen;
      tintBorder = AppColors.homeCareBorderGreen;
      tintAccent = AppColors.homeCareTeal;
    } else if (isRehab) {
      tintBg = AppColors.rehabLightYellow;
      tintBorder = AppColors.rehabBorderYellow;
      tintAccent = AppColors.rehabAmber;
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: b.serviceName ?? b.serviceType.displayName,
          subtitle: 'Ref #${b.reference}',
          onBack: state.goBack,
          trailing: StatusPill(
            label: b.status.displayLabel,
            variant: _statusVariant(b.status),
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (state.isOffline) const OfflineBanner(),
                // Top Service & Patient Summary Card
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: tintBg,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: tintBorder),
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
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: tintBorder),
                            ),
                            child: Icon(
                              isHome
                                  ? Icons.home_outlined
                                  : (isRehab
                                      ? Icons.monitor_heart_outlined
                                      : Icons.local_hospital_outlined),
                              color: tintAccent,
                              size: 22,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  b.serviceName ?? b.serviceType.displayName,
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryDark,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Patient: ${b.formattedPrivatePatientName} (${b.patient.age}) • ${b.createdAt}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.secondaryText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      _RouteStopRow(
                        dotColor: tintAccent,
                        label: isHome || isRehab ? 'Service Address' : 'Pickup',
                        value:
                            '${b.pickup.address}, ${b.pickup.city} ${b.pickup.pincode}',
                      ),
                      const SizedBox(height: 10),
                      _RouteStopRow(
                        dotColor: AppColors.primaryTeal,
                        label: isRehab ? 'Centre / Destination' : 'Destination',
                        value:
                            '${b.destination.address}, ${b.destination.city} ${b.destination.pincode}',
                      ),
                      if (b.scheduledTime != null &&
                          b.scheduledTime!.isNotEmpty) ...[
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Icon(Icons.schedule_outlined,
                                size: 15, color: tintAccent),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                'Scheduled: ${afDisplayTime(b.scheduledTime)}',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),

                // Consent Notice for Home Care / Rehab
                if (b.consent != null &&
                    b.consent!.status != ConsentStatus.granted) ...[
                  const SizedBox(height: 14),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.warningLight,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.warningBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(Icons.verified_user_outlined,
                                size: 18, color: AppColors.warningAmber),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                b.consent!.status == ConsentStatus.declined
                                    ? 'Provider sharing declined'
                                    : 'Consent needed to share patient details',
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          b.consent!.status == ConsentStatus.declined
                              ? 'Your minimum details were withheld from ${b.provider?.name ?? 'the provider'}. Contact Operations Desk for alternatives.'
                              : 'Review and approve the minimum details shared with ${b.provider?.name ?? 'your verified clinician'}.',
                          style: const TextStyle(
                              fontSize: 12.5, color: AppColors.secondaryText),
                        ),
                        const SizedBox(height: 10),
                        PrimaryButton(
                          label: b.consent!.status == ConsentStatus.declined
                              ? 'Review Consent Settings'
                              : 'Review & Grant Consent',
                          onPressed: () =>
                              state.navigateTo(AppScreen.providerConsent),
                        ),
                      ],
                    ),
                  ),
                ],

                // Awaiting acceptance info banner
                if (b.status == BookingStatus.awaitingAcceptance) ...[
                  const SizedBox(height: 14),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.infoBlueLight,
                      borderRadius: BorderRadius.circular(16),
                      border:
                          Border.all(color: AppColors.infoBlue.withAlpha(60)),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(Icons.hourglass_top_outlined,
                            size: 18, color: AppColors.infoBlue),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            isHome
                                ? 'Your request has gone to ${b.provider?.name.isNotEmpty == true ? b.provider!.name : 'our verified clinicians'}. You will see here as soon as the visit is accepted.'
                                : 'Your request has been sent to our Operations Desk. Availability and confirmation will be updated shortly.',
                            style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.primaryDark,
                                height: 1.35),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],

                // Rehab Direct Arrangement Notice
                if (isRehab) ...[
                  const SizedBox(height: 14),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.rehabLightYellow,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.rehabBorderYellow),
                    ),
                    child: const Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.info_outline,
                            size: 18, color: AppColors.rehabAmber),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'Rehabilitation programmes and session fees are arranged directly with the verified partner centre. No in-app transport payment applies.',
                            style: TextStyle(
                                fontSize: 12.5,
                                color: AppColors.primaryDark,
                                height: 1.35),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],

                // Driver Card when assigned
                if (b.assignment != null) ...[
                  const SizedBox(height: 16),
                  const Text(
                    'Assigned Crew & Vehicle',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  const SizedBox(height: 8),
                  DriverCard(
                    driverName: b.assignment!.driverName,
                    rating: b.assignment!.driverRating,
                    completedTrips: b.assignment!.completedTrips,
                    vehiclePlate: b.assignment!.vehiclePlate,
                    supportType: b.assignment!.supportType,
                  ),
                ],

                // Contextual Primary Actions
                const SizedBox(height: 16),
                if (b.canTrackLive) ...[
                  PrimaryButton(
                    label: 'Track Live Vehicle',
                    trailingIcon: Icons.my_location_outlined,
                    onPressed: () => state.navigateTo(AppScreen.tripTracker),
                  ),
                  const SizedBox(height: 10),
                ],
                if (isHome && b.status != BookingStatus.cancelled) ...[
                  _RescheduleProposalCard(bookingId: b.id),
                ],
                if (!needsPayment &&
                    !isRehab &&
                    b.status != BookingStatus.cancelled &&
                    (b.quote != null || isHome)) ...[
                  SecondaryButton(
                    label: 'Payment & receipts',
                    leadingIcon: Icons.payments_outlined,
                    onPressed: () => state.navigateTo(AppScreen.paymentDue),
                  ),
                  const SizedBox(height: 10),
                ],
                if (needsPayment) ...[
                  PrimaryButton(
                    label:
                        'Proceed to Payment (₹${formatInr(b.quote?.total ?? 0)})',
                    backgroundColor: AppColors.ambulanceCrimson,
                    trailingIcon: Icons.arrow_forward,
                    onPressed: () => state.navigateTo(AppScreen.paymentDue),
                  ),
                  const SizedBox(height: 10),
                ],
                if (b.status == BookingStatus.quoteReady ||
                    b.quote != null) ...[
                  SecondaryButton(
                    label: b.status == BookingStatus.quoteReady
                        ? 'Review & Accept Quote'
                        : 'View Transport Quote (${b.quote!.revision})',
                    leadingIcon: Icons.receipt_long_outlined,
                    onPressed: () {
                      // Select matching quote if present
                      for (final q in state.quotes) {
                        if (q.bookingRef == b.reference) {
                          state.setSelectedQuoteId(q.id);
                          break;
                        }
                      }
                      state.setSelectedQuoteId(null);
      state.navigateTo(AppScreen.quoteDetail);
                    },
                  ),
                  const SizedBox(height: 10),
                ],
                if (b.careVisit != null) ...[
                  SecondaryButton(
                    label: 'View Clinician Visit Details',
                    leadingIcon: Icons.medical_services_outlined,
                    onPressed: () => state.navigateTo(AppScreen.providerVisit),
                  ),
                  const SizedBox(height: 10),
                ],
                if (b.status == BookingStatus.completed && !feedbackDone) ...[
                  SecondaryButton(
                    label: isDeadbody ? 'Share feedback' : 'Rate your trip',
                    leadingIcon: isDeadbody
                        ? Icons.chat_bubble_outline
                        : Icons.star_outline,
                    onPressed: () =>
                        state.navigateTo(AppScreen.tripArrivalFeedback),
                  ),
                  const SizedBox(height: 10),
                ],
                if (isPaid) ...[
                  SecondaryButton(
                    label: 'View Tax Invoice & Receipt',
                    leadingIcon: Icons.description_outlined,
                    onPressed: () => state.navigateTo(AppScreen.invoicesList),
                  ),
                  const SizedBox(height: 10),
                ],

                // Confirmed Progress Vertical Timeline
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Confirmed Progress',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Status transitions are confirmed authoritative checkpoints from our 24/7 Operations Desk.',
                        style: TextStyle(
                            fontSize: 12,
                            color: AppColors.secondaryText,
                            height: 1.4),
                      ),
                      const SizedBox(height: 16),
                      JourneyLineWidget(
                        vertical: true,
                        steps: _buildConfirmedSteps(b),
                      ),
                    ],
                  ),
                ),

                // Operations Desk & Secondary Actions
                const SizedBox(height: 16),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Request Support & Quick Actions',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: SecondaryButton(
                              label: 'Book again',
                              leadingIcon: Icons.replay_outlined,
                              onPressed: () {
                                final started =
                                    state.startBookingForService(b.serviceType);
                                if (!started) {
                                  _showComingSoonDialog(
                                      context, b.serviceType.displayName);
                                }
                              },
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: SecondaryButton(
                              label: 'Call Operations',
                              leadingIcon: Icons.call_outlined,
                              onPressed: () => dialNumber(kOperationsContact.phone).then((m) {
                              if (m != null) state.showToast(m);
                            }),
                            ),
                          ),
                        ],
                      ),
                      if (b.status != BookingStatus.completed &&
                          b.status != BookingStatus.cancelled &&
                          b.status != BookingStatus.cancellationPending) ...[
                        const SizedBox(height: 10),
                        SecondaryButton(
                          label: b.status.isEnRouteLocked
                              ? 'Vehicle En Route — Contact Desk to Cancel'
                              : 'Cancel Booking',
                          textColor: AppColors.errorRed,
                          leadingIcon: Icons.cancel_outlined,
                          onPressed: () => _openCancelSheet(context, state, b),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  StatusPillVariant _statusVariant(BookingStatus s) {
    switch (s) {
      case BookingStatus.completed:
      case BookingStatus.paymentConfirmed:
      case BookingStatus.scheduled:
        return StatusPillVariant.success;
      case BookingStatus.paymentDue:
      case BookingStatus.quoteReady:
      case BookingStatus.awaitingAcceptance:
      case BookingStatus.cancellationPending:
        return StatusPillVariant.warning;
      case BookingStatus.cancelled:
        return StatusPillVariant.muted;
      default:
        return StatusPillVariant.brand;
    }
  }

  List<JourneyStep> _buildConfirmedSteps(BookingData b) {
    final s = b.status;
    final int stageIdx = switch (s) {
      BookingStatus.pendingReview => 0,
      BookingStatus.inReview || BookingStatus.awaitingAcceptance => 1,
      BookingStatus.quoteReady => 2,
      BookingStatus.quoteAccepted => 3,
      BookingStatus.scheduled => 4,
      BookingStatus.enRoute => 5,
      BookingStatus.arrived => 6,
      BookingStatus.pickedUp => 7,
      BookingStatus.inTransit => 8,
      BookingStatus.completed => 9,
      BookingStatus.paymentDue => 10,
      BookingStatus.paymentConfirmed => 11,
      BookingStatus.cancellationPending || BookingStatus.cancelled => 1,
    };

    if (b.serviceType == ServiceId.home || b.serviceType == ServiceId.rehab) {
      return [
        JourneyStep(
          id: 'req',
          label: 'Request Received',
          time: b.createdAt,
          isConfirmed: true,
          isCurrent: stageIdx == 0,
        ),
        JourneyStep(
          id: 'rev',
          // Home visits go straight to the chosen clinician or provider; Operations only watches.
          label: b.serviceType == ServiceId.home
              ? 'Sent to ${b.provider?.name.isNotEmpty == true ? b.provider!.name : 'a verified clinician'}'
              : 'Sent to the rehabilitation centre',
          time: stageIdx >= 1 ? b.lastUpdated : null,
          isConfirmed: stageIdx >= 1,
          isCurrent: stageIdx == 1,
        ),
        JourneyStep(
          id: 'sch',
          label: b.serviceType == ServiceId.rehab
              ? 'Centre Appointment Scheduled'
              : 'Clinician Visit Scheduled',
          time: stageIdx >= 4 ? afDisplayTime(b.scheduledTime) : null,
          isConfirmed: stageIdx >= 4,
          isCurrent: stageIdx == 4,
        ),
        JourneyStep(
          id: 'done',
          label: 'Care Session Completed',
          isConfirmed: stageIdx >= 9,
          isCurrent: stageIdx == 9,
        ),
      ];
    }

    return [
      JourneyStep(
        id: 'req',
        label: b.isUrgent
            ? 'Emergency Request Received'
            : 'Transport Request Received',
        time: b.createdAt,
        isConfirmed: true,
        isCurrent: stageIdx == 0,
      ),
      JourneyStep(
        id: 'ops',
        label: 'Operations Dispatch Review',
        time: stageIdx >= 1 ? 'Confirmed' : null,
        isConfirmed: stageIdx >= 1,
        isCurrent: stageIdx == 1,
      ),
      JourneyStep(
        id: 'quote',
        label: 'Transport Quote Issued',
        time: b.quote?.revision,
        isConfirmed: stageIdx >= 2,
        isCurrent: stageIdx == 2 || stageIdx == 3,
      ),
      JourneyStep(
        id: 'assign',
        label: 'Vehicle & Paramedic Crew Assigned',
        time: b.assignment?.lastUpdated,
        isConfirmed: stageIdx >= 4,
        isCurrent: stageIdx == 4,
      ),
      JourneyStep(
        id: 'en_route',
        label: 'Ambulance En Route to Pickup',
        time: stageIdx == 5 ? b.assignment?.lastUpdated : null,
        isConfirmed: stageIdx >= 5,
        isCurrent: stageIdx == 5,
      ),
      JourneyStep(
        id: 'arrived',
        label: 'At pickup',
        isConfirmed: stageIdx >= 6,
        isCurrent: stageIdx == 6,
      ),
      JourneyStep(
        id: 'picked_up',
        label: 'Patient Picked Up & Boarded',
        isConfirmed: stageIdx >= 7,
        isCurrent: stageIdx == 7,
      ),
      JourneyStep(
        id: 'in_transit',
        label: 'In Transit to Destination',
        isConfirmed: stageIdx >= 8,
        isCurrent: stageIdx == 8,
      ),
      JourneyStep(
        id: 'completed',
        label: 'Trip Completed',
        isConfirmed: stageIdx >= 9,
        isCurrent: stageIdx == 9,
      ),
      JourneyStep(
        id: 'payment',
        label: b.payment != null
            ? 'Post-Trip Payment Confirmed (${b.payment!.paidAt})'
            : 'Post-Trip Payment Settlement',
        isConfirmed: stageIdx >= 11 || b.payment != null,
        isCurrent: stageIdx == 10,
      ),
    ];
  }

  void _showComingSoonDialog(BuildContext context, String title) {
    showAppBottomSheet(
      context: context,
      title: '$title — Coming Soon',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$title booking is not yet available directly in this app. Contact our 24/7 Operations Desk on $operationsPhoneText for manual coordination.',
            style: const TextStyle(
                fontSize: 13.5, color: AppColors.secondaryText, height: 1.45),
          ),
          const SizedBox(height: 16),
          PrimaryButton(
            label: 'Close',
            onPressed: () => Navigator.of(context).pop(),
          ),
        ],
      ),
    );
  }

  void _openCancelSheet(BuildContext context, AppState state, BookingData b) {
    String selectedReason = 'Plan changed / alternate arrangement made';
    final reasons = [
      'Plan changed / alternate arrangement made',
      'Doctor rescheduled hospital admission',
      'Entered incorrect pickup or hospital details',
      'Other reason',
    ];

    showAppBottomSheet(
      context: context,
      title: b.status.isEnRouteLocked
          ? 'Vehicle Already En Route'
          : 'Request Cancellation',
      child: StatefulBuilder(
        builder: (ctx, setSheetState) {
          if (b.status.isEnRouteLocked) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'A vehicle and clinical crew have already been dispatched and are en route. Online self-cancellation is locked to avoid patient safety delays.',
                  style: TextStyle(
                      fontSize: 13.5,
                      color: AppColors.secondaryText,
                      height: 1.45),
                ),
                const SizedBox(height: 14),
                PrimaryButton(
                  label: 'Call Operations Desk ($operationsPhoneText)',
                  backgroundColor: AppColors.ambulanceCrimson,
                  onPressed: () {
                    Navigator.of(ctx).pop();
                    dialNumber(kOperationsContact.phone).then((m) { if (m != null) state.showToast(m); });
                  },
                ),
              ],
            );
          }

          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Select a reason for requesting cancellation:',
                style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.primaryDark),
              ),
              const SizedBox(height: 8),
              RadioGroup<String>(
                  groupValue: selectedReason,
                  onChanged: (val) {
                    if (val != null) setSheetState(() => selectedReason = val);
                  },
                  child: Column(children: [
                    for (final r in reasons)
                      RadioListTile<String>(
                        value: r,
                        contentPadding: EdgeInsets.zero,
                        activeColor: AppColors.primaryTeal,
                        title: Text(r, style: const TextStyle(fontSize: 13)),
                      ),
                  ])),
              const SizedBox(height: 12),
              PrimaryButton(
                label: 'Confirm Cancellation Request',
                backgroundColor: AppColors.errorRed,
                onPressed: () async {
                  Navigator.of(ctx).pop();
                  final res = await state.cancelActiveBooking(selectedReason);
                  state.showToast(res.message);
                },
              ),
            ],
          );
        },
      ),
    );
  }
}

class _RouteStopRow extends StatelessWidget {
  final Color dotColor;
  final String label;
  final String value;

  const _RouteStopRow({
    required this.dotColor,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 10,
          height: 10,
          margin: const EdgeInsets.only(top: 5),
          decoration: BoxDecoration(color: dotColor, shape: BoxShape.circle),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.secondaryText,
                ),
              ),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.primaryDark,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}


/// A new visit time proposed by the provider, waiting for the customer's answer.
class _RescheduleProposalCard extends StatefulWidget {
  const _RescheduleProposalCard({required this.bookingId});
  final String bookingId;

  @override
  State<_RescheduleProposalCard> createState() => _RescheduleProposalCardState();
}

class _RescheduleProposalCardState extends State<_RescheduleProposalCard> {
  Map<String, dynamic>? _proposal;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant _RescheduleProposalCard old) {
    super.didUpdateWidget(old);
    // The screen rebuilds on realtime updates: look again, at most every 15 seconds.
    if (DateTime.now().difference(_loadedAt) > const Duration(seconds: 15)) _load();
  }

  DateTime _loadedAt = DateTime.fromMillisecondsSinceEpoch(0);

  Future<void> _load() async {
    if (!AfApi.configured) return;
    _loadedAt = DateTime.now();
    try {
      final p = await AfAppData.rescheduleProposal(widget.bookingId);
      if (mounted) setState(() => _proposal = p);
    } catch (_) {}
  }

  Future<void> _answer(bool accept) async {
    final state = AppScope.read(context);
    setState(() => _busy = true);
    try {
      await AfAppData.answerReschedule(widget.bookingId, accept: accept);
      state.showToast(accept ? 'New visit time confirmed.' : 'You kept the original time.');
      if (mounted) setState(() => _proposal = null);
    } on AfApiException catch (e) {
      state.showToast(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = _proposal;
    if (p == null) return const SizedBox.shrink();
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF7E6),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFFDE68A)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Your provider asked to move the visit',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
          const SizedBox(height: 6),
          Text(
            'New time: ${p['visitDate'] != null ? '${p['visitDate']} · ' : ''}${p['visitSlot']}'
            '${p['previousSlot'] != null ? '\nCurrent time: ${p['previousSlot']}' : ''}'
            '${p['reason'] != null ? '\nReason: ${p['reason']}' : ''}',
            style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.secondaryText),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: SecondaryButton(label: 'Keep current time', onPressed: _busy ? null : () => _answer(false))),
              const SizedBox(width: 10),
              Expanded(child: PrimaryButton(label: 'Accept new time', loading: _busy, onPressed: _busy ? null : () => _answer(true))),
            ],
          ),
        ],
      ),
    );
  }
}
