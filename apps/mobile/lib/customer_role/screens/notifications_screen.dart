import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  String _selectedCategory = 'All';

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final categories = [
      'All',
      'Booking',
      'Quote',
      'Payment',
      'Assignment',
      'Support'
    ];

    final filtered = state.notifications.where((n) {
      if (_selectedCategory == 'All') return true;
      return n.category == _selectedCategory;
    }).toList();

    final Map<String, List<AppNotification>> grouped = {
      'Today': [],
      'Yesterday': [],
      'Earlier': [],
      'Date not provided': [],
    };

    for (final n in filtered) {
      final ts = n.timestamp.trim();
      if (ts.isEmpty) {
        grouped['Date not provided']!.add(n);
      } else if (ts.toLowerCase().contains('yesterday')) {
        grouped['Yesterday']!.add(n);
      } else if (RegExp(
              r'\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b',
              caseSensitive: false)
          .hasMatch(ts)) {
        grouped['Earlier']!.add(n);
      } else {
        grouped['Today']!.add(n);
      }
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Notifications',
          subtitle: state.unreadNotificationCount > 0
              ? '${state.unreadNotificationCount} unread'
              : 'All caught up',
          onBack: state.goBack,
          trailing: TextButton(
            onPressed: state.unreadNotificationCount > 0
                ? () {
                    state.markAllNotificationsRead();
                    state.showToast('All notifications marked as read.');
                  }
                : null,
            child: const Text(
              'Mark all read',
              style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
            ),
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Category Filter Chips
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final cat in categories)
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(cat),
                            selected: _selectedCategory == cat,
                            selectedColor: AppColors.primaryTealLight,
                            onSelected: (_) =>
                                setState(() => _selectedCategory = cat),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),

                // Push Settings Row
                InkWell(
                  onTap: () => _openPushSheet(context),
                  borderRadius: BorderRadius.circular(14),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceSlate,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.notifications_active_outlined,
                            size: 18, color: AppColors.primaryTeal),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            state.pushAlerts
                                ? 'Live trip & quote alerts are active'
                                : 'Push notifications paused',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                              color: AppColors.primaryDark,
                            ),
                          ),
                        ),
                        const Text(
                          'Configure',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryTeal,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),

                if (filtered.isEmpty)
                  const EmptyStateCard(
                    title: 'No notifications in this category',
                    description:
                        'Dispatch, quote, and payment updates will appear here.',
                    icon: Icons.notifications_none_outlined,
                  )
                else
                  for (final groupEntry in grouped.entries)
                    if (groupEntry.value.isNotEmpty) ...[
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8, top: 6),
                        child: Text(
                          groupEntry.key,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                            color: AppColors.secondaryText,
                          ),
                        ),
                      ),
                      for (final n in groupEntry.value)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: InkWell(
                            onTap: () {
                              state.markNotificationRead(n.id);
                              state.navigateTo(
                                  n.targetScreen ?? AppScreen.bookingDetail);
                            },
                            borderRadius: BorderRadius.circular(18),
                            child: Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.circular(18),
                                border: Border.all(
                                  color: n.read
                                      ? AppColors.cardBorder
                                      : AppColors.primaryTeal.withAlpha(110),
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    width: 10,
                                    height: 10,
                                    margin: const EdgeInsets.only(
                                        top: 5, right: 10),
                                    decoration: BoxDecoration(
                                      color: n.read
                                          ? Colors.transparent
                                          : AppColors.goldUnread,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Text(
                                                n.title,
                                                style: TextStyle(
                                                  fontSize: 14,
                                                  fontWeight: n.read
                                                      ? FontWeight.w600
                                                      : FontWeight.w800,
                                                  color: AppColors.primaryDark,
                                                ),
                                              ),
                                            ),
                                            if (n.timestamp.isNotEmpty)
                                              Text(
                                                n.timestamp,
                                                style: const TextStyle(
                                                  fontSize: 11,
                                                  color:
                                                      AppColors.secondaryText,
                                                ),
                                              ),
                                          ],
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          n.body,
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            color: AppColors.secondaryText,
                                            height: 1.4,
                                          ),
                                        ),
                                        const SizedBox(height: 6),
                                        StatusPill(
                                          label: n.category,
                                          variant: StatusPillVariant.muted,
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                    ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _openPushSheet(BuildContext context) {
    final state = AppScope.read(context);
    showAppBottomSheet(
      context: context,
      title: 'Push Alert Settings',
      child: StatefulBuilder(
        builder: (ctx, setSheetState) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SwitchListTile(
                value: state.pushAlerts,
                contentPadding: EdgeInsets.zero,
                activeThumbColor: AppColors.primaryTeal,
                title: const Text('Dispatch & Live Vehicle Alerts'),
                subtitle: const Text(
                    'Get notified when your ambulance arrives at pickup or quotes are issued.'),
                onChanged: (val) async {
                  final saving = state.setPushAlerts(val);
                  setSheetState(() {});
                  await saving;
                  if (ctx.mounted) setSheetState(() {});
                },
              ),
              const SizedBox(height: 12),
              PrimaryButton(
                label: 'Done',
                onPressed: () => Navigator.of(ctx).pop(),
              ),
            ],
          );
        },
      ),
    );
  }
}
