import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../../shared/af_app_data.dart';
import '../../state/app_state.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  static List<(String, String, String)> get _week => afCurrentWeek();

  static String _monthName(String isoDate) {
    const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
      'October', 'November', 'December'];
    final d = DateTime.tryParse(isoDate);
    return d == null ? '' : names[d.month - 1];
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    final bookings = state.scopedBookings;
    final newRequests = bookings
        .where((b) => b.state == BookingState.newRequest)
        .toList();
    final upcoming = bookings
        .where(
          (b) => {
            BookingState.accepted,
            BookingState.upcoming,
            BookingState.inProgress,
            BookingState.confirmed,
            BookingState.replacementArranging,
            BookingState.replacementConfirmed,
          }.contains(b.state),
        )
        .toList();

    void openAppointments(Segment segment) {
      controller.setSegment(segment);
      context.go('/appointments');
    }

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 108),
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Hi, ${state.profile.name}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 26,
                        height: 1.2,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -.65,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            state.role.isRehab
                                ? 'Rehabilitation Centre'
                                : state.profile.serviceGroup.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.muted,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              CircleIconButton(
                icon: LucideIcons.bell,
                label: 'Notifications',
                onPressed: () => context.push('/notifications'),
                badge: state.unreadCount > 0,
                size: 44,
              ),
              const SizedBox(width: 9),
              InkWell(
                onTap: () => context.go('/profile'),
                borderRadius: BorderRadius.circular(99),
                child: Container(
                  width: 44,
                  height: 44,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: AppColors.amber,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 2),
                  ),
                  child: Text(
                    state.profile.initials,
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 14,
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          Row(
            children: _week.map((day) {
              final selected = state.selectedDate == day.$3;
              final hasBookings = bookings.any(
                (b) => b.requestedDate == day.$3,
              );
              return Expanded(
                child: Semantics(
                  label:
                      '${day.$1} ${day.$2} ${_monthName(day.$3)}${hasBookings ? ', has appointments' : ''}',
                  button: true,
                  child: InkWell(
                    onTap: () => controller.setDate(day.$3),
                    borderRadius: BorderRadius.circular(30),
                    child: Column(
                      children: [
                        Text(
                          day.$1,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w500,
                            color: AppColors.muted,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Container(
                          width: 42,
                          height: 44,
                          decoration: BoxDecoration(
                            color: selected ? AppColors.amber : Colors.white,
                            shape: BoxShape.circle,
                            border: selected
                                ? null
                                : Border.all(
                                    color: AppColors.line.withValues(alpha: .8),
                                  ),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(
                                day.$2,
                                style: TextStyle(
                                  fontSize: 14,
                                  height: 1,
                                  fontWeight: selected
                                      ? FontWeight.w700
                                      : FontWeight.w600,
                                ),
                              ),
                              if (hasBookings) ...[
                                const SizedBox(height: 4),
                                Container(
                                  width: 5,
                                  height: 5,
                                  decoration: BoxDecoration(
                                    color: selected
                                        ? AppColors.ink
                                        : AppColors.amber,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: 24),
          SectionTitle(
            'Today',
            trailing: TextButton.icon(
              onPressed: () => openAppointments(Segment.newRequests),
              style: TextButton.styleFrom(
                foregroundColor: AppColors.muted,
                padding: EdgeInsets.zero,
              ),
              icon: const Text(
                'See all',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
              ),
              label: const Icon(LucideIcons.chevronRight, size: 16),
            ),
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 260,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                InkWell(
                  onTap: () => openAppointments(Segment.newRequests),
                  borderRadius: BorderRadius.circular(28),
                  child: Container(
                    width: 300,
                    height: 260,
                    margin: const EdgeInsets.only(right: 12),
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: AppColors.amberHero,
                      borderRadius: BorderRadius.circular(28),
                    ),
                    child: Stack(
                      children: [
                        const Positioned(
                          left: 20,
                          top: 20,
                          right: 15,
                          child: _HeroText(),
                        ),
                        const Positioned(
                          left: 0,
                          right: 0,
                          bottom: 0,
                          child: HomeHeroScene(),
                        ),
                        Positioned(
                          right: 17,
                          bottom: 14,
                          child: Container(
                            width: 38,
                            height: 38,
                            decoration: const BoxDecoration(
                              color: Color(0xFFFFE6A5),
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              LucideIcons.arrowUpRight,
                              size: 18,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                InkWell(
                  onTap: () => openAppointments(Segment.upcoming),
                  borderRadius: BorderRadius.circular(28),
                  child: Container(
                    width: 140,
                    height: 260,
                    padding: const EdgeInsets.all(16),
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: AppColors.taupe,
                      borderRadius: BorderRadius.circular(28),
                    ),
                    child: Stack(
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'UPCOMING',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.1,
                                color: Color(0xFF4B3F33),
                              ),
                            ),
                            const SizedBox(height: 5),
                            Text(
                              '${upcoming.length} scheduled',
                              style: const TextStyle(
                                fontSize: 18,
                                height: 1.2,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const Spacer(),
                            const Text(
                              'Tap to view upcoming schedule',
                              style: TextStyle(
                                fontSize: 12,
                                height: 1.4,
                                color: Color(0xFF4B3F33),
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                            const SizedBox(height: 8),
                          ],
                        ),
                        const Positioned(
                          left: -16,
                          right: -16,
                          bottom: -16,
                          child: Opacity(
                            opacity: .65,
                            child: HomeHeroScene(evening: true),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 28),
          SectionTitle(
            'New requests',
            trailing: newRequests.isEmpty
                ? null
                : TextButton.icon(
                    onPressed: () => openAppointments(Segment.newRequests),
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.muted,
                      padding: EdgeInsets.zero,
                    ),
                    icon: Text(
                      'See all (${newRequests.length})',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    label: const Icon(LucideIcons.chevronRight, size: 16),
                  ),
          ),
          const SizedBox(height: 12),
          if (newRequests.isEmpty)
            AppCard(
              padding: const EdgeInsets.all(22),
              child: const Column(
                children: [
                  Text(
                    'No pending requests',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                  ),
                  SizedBox(height: 5),
                  Text(
                    'When customer bookings match your coverage, they will appear here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 13,
                      color: AppColors.muted,
                      height: 1.5,
                    ),
                  ),
                ],
              ),
            )
          else
            SizedBox(
              height: 180,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: newRequests.length > 6 ? 6 : newRequests.length,
                separatorBuilder: (_, __) => const SizedBox(width: 12),
                itemBuilder: (context, index) {
                  final booking = newRequests[index];
                  return InkWell(
                    onTap: () => context.push('/booking/${booking.id}'),
                    borderRadius: BorderRadius.circular(24),
                    child: Container(
                      width: 200,
                      height: 180,
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppColors.serviceFill(booking.group),
                        border: Border.all(
                          color: Colors.black.withValues(alpha: .05),
                        ),
                        borderRadius: BorderRadius.circular(24),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            booking.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 16,
                              height: 1.3,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Expanded(
                            child: Text(
                              booking.summary,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                height: 1.45,
                                color: AppColors.ink,
                              ),
                            ),
                          ),
                          Container(
                            height: 1,
                            color: Colors.black.withValues(alpha: .1),
                          ),
                          const SizedBox(height: 9),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  booking.dateLabel,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              Flexible(
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: .9),
                                    borderRadius: BorderRadius.circular(99),
                                  ),
                                  child: Text(
                                    booking.group.label,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      color: AppColors.serviceInk(
                                        booking.group,
                                      ),
                                      fontSize: 10,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
          const SizedBox(height: 28),
          AppCard(
            padding: const EdgeInsets.all(16),
            onTap: () => context.push('/overview'),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'WORKLOAD OVERVIEW',
                        style: TextStyle(
                          fontSize: 11,
                          color: AppColors.muted,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1,
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'This week at a glance',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 3),
                      const Text(
                        'View workload counts by booking status',
                        style: TextStyle(fontSize: 12, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                Container(
                  width: 40,
                  height: 40,
                  decoration: const BoxDecoration(
                    color: AppColors.app,
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(LucideIcons.chevronRight, size: 19),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(
                'Updated ${state.lastUpdated}',
                style: const TextStyle(fontSize: 12, color: AppColors.muted),
              ),
              const SizedBox(width: 10),
              InkWell(
                onTap: controller.refreshData,
                child: const Row(
                  children: [
                    Icon(LucideIcons.refreshCw, size: 12),
                    SizedBox(width: 5),
                    Text(
                      'Refresh',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _HeroText extends ConsumerWidget {
  const _HeroText();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(
      appStateProvider.select(
        (state) => state.scopedBookings
            .where((booking) => booking.state == BookingState.newRequest)
            .length,
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          count > 0 ? '$count new requests' : "You're all caught up",
          style: const TextStyle(
            fontSize: 24,
            height: 1.2,
            fontWeight: FontWeight.w700,
            letterSpacing: -.5,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          count > 0 ? 'Review and accept' : 'New requests appear here.',
          style: TextStyle(
            fontSize: 14,
            color: AppColors.ink.withValues(alpha: .82),
          ),
        ),
      ],
    );
  }
}
