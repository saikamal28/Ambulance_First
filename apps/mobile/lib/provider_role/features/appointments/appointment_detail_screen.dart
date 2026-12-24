import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../shared/collect_payment_card.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../state/app_state.dart';

class AppointmentDetailScreen extends ConsumerWidget {
  const AppointmentDetailScreen({super.key, required this.bookingId});
  final String bookingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    final booking = controller.bookingById(bookingId);
    if (booking == null) {
      return Scaffold(
        backgroundColor: AppColors.app,
        body: SafeArea(
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  "This booking isn't available.",
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 18),
                PrimaryButton(
                  label: 'Back to appointments',
                  onPressed: () => context.pop(),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final isDoctor =
        state.canCancelHomeCare && booking.type == ServiceType.homeCare;
    final isCancelled = booking.state == BookingState.cancelled;
    final isReplacement = booking.state == BookingState.replacementArranging;
    final isReplacementConfirmed =
        booking.state == BookingState.replacementConfirmed;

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
                    title: 'Appointment',
                    onBack: () => context.pop(),
                    trailing: InkWell(
                      onTap: () => context.push('/help'),
                      child: const Icon(
                        LucideIcons.helpCircle,
                        size: 20,
                        semanticLabel: 'Help',
                        color: AppColors.ink,
                      ),
                    ),
                  ),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            StatusPill(state: booking.state),
                            const Spacer(),
                            ServicePill(group: booking.group),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          booking.title,
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w700,
                            height: 1.3,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          booking.summary,
                          style: const TextStyle(
                            fontSize: 13,
                            height: 1.45,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 13),
                        const Divider(height: 1),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            const Icon(
                              LucideIcons.clock,
                              size: 15,
                              color: AppColors.muted,
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                booking.requestedTimeWindow,
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            const SizedBox(width: 6),
                            Text(
                              booking.bookingReference,
                              style: const TextStyle(
                                fontSize: 10,
                                color: AppColors.muted,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (isReplacement) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      color: AppColors.amberTint,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const Icon(
                                LucideIcons.alertTriangle,
                                size: 18,
                                color: Color(0xFF7A5800),
                              ),
                              const SizedBox(width: 8),
                              const Text(
                                'Replacement in progress',
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 7),
                          const Text(
                            'Operations has been notified and is coordinating a replacement clinician. Your record stays active until replaced.',
                            style: TextStyle(
                              fontSize: 12,
                              height: 1.5,
                              color: Color(0xFF7A5800),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  if (isReplacementConfirmed) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      color: AppColors.oliveTint,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            LucideIcons.userCheck,
                            size: 20,
                            color: AppColors.oliveInk,
                          ),
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Replacement confirmed',
                                  style: TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.oliveInk,
                                  ),
                                ),
                                SizedBox(height: 4),
                                Text(
                                  'Operations has successfully reassigned this booking to a replacement clinician.',
                                  style: TextStyle(
                                    fontSize: 12,
                                    height: 1.45,
                                    color: AppColors.oliveInk,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const _Label('Progress Timeline'),
                        const SizedBox(height: 18),
                        ...booking.timeline.asMap().entries.map(
                              (entry) => _TimelineRow(
                                item: entry.value,
                                index: entry.key,
                                last: entry.key == booking.timeline.length - 1,
                              ),
                            ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const _Label('Visit Information'),
                        const SizedBox(height: 15),
                        DetailRow(
                          icon: LucideIcons.mapPin,
                          title: booking.broadArea,
                          subtitle:
                              booking.releasedDetails?.serviceLocationSummary,
                        ),
                        if (booking.releasedDetails?.specialInstructions !=
                            null) ...[
                          const SizedBox(height: 13),
                          const Divider(height: 1),
                          const SizedBox(height: 11),
                          DetailRow(
                            icon: LucideIcons.checkCircle2,
                            title:
                                booking.releasedDetails!.specialInstructions!,
                          ),
                        ],
                        const SizedBox(height: 12),
                        const Divider(height: 1),
                        const SizedBox(height: 11),
                        if (booking.releasedDetails?.contactChannelAvailable ??
                            false)
                          Row(
                            children: [
                              const Expanded(
                                child: Text(
                                  'In-app coordination channel',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AppColors.muted,
                                  ),
                                ),
                              ),
                              TextButton.icon(
                                onPressed: () => context.push('/help'),
                                icon: const Icon(
                                  LucideIcons.phoneCall,
                                  size: 15,
                                ),
                                label: const Text(
                                  'Open channel',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                style: TextButton.styleFrom(
                                  foregroundColor: AppColors.ink,
                                  backgroundColor: AppColors.app,
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 11,
                                    vertical: 6,
                                  ),
                                ),
                              ),
                            ],
                          )
                        else
                          const Text(
                            "Contact details aren't available for this booking. Use Help to reach Operations.",
                            style: TextStyle(
                              fontSize: 11,
                              color: AppColors.muted,
                              fontStyle: FontStyle.italic,
                            ),
                          ),
                      ],
                    ),
                  ),
                  if (booking.offlineSyncPending) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      color: AppColors.amberTint,
                      child: Row(
                        children: [
                          const Icon(
                            LucideIcons.refreshCw,
                            size: 17,
                            color: Color(0xFF7A5800),
                          ),
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Pending Server Sync',
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                Text(
                                  'Action queued offline. Will reconcile when online.',
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: Color(0xFF7A5800),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  if (!isCancelled &&
                      !isReplacement &&
                      !isReplacementConfirmed &&
                      booking.type == ServiceType.homeCare) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const _Label('Visit Lifecycle'),
                          const SizedBox(height: 12),
                          if (booking.state == BookingState.upcoming ||
                              booking.state == BookingState.accepted ||
                              booking.state == BookingState.confirmed)
                            PrimaryButton(
                              label: 'Start visit (Arrived on site)',
                              onPressed: state.canStartVisit
                                  ? () => controller.startVisit(booking.id)
                                  : null,
                              enabled: state.canStartVisit,
                            ),
                          if (booking.state == BookingState.inProgress)
                            PrimaryButton(
                              label: 'Complete visit (Finished care)',
                              onPressed: state.canCompleteVisit
                                  ? () => controller.completeVisit(booking.id)
                                  : null,
                              enabled: state.canCompleteVisit,
                              color: AppColors.olive,
                              textColor: Colors.white,
                            ),
                          // The visit fee still owed (server); cash/UPI/card taken at the door is recorded here.
                          if ((booking.state == BookingState.inProgress ||
                                  booking.state == BookingState.completed) &&
                              ref.read(appStateProvider.notifier).isSharedBooking(booking.id)) ...[
                            const SizedBox(height: 12),
                            CollectPaymentCard(bookingId: booking.id, accent: AppColors.oliveInk),
                          ],
                          if (booking.state == BookingState.completed)
                            Center(
                              child: Text(
                                '✓ Visit completed and recorded.',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                  if (state.canReportIssue &&
                      !isCancelled &&
                      booking.state != BookingState.completed) ...[
                    const SizedBox(height: 12),
                    SizedBox(
                      height: 46,
                      child: OutlinedButton.icon(
                        onPressed: () => context.push('/report/${booking.id}'),
                        icon: const Icon(LucideIcons.alertCircle, size: 16),
                        label: const Text(
                          'Report on-ground access or schedule issue',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.muted,
                          backgroundColor: Colors.white,
                          side: const BorderSide(color: AppColors.line),
                          shape: const StadiumBorder(),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: AppColors.line)),
                boxShadow: [
                  BoxShadow(
                    color: Color(0x101C1B1A),
                    blurRadius: 16,
                    offset: Offset(0, -5),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (const {BookingState.accepted, BookingState.upcoming, BookingState.confirmed}
                          .contains(booking.state) &&
                      ref.read(appStateProvider.notifier).isSharedBooking(booking.id)) ...[
                    SizedBox(
                      width: double.infinity,
                      height: 48,
                      child: OutlinedButton.icon(
                        onPressed: () => context.push('/reschedule/${booking.id}'),
                        icon: const Icon(LucideIcons.calendarClock, size: 16),
                        label: const Text('Propose a new time',
                            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.ink,
                          side: const BorderSide(color: AppColors.line),
                          shape: const StadiumBorder(),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  if (isDoctor &&
                      !isCancelled &&
                      !isReplacementConfirmed &&
                      booking.state != BookingState.completed) ...[
                    SizedBox(
                      width: double.infinity,
                      height: 54,
                      child: OutlinedButton(
                        onPressed: () => context.push('/cancel/${booking.id}'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.brown,
                          side: const BorderSide(
                            color: AppColors.brown,
                            width: 1.5,
                          ),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Cancel appointment',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  SizedBox(
                    width: double.infinity,
                    height: 48,
                    child: FilledButton.icon(
                      onPressed: () => context.push('/help'),
                      icon: const Icon(LucideIcons.helpCircle, size: 16),
                      label: const Text(
                        'Contact Operations for Help',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.app,
                        foregroundColor: AppColors.ink,
                        shape: const StadiumBorder(),
                        elevation: 0,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Text(
        text.toUpperCase(),
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: AppColors.muted,
          letterSpacing: 1,
        ),
      );
}

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({
    required this.item,
    required this.index,
    required this.last,
  });
  final BookingTimelineItem item;
  final int index;
  final bool last;
  @override
  Widget build(BuildContext context) {
    final completed = item.status == TimelineStatus.completed;
    final current = item.status == TimelineStatus.current ||
        item.status == TimelineStatus.attention;
    final cancelled = item.status == TimelineStatus.cancelled;
    final color = completed
        ? AppColors.olive
        : current
            ? AppColors.amber
            : cancelled
                ? AppColors.brick
                : AppColors.sunken;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 25,
            child: Column(
              children: [
                Container(
                  width: 20,
                  height: 20,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: color,
                    shape: BoxShape.circle,
                    boxShadow: current
                        ? [
                            const BoxShadow(
                              color: AppColors.amberTint,
                              blurRadius: 0,
                              spreadRadius: 4,
                            ),
                          ]
                        : null,
                  ),
                  child: Text(
                    completed
                        ? '✓'
                        : cancelled
                            ? '×'
                            : '${index + 1}',
                    style: TextStyle(
                      fontSize: 9,
                      fontWeight: FontWeight.w700,
                      color:
                          completed || cancelled ? Colors.white : AppColors.ink,
                    ),
                  ),
                ),
                if (!last)
                  Expanded(
                    child: Container(
                      width: 1.5,
                      color: AppColors.line,
                      margin: const EdgeInsets.symmetric(vertical: 3),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 9),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(bottom: 17),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.step,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (item.note != null && item.note!.isNotEmpty)
                    Text(
                      item.note!,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.muted,
                        height: 1.4,
                      ),
                    ),
                ],
              ),
            ),
          ),
          Text(
            item.timestamp ?? 'Waiting',
            style: const TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w500,
              color: AppColors.muted,
            ),
          ),
        ],
      ),
    );
  }
}
