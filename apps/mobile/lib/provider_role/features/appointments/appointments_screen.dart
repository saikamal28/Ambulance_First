import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../state/app_state.dart';

class AppointmentsScreen extends ConsumerWidget {
  const AppointmentsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    final groupServices = state.profile.serviceGroup.services;
    final showFilters =
        state.role != ProviderRole.rehab && groupServices.length > 1;
    final newCount = state.scopedBookings
        .where((b) => b.state == BookingState.newRequest)
        .length;
    final list = state.scopedBookings.where((b) {
      final matchesSegment = switch (state.segment) {
        Segment.newRequests => b.state == BookingState.newRequest,
        Segment.upcoming => {
          BookingState.upcoming,
          BookingState.accepted,
          BookingState.proposed,
          BookingState.confirmed,
          BookingState.replacementArranging,
          BookingState.replacementConfirmed,
        }.contains(b.state),
        Segment.past => {
          BookingState.completed,
          BookingState.cancelled,
          BookingState.conflict,
        }.contains(b.state),
      };
      final matchesService =
          state.serviceFilter == 'all' ||
          b.serviceName == state.serviceFilter ||
          b.title == state.serviceFilter;
      return matchesSegment && matchesService;
    }).toList();
    final byDay = <String, List<Booking>>{};
    for (final booking in list) {
      byDay.putIfAbsent(booking.dateLabel, () => []).add(booking);
    }

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 112),
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Appointments',
                  style: TextStyle(
                    fontSize: 28,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -.65,
                  ),
                ),
              ),
              CircleIconButton(
                icon: LucideIcons.refreshCw,
                label: 'Refresh',
                onPressed: controller.refreshData,
                size: 40,
                iconSize: 17,
              ),
            ],
          ),
          const SizedBox(height: 17),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(99),
              border: Border.all(color: AppColors.line.withValues(alpha: .8)),
            ),
            child: Row(
              children: [
                _SegmentButton(
                  label: 'New',
                  segment: Segment.newRequests,
                  active: state.segment,
                  hasDot: newCount > 0,
                  onTap: controller.setSegment,
                ),
                _SegmentButton(
                  label: 'Upcoming',
                  segment: Segment.upcoming,
                  active: state.segment,
                  onTap: controller.setSegment,
                ),
                _SegmentButton(
                  label: 'Past',
                  segment: Segment.past,
                  active: state.segment,
                  onTap: controller.setSegment,
                ),
              ],
            ),
          ),
          if (showFilters) ...[
            const SizedBox(height: 14),
            SizedBox(
              height: 36,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: [
                  _FilterChip(
                    label: 'All services',
                    active: state.serviceFilter == 'all',
                    onTap: () => controller.setServiceFilter('all'),
                  ),
                  ...groupServices.map(
                    (service) => _FilterChip(
                      label: service,
                      active: state.serviceFilter == service,
                      onTap: () => controller.setServiceFilter(service),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 18),
          if (list.isEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 48),
              child: AppCard(
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 36,
                ),
                radius: 28,
                child: Column(
                  children: [
                    const Icon(
                      LucideIcons.calendar,
                      size: 34,
                      color: AppColors.muted,
                    ),
                    const SizedBox(height: 14),
                    Text(
                      switch (state.segment) {
                        Segment.newRequests => 'No new requests',
                        Segment.upcoming => 'Nothing scheduled',
                        Segment.past => 'No past bookings',
                      },
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      switch (state.segment) {
                        Segment.newRequests => "We'll notify you when a booking arrives for your service group.",
                        Segment.upcoming => 'Accepted bookings and confirmed appointments appear here.',
                        Segment.past => 'Past completed or cancelled bookings will be recorded here.',
                      },
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 13,
                        height: 1.5,
                        color: AppColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
            )
          else
            ...byDay.entries.map(
              (entry) => Padding(
                padding: const EdgeInsets.only(bottom: 22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(left: 2, bottom: 10),
                      child: Text(
                        entry.key.toUpperCase(),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1,
                          color: AppColors.muted,
                        ),
                      ),
                    ),
                    ...entry.value.map(
                      (booking) => Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: _AppointmentCard(
                          booking: booking,
                          onTap: () {
                            if (booking.type == ServiceType.rehabilitation) {
                              context.push(
                                booking.state == BookingState.newRequest ||
                                        booking.state == BookingState.proposed
                                    ? '/rehab/${booking.id}'
                                    : '/appointment/${booking.id}',
                              );
                            } else {
                              context.push(
                                booking.state == BookingState.newRequest
                                    ? '/booking/${booking.id}'
                                    : '/appointment/${booking.id}',
                              );
                            }
                          },
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _SegmentButton extends StatelessWidget {
  const _SegmentButton({
    required this.label,
    required this.segment,
    required this.active,
    required this.onTap,
    this.hasDot = false,
  });
  final String label;
  final Segment segment, active;
  final bool hasDot;
  final ValueChanged<Segment> onTap;
  @override
  Widget build(BuildContext context) {
    final selected = segment == active;
    return Expanded(
      child: InkWell(
        onTap: () => onTap(segment),
        borderRadius: BorderRadius.circular(99),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          height: 42,
          decoration: BoxDecoration(
            color: selected ? AppColors.ink : Colors.transparent,
            borderRadius: BorderRadius.circular(99),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(
                label,
                style: TextStyle(
                  color: selected ? Colors.white : AppColors.muted,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (hasDot) ...[
                const SizedBox(width: 7),
                Container(
                  width: 7,
                  height: 7,
                  decoration: const BoxDecoration(
                    color: AppColors.amber,
                    shape: BoxShape.circle,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.active,
    required this.onTap,
  });
  final String label;
  final bool active;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(right: 8),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(99),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? AppColors.ink : Colors.white,
          borderRadius: BorderRadius.circular(99),
          border: active ? null : Border.all(color: AppColors.line),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: active ? Colors.white : AppColors.muted,
          ),
        ),
      ),
    ),
  );
}

class _AppointmentCard extends StatelessWidget {
  const _AppointmentCard({required this.booking, required this.onTap});
  final Booking booking;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.serviceFill(booking.group),
    borderRadius: BorderRadius.circular(24),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(24),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: Colors.black.withValues(alpha: .05)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                StatusPill(state: booking.state),
                if (booking.offlineSyncPending) ...[
                  const SizedBox(width: 7),
                  const _PendingTag(),
                ],
                const Spacer(),
                Flexible(child: ServicePill(group: booking.group)),
              ],
            ),
            const SizedBox(height: 11),
            Text(
              booking.serviceName.isNotEmpty
                  ? booking.serviceName
                  : booking.title,
              style: const TextStyle(
                fontSize: 16,
                height: 1.35,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              booking.summary,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                height: 1.45,
                color: AppColors.ink.withValues(alpha: .85),
              ),
            ),
            const SizedBox(height: 12),
            Container(height: 1, color: Colors.black.withValues(alpha: .1)),
            const SizedBox(height: 10),
            Row(
              children: [
                const Icon(LucideIcons.clock, size: 14, color: AppColors.muted),
                const SizedBox(width: 5),
                Expanded(
                  child: Text(
                    booking.requestedTimeWindow,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                const Icon(
                  LucideIcons.mapPin,
                  size: 14,
                  color: AppColors.muted,
                ),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    booking.broadArea,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}

class _PendingTag extends StatelessWidget {
  const _PendingTag();
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
    decoration: BoxDecoration(
      color: AppColors.amberTint,
      border: Border.all(color: AppColors.amber),
      borderRadius: BorderRadius.circular(99),
    ),
    child: const Text(
      'Pending Sync',
      style: TextStyle(
        fontSize: 9,
        fontWeight: FontWeight.w700,
        color: Color(0xFF7A5800),
      ),
    ),
  );
}
