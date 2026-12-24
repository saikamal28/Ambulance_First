import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../state/app_state.dart';

class DoctorCancelScreen extends ConsumerStatefulWidget {
  const DoctorCancelScreen({super.key, required this.bookingId});
  final String bookingId;
  @override
  ConsumerState<DoctorCancelScreen> createState() => _DoctorCancelScreenState();
}

class _DoctorCancelScreenState extends ConsumerState<DoctorCancelScreen> {
  static const reasons = [
    'Unwell',
    'Schedule clash',
    'Emergency',
    'Transportation delay',
    'Other administrative reason',
  ];
  String reason = reasons.first;
  bool _sending = false;

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    final booking = controller.bookingById(widget.bookingId);
    if (!state.canCancelHomeCare ||
        booking == null ||
        booking.type != ServiceType.homeCare) {
      return Scaffold(
        backgroundColor: AppColors.app,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 52,
                    height: 52,
                    decoration: const BoxDecoration(
                      color: AppColors.brickTint,
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      LucideIcons.alertTriangle,
                      color: AppColors.brick,
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Access restricted',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 7),
                  const Text(
                    'Only doctor providers may cancel Home Care appointments.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 13, color: AppColors.muted),
                  ),
                  const SizedBox(height: 20),
                  PrimaryButton(
                    label: 'Return to appointment',
                    onPressed: () => context.pop(),
                    color: AppColors.ink,
                    textColor: Colors.white,
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }



    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
                children: [
                  PageHeader(
                    title: 'Cancel appointment',
                    onBack: () => context.pop(),
                  ),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          booking.title,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 7),
                        Row(
                          children: [
                            const Icon(
                              LucideIcons.clock,
                              size: 15,
                              color: AppColors.muted,
                            ),
                            const SizedBox(width: 7),
                            Expanded(
                              child: Text(
                                '${booking.dateLabel} · ${booking.requestedTimeWindow}',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.muted,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Cancellation timing and replacement eligibility are calculated by the server from the booking timestamp.',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    color: AppColors.amberTint,
                    child: const Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(LucideIcons.info, size: 19, color: Color(0xFF7A5800)),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'You can cancel up to 2 hours before the visit starts. Inside 2 hours, call the Operations desk instead. Operations is alerted at once and arranges another doctor for the customer.',
                            style: TextStyle(fontSize: 12, height: 1.5, color: Color(0xFF7A5800)),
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
                        Row(
                          children: [
                            const Expanded(
                              child: Text(
                                'Reason for cancellation',
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            Text(
                              'Non-clinical only',
                              style: const TextStyle(
                                fontSize: 10,
                                color: AppColors.muted,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        ...reasons.map(
                          (option) => Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: InkWell(
                              onTap: () => setState(() => reason = option),
                              borderRadius: BorderRadius.circular(13),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 13,
                                  vertical: 12,
                                ),
                                decoration: BoxDecoration(
                                  color: reason == option
                                      ? AppColors.amberTint
                                      : Colors.white,
                                  borderRadius: BorderRadius.circular(13),
                                  border: Border.all(
                                    color: reason == option
                                        ? AppColors.amber
                                        : AppColors.line,
                                  ),
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        option,
                                        style: TextStyle(
                                          fontSize: 13,
                                          fontWeight: reason == option
                                              ? FontWeight.w600
                                              : FontWeight.w400,
                                        ),
                                      ),
                                    ),
                                    Icon(
                                      reason == option
                                          ? LucideIcons.circle
                                          : LucideIcons.circle,
                                      size: 17,
                                      color: reason == option
                                          ? AppColors.ink
                                          : AppColors.muted,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                        const Text(
                          'Open policy: Cancellation reason taxonomy & customer notification',
                          style: TextStyle(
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
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  PrimaryButton(
                    label: _sending ? 'Cancelling…' : 'Cancel appointment',
                    onPressed: _sending
                        ? null
                        : () async {
                            setState(() => _sending = true);
                            final ok = await controller.cancelDoctorAppointment(widget.bookingId, reason);
                            if (!mounted) return;
                            setState(() => _sending = false);
                            if (ok && context.mounted) context.pop();
                          },
                    enabled: !_sending,
                    color: AppColors.brown,
                    textColor: Colors.white,
                  ),
                  const SizedBox(height: 4),
                  TextButton(
                    onPressed: () => context.pop(),
                    child: const Text(
                      'Keep appointment',
                      style: TextStyle(
                        color: AppColors.muted,
                        fontWeight: FontWeight.w600,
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
