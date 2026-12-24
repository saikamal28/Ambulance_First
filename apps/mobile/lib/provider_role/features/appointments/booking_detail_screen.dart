import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../state/app_state.dart';

class BookingDetailScreen extends ConsumerWidget {
  const BookingDetailScreen({super.key, required this.bookingId});
  final String bookingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    final booking = controller.bookingById(bookingId);
    if (booking == null) return _NotAvailable(onBack: () => context.pop());
    // A booking without a fee can still be accepted: the accept sheet asks for the provider's fee.

    Future<void> accept() async {
      if (state.network == NetworkMode.offline) return;
      controller.resetAcceptResult();
      final result = await showModalBottomSheet<String>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        barrierColor: const Color(0x66000000),
        builder: (_) => _AcceptSheet(bookingId: booking.id),
      );
      if (result == 'success' && context.mounted) {
        context.push('/appointment/${booking.id}');
      }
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
                  PageHeader(title: 'Booking request', onBack: () => context.pop()),
                  Container(
                    padding: const EdgeInsets.all(20),
                    margin: const EdgeInsets.only(bottom: 14),
                    decoration: BoxDecoration(
                      color: AppColors.serviceFill(booking.group),
                      borderRadius: BorderRadius.circular(28),
                      border: Border.all(color: Colors.black.withValues(alpha: .05)),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              ServicePill(group: booking.group),
                              const SizedBox(height: 12),
                              Text(
                                booking.title,
                                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, height: 1.25),
                              ),
                              const SizedBox(height: 5),
                              Text(booking.summary, style: const TextStyle(fontSize: 13, height: 1.5)),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        GroupGlyph(group: booking.group),
                      ],
                    ),
                  ),
                  AppCard(
                    color: booking.doctorSelected ? AppColors.amberTint : Colors.white,
                    radius: 20,
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          booking.doctorSelected ? LucideIcons.shieldCheck : LucideIcons.users,
                          size: 20,
                          color: booking.doctorSelected ? const Color(0xFF7A5800) : AppColors.muted,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                booking.doctorSelected ? 'Direct selection' : 'Category pool',
                                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                booking.doctorSelected
                                    ? 'The customer chose you for this booking based on your verified credentials.'
                                    : 'Sent to eligible ${booking.group.label} staff. The first to accept takes the booking.',
                                style: TextStyle(
                                  fontSize: 12,
                                  height: 1.45,
                                  color: booking.doctorSelected ? const Color(0xFF7A5800) : AppColors.muted,
                                ),
                              ),
                            ],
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
                        const _Overline('Schedule & Coverage'),
                        const SizedBox(height: 16),
                        DetailRow(
                          icon: LucideIcons.clock,
                          title: '${booking.dateLabel} (${booking.requestedDate})',
                          subtitle: booking.requestedTimeWindow,
                        ),
                        const SizedBox(height: 14),
                        DetailRow(icon: LucideIcons.mapPin, title: booking.broadArea, subtitle: 'Coverage locality'),
                        const SizedBox(height: 14),
                        DetailRow(
                          icon: LucideIcons.hash,
                          title: booking.bookingReference,
                          subtitle: 'Reference identifier',
                        ),
                        if (booking.schedulingConstraint != null) ...[
                          const SizedBox(height: 14),
                          const Divider(height: 1),
                          const SizedBox(height: 12),
                          DetailRow(icon: LucideIcons.info, title: booking.schedulingConstraint!),
                        ],
                        const SizedBox(height: 15),
                        const Divider(height: 1),
                        const SizedBox(height: 12),
                        const Text(
                          'The server controls whether contact details may be disclosed. This build does not release customer phone numbers or exact addresses.',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.muted,
                            height: 1.5,
                            fontStyle: FontStyle.italic,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (booking.type == ServiceType.homeCare) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const _Overline('Payment Terms'),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              const Expanded(
                                child: Text(
                                  'Home Care Split',
                                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                                ),
                              ),
                              const Text(
                                'Fee agreed with Operations',
                                style: TextStyle(fontSize: 11, color: AppColors.muted),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          const Divider(height: 1),
                          const SizedBox(height: 12),
                          if (booking.priceBasisValid && booking.share?.amount != null)
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      const Text(
                                        'Provider Share (Est.)',
                                        style: TextStyle(fontSize: 12, color: AppColors.muted),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        '${booking.share!.currency}${booking.share!.amount}',
                                        style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            )
                          else
                            const Row(
                              children: [
                                Icon(LucideIcons.alertCircle, size: 16, color: AppColors.brick),
                                SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    'Fee not set yet. You enter your visit fee when you accept.',
                                    style: TextStyle(fontSize: 12, color: AppColors.brick),
                                  ),
                                ),
                              ],
                            ),
                        ],
                      ),
                    ),
                  ],
                  if (booking.expiryTime != null) ...[
                    const SizedBox(height: 14),
                    Center(
                      child: Text(
                        'Available until ${booking.expiryTime}',
                        style: const TextStyle(fontSize: 12, color: AppColors.muted),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: AppColors.line)),
                boxShadow: [BoxShadow(color: Color(0x101C1B1A), blurRadius: 16, offset: Offset(0, -5))],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  PrimaryButton(
                    label: 'Request acceptance',
                    onPressed: accept,
                    enabled: state.network != NetworkMode.offline && !state.accepting,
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

class _AcceptSheet extends ConsumerStatefulWidget {
  const _AcceptSheet({required this.bookingId});
  final String bookingId;

  @override
  ConsumerState<_AcceptSheet> createState() => _AcceptSheetState();
}

class _AcceptSheetState extends ConsumerState<_AcceptSheet> {
  final _feeCtrl = TextEditingController();
  String? _feeError;

  String get bookingId => widget.bookingId;

  @override
  void dispose() {
    _feeCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    final booking = controller.bookingById(bookingId);
    final result = state.acceptOutcome;
    var title = 'Accept this booking?';
    var copy = 'Accepting tells the customer and Operations that you will take this visit.';
    IconData icon = LucideIcons.calendar;
    Color iconColor = AppColors.amber;
    if (state.accepting) {
      title = 'Accepting…';
      copy = 'Confirming this request with the server.';
      icon = LucideIcons.clock;
    } else if (result == 'success') {
      title = 'Booking accepted';
      copy = 'The customer and Operations can see your confirmation.';
      icon = LucideIcons.checkCircle;
      iconColor = AppColors.olive;
    } else if (result == 'conflict') {
      title = 'Schedule conflict';
      copy = state.acceptFailure ?? 'This booking is no longer available.';
      icon = LucideIcons.alertCircle;
      iconColor = AppColors.brick;
    } else if (result == 'timeout') {
      title = 'Status unknown';
      copy = state.acceptFailure ?? 'Please check appointment status.';
      icon = LucideIcons.helpCircle;
      iconColor = AppColors.stone;
    } else if (result == 'unavailable') {
      title = 'Server confirmation required';
      copy = state.acceptFailure ?? 'The booking has not been accepted.';
      icon = LucideIcons.shieldAlert;
      iconColor = AppColors.brick;
    }

    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 24),
        decoration: const BoxDecoration(
          color: AppColors.app,
          borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
          boxShadow: [BoxShadow(color: Color(0x141C1B1A), blurRadius: 24, offset: Offset(0, -8))],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(color: AppColors.line, borderRadius: BorderRadius.circular(9)),
            ),
            const SizedBox(height: 24),
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(color: iconColor.withValues(alpha: .18), shape: BoxShape.circle),
              child: Icon(icon, color: iconColor, size: 26),
            ),
            const SizedBox(height: 15),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(
              copy,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, height: 1.5, color: AppColors.muted),
            ),
            if (booking != null && result == null) ...[
              const SizedBox(height: 15),
              AppCard(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        booking.serviceName,
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                      ),
                    ),
                    Text(booking.requestedTimeWindow, style: const TextStyle(fontSize: 11, color: AppColors.muted)),
                  ],
                ),
              ),
            ],
            // No fee yet (the customer picked a service, not a priced doctor): the provider states theirs.
            if (booking != null && result == null && !booking.priceBasisValid) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _feeCtrl,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: 'Your visit fee (₹) *',
                  helperText: 'Shown to the customer and Operations with your acceptance.',
                  errorText: _feeError,
                ),
              ),
            ],
            const SizedBox(height: 20),
            if (result == 'success')
              PrimaryButton(label: 'View appointment', onPressed: () => Navigator.of(context).pop('success'))
            else if (result == 'conflict')
              PrimaryButton(
                label: 'Back to requests',
                onPressed: () => Navigator.of(context).pop('conflict'),
                color: AppColors.ink,
                textColor: Colors.white,
              )
            else if (result == 'unavailable')
              PrimaryButton(
                label: 'Close — booking not accepted',
                onPressed: () => Navigator.of(context).pop('unavailable'),
                color: AppColors.ink,
                textColor: Colors.white,
              )
            else if (result == 'timeout')
              Row(
                children: [
                  Expanded(
                    child: PrimaryButton(
                      label: 'Check status',
                      onPressed: () {
                        Navigator.of(context).pop();
                        context.push('/appointment/$bookingId');
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: PrimaryButton(
                      label: 'Close',
                      onPressed: () => Navigator.of(context).pop(),
                      color: AppColors.sunken,
                      textColor: AppColors.ink,
                    ),
                  ),
                ],
              )
            else
              PrimaryButton(
                label: state.accepting ? 'Confirming…' : 'Accept booking',
                onPressed: state.accepting
                    ? null
                    : () {
                        int? fee;
                        if (booking != null && !booking.priceBasisValid) {
                          fee = int.tryParse(_feeCtrl.text.trim());
                          if (fee == null || fee <= 0) {
                            setState(() => _feeError = 'Enter your fee in rupees.');
                            return;
                          }
                        }
                        setState(() => _feeError = null);
                        controller.acceptBooking(bookingId, fee: fee);
                      },
              ),
            if (result == null && !state.accepting)
              TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: const Text(
                  'Not yet',
                  style: TextStyle(color: AppColors.muted, fontWeight: FontWeight.w600),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Overline extends StatelessWidget {
  const _Overline(this.label);
  final String label;
  @override
  Widget build(BuildContext context) => Text(
    label.toUpperCase(),
    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.muted, letterSpacing: 1),
  );
}

class _NotAvailable extends StatelessWidget {
  const _NotAvailable({required this.onBack});
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(LucideIcons.alertCircle, size: 42, color: AppColors.muted),
                const SizedBox(height: 14),
                const Text(
                  "This booking isn't available.",
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                const Text(
                  'You do not have authorization to view this booking or it is not assigned to your service group.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 13, color: AppColors.muted, height: 1.5),
                ),
                const SizedBox(height: 20),
                PrimaryButton(
                  label: 'Back to appointments',
                  onPressed: onBack,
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
}
