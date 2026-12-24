import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../../shared/af_app_data.dart';
import '../../state/app_state.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(
      appStateProvider.select((state) => state.scopedNotifications),
    );
    final controller = ref.read(appStateProvider.notifier);
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 18),
                children: [
                  PageHeader(
                    title: 'Notifications',
                    onBack: () => context.pop(),
                  ),
                  if (items.isEmpty)
                    const AppCard(
                      child: Center(
                        child: Padding(
                          padding: EdgeInsets.all(20),
                          child: Column(
                            children: [
                              Icon(
                                LucideIcons.bell,
                                size: 30,
                                color: AppColors.muted,
                              ),
                              SizedBox(height: 10),
                              Text(
                                'No notifications',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  else
                    ...items.map(
                      (item) => Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: AppCard(
                          padding: const EdgeInsets.all(15),
                          onTap: () {
                            controller.markNotificationRead(item.id);
                            if (item.bookingId != null) {
                              final booking = controller.bookingById(
                                item.bookingId!,
                              );
                              if (booking != null) {
                                context.push(
                                  booking.state == BookingState.newRequest
                                      ? '/booking/${booking.id}'
                                      : '/appointment/${booking.id}',
                                );
                              }
                            }
                          },
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                margin: const EdgeInsets.only(top: 6),
                                decoration: BoxDecoration(
                                  color: item.read
                                      ? AppColors.line
                                      : AppColors.amber,
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 11),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      item.title,
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: item.read
                                            ? FontWeight.w600
                                            : FontWeight.w700,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      item.description,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.muted,
                                        height: 1.4,
                                      ),
                                    ),
                                    const SizedBox(height: 5),
                                    Text(
                                      item.timestamp,
                                      style: const TextStyle(
                                        fontSize: 10,
                                        color: AppColors.muted,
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
                  const SizedBox(height: 12),
                  const Center(
                    child: Text(
                      'Preview notifications omit customer names and amounts.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 10, color: AppColors.muted),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );
  }
}

class OverviewScreen extends ConsumerWidget {
  const OverviewScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final counts = <(String, BookingState, Color)>[
      ('New', BookingState.newRequest, AppColors.amber),
      ('Accepted', BookingState.accepted, AppColors.brown),
      ('Upcoming', BookingState.upcoming, AppColors.olive),
      ('Completed', BookingState.completed, AppColors.stone),
    ];
    int countFor(BookingState s) =>
        state.scopedBookings.where((booking) => booking.state == s).length;
    final maximum = counts
        .map((item) => countFor(item.$2))
        .fold<int>(1, (a, b) => a > b ? a : b);
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          children: [
            PageHeader(title: 'Workload overview', onBack: () => context.pop()),
            const SizedBox(height: 20),
            Text(
              '${countFor(BookingState.newRequest)}',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 56,
                height: 1.05,
                fontWeight: FontWeight.w700,
                letterSpacing: -1.6,
              ),
            ),
            const Text(
              'new requests',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14, color: AppColors.muted),
            ),
            const SizedBox(height: 24),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'This week',
                    style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 17),
                  ...counts.map((item) {
                    final count = countFor(item.$2);
                    final widthFactor = count / maximum;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 16),
                      child: InkWell(
                        onTap: () {
                          final segment = item.$2 == BookingState.newRequest
                              ? Segment.newRequests
                              : item.$2 == BookingState.completed
                              ? Segment.past
                              : Segment.upcoming;
                          ref
                              .read(appStateProvider.notifier)
                              .setSegment(segment);
                          context.go('/appointments');
                        },
                        child: Row(
                          children: [
                            SizedBox(
                              width: 82,
                              child: Text(
                                item.$1,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            Expanded(
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(99),
                                child: Stack(
                                  children: [
                                    Container(
                                      height: 14,
                                      color: AppColors.sunken,
                                    ),
                                    FractionallySizedBox(
                                      widthFactor: widthFactor.clamp(.04, 1),
                                      child: Container(
                                        height: 14,
                                        decoration: BoxDecoration(
                                          color: item.$3,
                                          borderRadius: BorderRadius.circular(
                                            99,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            SizedBox(
                              width: 24,
                              child: Text(
                                '$count',
                                textAlign: TextAlign.right,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
                  const SizedBox(height: 2),
                ],
              ),
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: countFor(BookingState.newRequest) > 0
                  ? 'View new requests'
                  : 'No new requests',
              onPressed: countFor(BookingState.newRequest) > 0
                  ? () {
                      ref
                          .read(appStateProvider.notifier)
                          .setSegment(Segment.newRequests);
                      context.go('/appointments');
                    }
                  : null,
              enabled: countFor(BookingState.newRequest) > 0,
            ),
          ],
        ),
      ),
    );
  }
}

class RehabResponseScreen extends ConsumerStatefulWidget {
  const RehabResponseScreen({super.key, required this.bookingId});
  final String bookingId;
  @override
  ConsumerState<RehabResponseScreen> createState() =>
      _RehabResponseScreenState();
}

class _RehabResponseScreenState extends ConsumerState<RehabResponseScreen> {
  static final slots = afUpcomingSlots(windows: const ['11:00 AM – 01:00 PM', '02:00 PM – 04:00 PM', '10:00 AM – 12:00 PM']);
  String selected = slots.first;
  bool proposing = false;
  bool submitting = false;
  bool suitability = true;
  @override
  Widget build(BuildContext context) {
    final controller = ref.read(appStateProvider.notifier);
    final booking = controller.bookingById(widget.bookingId);
    if (booking == null) {
      return Scaffold(
        backgroundColor: AppColors.app,
        body: SafeArea(
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Request not found',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 15),
                PrimaryButton(label: 'Back', onPressed: () => context.pop()),
              ],
            ),
          ),
        ),
      );
    }
    Future<void> action(String name) async {
      setState(() => submitting = true);
      final ok = await controller.respondRehabilitation(
        booking.id,
        name,
        times: name == 'propose' ? [selected] : const [],
      );
      if (!mounted || !context.mounted) return;
      setState(() => submitting = false);
      if (ok) {
        context.pop();
      }
    }

    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 18),
                children: [
                  PageHeader(
                    title: 'Rehabilitation request',
                    onBack: () => context.pop(),
                  ),
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: AppColors.taupe,
                      borderRadius: BorderRadius.circular(28),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Rehabilitation · Centre',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: Color(0xFF4B3F33),
                                ),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                booking.title,
                                style: const TextStyle(
                                  fontSize: 20,
                                  height: 1.25,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 5),
                              Text(
                                booking.summary,
                                style: const TextStyle(
                                  fontSize: 12,
                                  height: 1.45,
                                  color: Color(0xFF4B3F33),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        GroupGlyph(group: ServiceGroup.rehabilitation),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  StatusPill(state: booking.state),
                  const SizedBox(height: 12),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const _SecondaryLabel('Programme Details'),
                        const SizedBox(height: 14),
                        DetailRow(
                          icon: LucideIcons.clock,
                          title:
                              '${booking.dateLabel} (${booking.requestedDate})',
                          subtitle: booking.requestedTimeWindow,
                        ),
                        const SizedBox(height: 13),
                        DetailRow(
                          icon: LucideIcons.calendar,
                          title: booking.broadArea,
                          subtitle: 'Facility location',
                        ),
                        const SizedBox(height: 13),
                        const Divider(height: 1),
                        const SizedBox(height: 11),
                        const Text(
                          'Fee & Payment Terms',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 4),
                        const Text(
                          'Fees and payment are agreed directly with the customer. The platform does not collect payment or commission for Rehabilitation centre services.',
                          style: TextStyle(
                            fontSize: 12,
                            height: 1.5,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Expanded(
                              child: _SecondaryLabel(
                                'Clinical Suitability Check',
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.oliveTint,
                                borderRadius: BorderRadius.circular(99),
                              ),
                              child: const Text(
                                'Facility Assessment',
                                style: TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.oliveInk,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Assess patient mobility, care dependency, and residential admission suitability before confirming.',
                          style: TextStyle(
                            fontSize: 12,
                            height: 1.45,
                            color: AppColors.muted,
                          ),
                        ),
                        CheckboxListTile(
                          value: suitability,
                          onChanged: (value) =>
                              setState(() => suitability = value ?? false),
                          title: const Text(
                            'Patient profile suitable for inpatient programme',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          activeColor: AppColors.ink,
                          contentPadding: EdgeInsets.zero,
                          controlAffinity: ListTileControlAffinity.trailing,
                          dense: true,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (proposing)
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Propose alternate times',
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 5),
                          const Text(
                            'Select an available slot to propose to the customer. The status will become “Proposed.”',
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.muted,
                            ),
                          ),
                          const SizedBox(height: 10),
                          RadioGroup<String>(
                            groupValue: selected,
                            onChanged: (v) => setState(() => selected = v!),
                            child: Column(
                              children: slots
                                  .map(
                                    (slot) => RadioListTile<String>(
                                      value: slot,
                                      contentPadding: EdgeInsets.zero,
                                      dense: true,
                                      activeColor: AppColors.ink,
                                      title: Text(
                                        slot,
                                        style: const TextStyle(fontSize: 11),
                                      ),
                                    ),
                                  )
                                  .toList(),
                            ),
                          ),
                          Row(
                            children: [
                              Expanded(
                                child: PrimaryButton(
                                  label: 'Send proposed slot',
                                  onPressed: null,
                                  enabled: false,
                                ),
                              ),
                              TextButton(
                                onPressed: () =>
                                    setState(() => proposing = false),
                                child: const Text(
                                  'Cancel',
                                  style: TextStyle(color: AppColors.muted),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    )
                  else if (booking.rehabDetails?.proposedTimes.isNotEmpty ??
                      false)
                    AppCard(
                      color: AppColors.amberTint,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Proposed times sent',
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 4),
                          const Text(
                            'Awaiting customer confirmation for:',
                            style: TextStyle(
                              fontSize: 12,
                              color: Color(0xFF7A5800),
                            ),
                          ),
                          ...booking.rehabDetails!.proposedTimes.map(
                            (time) => Text(
                              '• $time',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  const SizedBox(height: 10),
                  const Text(
                    'Open policy: Rehabilitation response contract & cancellation terms',
                    style: TextStyle(fontSize: 10, color: AppColors.muted),
                  ),
                ],
              ),
            ),
            if (booking.state == BookingState.confirmed)
              const Padding(
                padding: EdgeInsets.all(18),
                child: Text(
                  '✓ Confirmed with customer',
                  style: TextStyle(
                    fontSize: 14,
                    color: AppColors.oliveInk,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              )
            else
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    PrimaryButton(
                      label: submitting ? 'Confirming…' : 'Confirm programme',
                      onPressed: () => action('accept'),
                      enabled: false,
                      icon: LucideIcons.check,
                    ),
                    if (!proposing) ...[
                      const SizedBox(height: 8),
                      SizedBox(
                        width: double.infinity,
                        height: 46,
                        child: OutlinedButton.icon(
                          onPressed: () => setState(() => proposing = true),
                          icon: const Icon(LucideIcons.calendar, size: 16),
                          label: const Text(
                            'Propose alternative times',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.ink,
                            backgroundColor: Colors.white,
                            side: const BorderSide(color: AppColors.line),
                            shape: const StadiumBorder(),
                          ),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          Expanded(
                            child: TextButton.icon(
                              onPressed: null,
                              icon: const Icon(LucideIcons.x, size: 15),
                              label: const Text('Decline'),
                              style: TextButton.styleFrom(
                                foregroundColor: AppColors.brick,
                              ),
                            ),
                          ),
                          Expanded(
                            child: TextButton.icon(
                              onPressed: () => context.push('/help'),
                              icon: const Icon(
                                LucideIcons.helpCircle,
                                size: 15,
                              ),
                              label: const Text('Ask Operations'),
                              style: TextButton.styleFrom(
                                foregroundColor: AppColors.ink,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class ReplacementScreen extends ConsumerWidget {
  const ReplacementScreen({super.key, required this.bookingId});
  final String bookingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final booking = ref.read(appStateProvider.notifier).bookingById(bookingId);
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          children: [
            PageHeader(
              title: 'Replacement pending',
              onBack: () => context.pop(),
            ),
            Container(
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                color: AppColors.amberTint,
                borderRadius: BorderRadius.circular(28),
              ),
              child: const Column(
                children: [
                  Icon(
                    LucideIcons.alertTriangle,
                    size: 30,
                    color: Color(0xFF7A5800),
                  ),
                  SizedBox(height: 12),
                  Text(
                    'Replacement awaiting server confirmation',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
                  ),
                  SizedBox(height: 7),
                  Text(
                    'This app cannot confirm a replacement locally. The appointment remains pending until Operations records the replacement and the server returns the updated allocation.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 12,
                      height: 1.5,
                      color: Color(0xFF7A5800),
                    ),
                  ),
                ],
              ),
            ),
            if (booking != null) ...[
              const SizedBox(height: 14),
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Appointment',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: AppColors.muted,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      booking.title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${booking.dateLabel} · ${booking.requestedTimeWindow}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.muted,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      booking.bookingReference,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 18),
            PrimaryButton(
              label: 'Contact Operations Desk',
              onPressed: () => context.push('/help'),
              color: AppColors.amber,
              textColor: AppColors.ink,
            ),
            TextButton(
              onPressed: () => context.go('/appointments'),
              child: const Text(
                'Return to schedule',
                style: TextStyle(color: AppColors.muted),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SecondaryLabel extends StatelessWidget {
  const _SecondaryLabel(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Text(
    text.toUpperCase(),
    style: const TextStyle(
      fontSize: 10,
      fontWeight: FontWeight.w700,
      color: AppColors.muted,
      letterSpacing: .8,
    ),
  );
}
