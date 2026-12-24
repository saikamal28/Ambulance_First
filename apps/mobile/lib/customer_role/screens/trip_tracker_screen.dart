import 'package:flutter/material.dart';
import '../../shared/af_bus.dart';
import 'package:latlong2/latlong.dart';
import '../../shared/af_contract.dart';
import '../data/contacts_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';
import '../widgets/live_trip_map.dart';

class TripTrackerScreen extends StatefulWidget {
  const TripTrackerScreen({super.key});

  @override
  State<TripTrackerScreen> createState() => _TripTrackerScreenState();
}

class _TripTrackerScreenState extends State<TripTrackerScreen> {
  LiveTripEta? _eta;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _checkCompletionTransition());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    WidgetsBinding.instance.addPostFrameCallback((_) => _checkCompletionTransition());
  }

  void _checkCompletionTransition() {
    if (!mounted) return;
    final state = AppScope.read(context);
    final b = state.booking;
    if (b.status == BookingStatus.completed &&
        state.completedShownMap[b.id] != true &&
        state.currentScreen == AppScreen.tripTracker) {
      state.markCompletedShown(b.id);
      state.navigateTo(AppScreen.tripArrivalFeedback);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final b = state.booking;
    final assignment = b.assignment;

    String statusTitle;
    String statusSubtext;
    switch (b.status) {
      case BookingStatus.arrived:
        statusTitle = 'At pickup';
        statusSubtext = 'Your ambulance crew has arrived at the pickup location.';
        break;
      case BookingStatus.pickedUp:
        statusTitle = 'Patient Picked Up';
        statusSubtext = 'Patient is aboard. Preparing to depart toward destination.';
        break;
      case BookingStatus.inTransit:
        statusTitle = 'In transit to destination';
        statusSubtext =
            "Your driver will mark the trip complete after handover. You don't need to do anything.";
        break;
      case BookingStatus.completed:
        statusTitle = 'Trip completed';
        statusSubtext = 'Handover completed.';
        break;
      case BookingStatus.scheduled:
        statusTitle = 'Driver assigned';
        statusSubtext = '${assignment?.driverName.isNotEmpty == true ? assignment!.driverName : 'Your driver'} has accepted '
            'and is getting ready. Watch the ambulance on the map as it sets off for your pickup'
            '${_eta != null ? ' (${_eta!.label} away)' : ''}.';
        break;
      default:
        statusTitle = 'Ambulance En Route';
        statusSubtext = _eta != null
            ? 'Arriving at pickup in ${_eta!.label}.'
            : (assignment != null && assignment.etaMinutes > 0
                ? 'Estimated arrival at pickup in ${assignment.etaMinutes} mins.'
                : 'Crew is heading to pickup location.');
    }
    if (b.status == BookingStatus.inTransit && _eta != null) {
      statusSubtext = 'Reaching ${b.destination.address.isEmpty ? 'the destination' : b.destination.address} in ${_eta!.label}. '
          "Your driver will mark the trip complete after handover.";
    }
    final pickup = b.pickup.lat != null && b.pickup.lng != null ? LatLng(b.pickup.lat!, b.pickup.lng!) : null;
    final destination =
        b.destination.lat != null && b.destination.lng != null ? LatLng(b.destination.lat!, b.destination.lng!) : null;
    final onBoard = b.status == BookingStatus.pickedUp || b.status == BookingStatus.inTransit;
    final etaPill = _eta == null
        ? (assignment != null && assignment.etaMinutes > 0 ? '${assignment.etaMinutes} min ETA' : null)
        : (_eta!.minutes <= 0 ? 'Arriving' : '${_eta!.minutes} min');

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Live Trip Tracker',
          subtitle: 'Ref #${b.reference}',
          onBack: state.goBack,
          trailing: StatusPill(
            label: b.driverAcceptedNotStarted ? 'Driver assigned' : b.status.displayLabel,
            variant: b.status == BookingStatus.completed
                ? StatusPillVariant.success
                : StatusPillVariant.brand,
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (state.isOffline)
                  OfflineBanner(
                    message:
                        'Connection lost. Showing last known location. Last updated: ${assignment?.lastUpdated ?? b.lastUpdated}.',
                  ),
                // Live map: the ambulance moves as the driver's phone reports its position
                LiveTripMap(
                  key: ValueKey('live-map-${b.id}'),
                  bookingId: b.id,
                  pickup: pickup,
                  destination: destination,
                  headingToDestination: onBoard,
                  reduceMotion: state.reduceMotion,
                  onEta: (eta) {
                    if (mounted) setState(() => _eta = eta);
                  },
                ),

                const SizedBox(height: 16),
                // Live Status Banner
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
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              statusTitle,
                              style: const TextStyle(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryDark,
                              ),
                            ),
                          ),
                          if (etaPill != null &&
                              (b.status == BookingStatus.enRoute ||
                                  b.status == BookingStatus.inTransit ||
                                  b.driverAcceptedNotStarted))
                            StatusPill(
                              label: etaPill,
                              variant: StatusPillVariant.brand,
                            ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        statusSubtext,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.secondaryText,
                          height: 1.4,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TripProgress(currentStage: b.driverAcceptedNotStarted ? 'driver_accepted' : b.status.rawValue),
                    ],
                  ),
                ),

                if (assignment != null) ...[
                  const SizedBox(height: 14),
                  DriverCard(
                    driverName: assignment.driverName,
                    rating: assignment.driverRating,
                    completedTrips: assignment.completedTrips,
                    vehiclePlate: assignment.vehiclePlate,
                    supportType: assignment.supportType,
                  ),
                ],

                const SizedBox(height: 14),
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
                      Text(
                        'Pickup: ${b.pickup.address}',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Destination: ${b.destination.address}',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primaryDark,
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: SecondaryButton(
                        label: 'Call Operations',
                        leadingIcon: Icons.call_outlined,
                        onPressed: () =>
                            dialNumber(kOperationsContact.phone).then((m) {
                              if (m != null) state.showToast(m);
                            }),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: SecondaryButton(
                        label: 'Gate / Landmark Note',
                        leadingIcon: Icons.edit_location_alt_outlined,
                        onPressed: () => _openLandmarkNoteSheet(context, state),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                SecondaryButton(
                  label: 'Urgent Safety Help (112 / Critical)',
                  textColor: AppColors.errorRed,
                  leadingIcon: Icons.warning_amber_rounded,
                  onPressed: () => state.navigateTo(AppScreen.urgentHelp),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _openLandmarkNoteSheet(BuildContext context, AppState state) {
    final booking = state.booking;
    final ctrl = TextEditingController(text: booking.pickup.landmark ?? '');
    showAppBottomSheet(
      context: context,
      title: 'Send Gate / Landmark Note to Crew',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            controller: ctrl,
            maxLines: 3,
            decoration: const InputDecoration(
              hintText: 'E.g. Enter via East Apartment Gate, elevator is in Tower B.',
            ),
          ),
          const SizedBox(height: 14),
          PrimaryButton(
            label: 'Send Note to Operations & Crew',
            onPressed: () async {
              if (ctrl.text.trim().isEmpty) {
                state.showToast('Type the gate or landmark first.');
                return;
              }
              Navigator.of(context).pop();
              final sent = await state.sendPickupNote(booking.id, ctrl.text);
              state.showToast(sent
                  ? 'Note sent. Your crew and Operations can see it.'
                  : AfBus.instance.lastError.value ?? 'The note was not sent. Please call Operations.');
            },
          ),
        ],
      ),
    );
  }
}

class TripArrivalFeedbackScreen extends StatefulWidget {
  const TripArrivalFeedbackScreen({super.key});

  @override
  State<TripArrivalFeedbackScreen> createState() => _TripArrivalFeedbackScreenState();
}

class _TripArrivalFeedbackScreenState extends State<TripArrivalFeedbackScreen> {
  int _rating = 0;
  final _tags = <String>{};
  bool _sending = false;
  bool _sent = false;
  final _noteCtrl = TextEditingController();
  bool _visible = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _visible = true);
    });
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final b = state.booking;
    final bool isDeadbody = b.serviceType == ServiceId.deadbody;
    final String? recordedTime = b.assignment?.lastUpdated ?? (b.lastUpdated.isNotEmpty ? b.lastUpdated : null);
    final bool needsPostTripPayment = b.serviceType != ServiceId.rehab && b.payment == null;
    final AfReview? existing = state.reviewFor(b.id);

    final content = SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // 1. Title
          const Text(
            'Trip completed',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              color: AppColors.primaryDark,
            ),
          ),
          // 2. Recorded timestamp
          if (recordedTime != null && recordedTime.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              'Recorded by the driver at $recordedTime',
              style: const TextStyle(fontSize: 13.5, color: AppColors.secondaryText),
            ),
          ],
          const SizedBox(height: 16),

          // 3. Pickup to destination summary + 4. Driver name and plate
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
                Text(
                  '${b.pickup.address} → ${b.destination.address}',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryDark,
                    height: 1.4,
                  ),
                ),
                if (b.assignment != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Driver: ${b.assignment!.driverName} • Vehicle: ${b.assignment!.vehiclePlate}',
                    style: const TextStyle(fontSize: 13, color: AppColors.secondaryText),
                  ),
                ],
              ],
            ),
          ),

          if (needsPostTripPayment) ...[
            const SizedBox(height: 14),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.ambulanceLightRed,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.ambulanceBorderRed),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Settlement Due: ₹${formatInr(b.quote?.total ?? 0)}',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Complete final payment for your completed transport.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                  ),
                  const SizedBox(height: 12),
                  PrimaryButton(
                    label: 'Proceed to Payment',
                    backgroundColor: AppColors.ambulanceCrimson,
                    onPressed: () => state.navigateTo(AppScreen.paymentDue),
                  ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 18),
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
                if (existing != null || _sent) ...[
                  Text(
                    'You rated ${b.assignment?.driverName ?? 'your driver'}',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.primaryDark),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: List.generate(
                      5,
                      (i) => Icon(
                        i < (existing?.rating ?? _rating) ? Icons.star : Icons.star_border,
                        size: 26,
                        color: AppColors.goldUnread,
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Thank you. Your review helps us keep every trip safe and on time.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                  ),
                  const SizedBox(height: 12),
                  PrimaryButton(label: 'Done', onPressed: () => state.setTab(MainTab.home)),
                ] else ...[
                  Text(
                    b.assignment == null
                        ? (isDeadbody ? 'Share feedback' : 'Rate your trip')
                        : 'How was ${b.assignment!.driverName}?',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.primaryDark),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Rate your driver and crew for this trip.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                  ),
                  const SizedBox(height: 10),
                  // Five 48px stars
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: List.generate(5, (index) {
                      final star = index + 1;
                      final selected = star <= _rating;
                      return Semantics(
                        button: true,
                        label: '$star star${star == 1 ? '' : 's'}',
                        selected: selected,
                        child: InkWell(
                          key: Key('review-star-$star'),
                          onTap: _sending
                              ? null
                              : () => setState(() {
                                  if ((_rating >= 4) != (star >= 4)) _tags.clear();
                                  _rating = star;
                                }),
                          borderRadius: BorderRadius.circular(12),
                          child: SizedBox(
                            width: 48,
                            height: 48,
                            child: Icon(
                              selected ? Icons.star : Icons.star_border,
                              size: 32,
                              color: selected ? AppColors.goldUnread : AppColors.mutedText,
                            ),
                          ),
                        ),
                      );
                    }),
                  ),
                  if (_rating > 0) ...[
                    const SizedBox(height: 10),
                    Text(
                      _rating >= 4 ? 'What went well?' : 'What went wrong?',
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.primaryDark),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final entry in (_rating >= 4 ? AfReviewTag.positive : AfReviewTag.negative).entries)
                          FilterChip(
                            label: Text(entry.value),
                            selected: _tags.contains(entry.key),
                            onSelected: _sending
                                ? null
                                : (on) => setState(() => on ? _tags.add(entry.key) : _tags.remove(entry.key)),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('review-comment'),
                    controller: _noteCtrl,
                    maxLines: 3,
                    maxLength: 1000,
                    decoration: const InputDecoration(hintText: 'Anything else about the driver or crew? (optional)'),
                  ),
                  const Text(
                    'Your driver sees the rating and comment, but not your name. Operations sees everything.',
                    style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                  ),
                  const SizedBox(height: 14),
                  PrimaryButton(
                    label: 'Submit review',
                    loading: _sending,
                    onPressed: _rating > 0 && !_sending
                        ? () async {
                            setState(() => _sending = true);
                            final error = await state.submitDriverReview(b.id, _rating, _tags.toList(), _noteCtrl.text);
                            if (!mounted) return;
                            setState(() {
                              _sending = false;
                              _sent = error == null;
                            });
                            state.showToast(error ?? 'Thank you for rating your driver.');
                          }
                        : null,
                  ),
                  const SizedBox(height: 6),
                  Center(
                    child: TextButton(
                      onPressed: () {
                        state.dismissFeedbackPrompt(b.id);
                        state.setTab(MainTab.home);
                      },
                      child: const Text('Not now'),
                    ),
                  ),
                ],
              ],
            ),
          ),

          const SizedBox(height: 14),
          Center(
            child: TextButton(
              onPressed: () async {
                final number = await state.createSupportCase(
                  category: 'Trip Care & Handover',
                  subject: 'Issue reported for completed booking ${b.reference}',
                  message: 'Customer reported a concern from the completed trip summary.',
                  linkedBookingRef: b.reference,
                );
                if (number != null) state.navigateTo(AppScreen.supportCaseDetail);
              },
              child: const Text(
                'Report a problem',
                style: TextStyle(color: AppColors.secondaryText, fontWeight: FontWeight.w600),
              ),
            ),
          ),
          const SizedBox(height: 10),
          PrimaryButton(
            label: 'Done',
            onPressed: () => state.setTab(MainTab.home),
          ),
        ],
      ),
    );

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Trip completed',
          subtitle: 'Ref #${b.reference}',
          onBack: () => state.setTab(MainTab.home),
        ),
        Expanded(
          child: state.reduceMotion
              ? content
              : AnimatedOpacity(
                  opacity: _visible ? 1.0 : 0.0,
                  duration: const Duration(milliseconds: 240),
                  child: content,
                ),
        ),
      ],
    );
  }
}
