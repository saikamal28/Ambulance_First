import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart' show formatInr;
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

/// Paying for a booking. Everything shown comes from the server (GET /bookings/{id}/payments):
/// the accepted quote or care fee, what is already paid (online or recorded by Operations) and
/// what is due. "Pay online" opens a Razorpay payment link; the payment is confirmed by the
/// server when Razorpay tells it, and this screen refreshes when the customer comes back.
class PaymentFlowScreen extends StatelessWidget {
  final AppScreen screen;

  const PaymentFlowScreen({super.key, required this.screen});

  @override
  Widget build(BuildContext context) => const _PaymentView();
}

class _PaymentView extends StatefulWidget {
  const _PaymentView();

  @override
  State<_PaymentView> createState() => _PaymentViewState();
}

class _PaymentViewState extends State<_PaymentView> with WidgetsBindingObserver {
  Map<String, dynamic>? _data;
  String? _error;
  bool _loading = true;
  bool _opening = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _load(); // back from the payment page
  }

  Future<void> _load() async {
    final id = AppScope.read(context).booking.id;
    if (!AfApi.configured || id.isEmpty) {
      setState(() {
        _loading = false;
        _error = 'This app is not connected to the server.';
      });
      return;
    }
    try {
      final d = await AfAppData.bookingPayments(id);
      if (mounted) {
        setState(() {
          _data = d;
          _error = null;
          _loading = false;
        });
      }
    } on AfApiException catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  Future<void> _payOnline() async {
    final state = AppScope.read(context);
    setState(() => _opening = true);
    try {
      final res = await AfAppData.paymentLink(state.booking.id);
      final url = res['linkUrl'] as String?;
      if (url == null) throw const AfApiException('The payment page could not be opened.', 0);
      final opened = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      if (!opened) state.showToast('Could not open the payment page.');
    } on AfApiException catch (e) {
      state.showToast(e.message);
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  static String _inr(Object? v) => v is num ? '₹${formatInrNum(v)}' : '—';

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final b = state.booking;
    final d = _data;
    final total = d?['total'] as num?;
    final paid = (d?['paid'] as num?) ?? 0;
    final due = d?['due'] as num?;
    final online = d?['onlineAvailable'] == true;
    final payments = [for (final p in (d?['payments'] as List? ?? const [])) Map<String, dynamic>.from(p as Map)];
    final refunds = [for (final r in (d?['refunds'] as List? ?? const [])) Map<String, dynamic>.from(r as Map)];
    final refunded = (d?['refunded'] as num?) ?? 0;
    final settled = total != null && (due ?? 0) <= 0;

    return Column(
      children: [
        SimpleScreenHeader(title: 'Payment', subtitle: 'Ref #${b.reference}', onBack: state.goBack),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                if (_loading)
                  const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))
                else if (_error != null)
                  _Note(text: _error!, warn: true)
                else ...[
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: settled ? const Color(0xFFEAF7EF) : AppColors.ambulanceLightRed,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: settled ? const Color(0xFFBBE5C8) : AppColors.ambulanceBorderRed),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          total == null ? 'Nothing to pay yet' : settled ? 'Paid in full' : 'Amount due',
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.ambulanceCrimson),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          total == null ? '—' : _inr(settled ? total : due),
                          style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: AppColors.primaryDark),
                        ),
                        if (total != null) ...[
                          const SizedBox(height: 6),
                          Text('Total ${_inr(total)} · Paid ${_inr(paid)}${refunded > 0 ? ' · Refunded ${_inr(refunded)}' : ''}',
                              style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText)),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (total == null)
                    const _Note(text: 'You can pay once you accept a quote or your visit fee is set.')
                  else if (!settled && online)
                    PrimaryButton(
                      label: 'Pay ${_inr(due)} online',
                      loading: _opening,
                      onPressed: _opening ? null : _payOnline,
                    )
                  else if (!settled)
                    const _Note(
                      text: 'Online payment is not switched on yet. Please pay Operations or the crew; '
                          'your receipt appears here as soon as they record it.',
                      warn: true,
                    ),
                  if (!settled && online) ...[
                    const SizedBox(height: 8),
                    const _Note(
                      text: 'The secure Razorpay page opens in your browser (UPI, cards, net banking). '
                          'Come back here when you have paid; this screen updates by itself.',
                    ),
                  ],
                  if (payments.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    const Text('Payments', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
                    const SizedBox(height: 8),
                    for (final p in payments)
                      Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(_inr(p['amount']), style: const TextStyle(fontWeight: FontWeight.w700)),
                                  Text('${p['reference'] ?? ''} · ${p['method'] ?? 'online'}',
                                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                                ],
                              ),
                            ),
                            Text(
                              switch (p['status']) {
                                'succeeded' => 'Paid',
                                'pending' || 'processing' => 'Waiting',
                                'cancelled' => 'Expired',
                                _ => '${p['status']}',
                              },
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: p['status'] == 'succeeded' ? const Color(0xFF15803D) : AppColors.secondaryText,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                  if (refunds.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    const Text('Refunds', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
                    const SizedBox(height: 8),
                    for (final r in refunds)
                      Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(_inr(r['amount']), style: const TextStyle(fontWeight: FontWeight.w700)),
                                  Text('${r['reference'] ?? ''} · ${r['reason'] ?? ''}',
                                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                                ],
                              ),
                            ),
                            Text(
                              refundStatusLabel(r['status']?.toString()),
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: r['status'] == 'completed' ? const Color(0xFF15803D) : AppColors.secondaryText,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                  const SizedBox(height: 14),
                  SecondaryButton(label: 'View booking', onPressed: () => state.navigateTo(AppScreen.bookingDetail)),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({required this.text, this.warn = false});
  final String text;
  final bool warn;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: warn ? const Color(0xFFFFF7E6) : const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(text, style: const TextStyle(fontSize: 12.5, height: 1.4)),
      );
}

/// Indian digit grouping for whole or fractional rupees.
String formatInrNum(num v) {
  final whole = v.truncate();
  final paise = ((v - whole) * 100).round();
  final s = formatInr(whole);
  return paise == 0 ? s : '$s.${paise.toString().padLeft(2, '0')}';
}

/// Customer wording for a refund's state.
String refundStatusLabel(String? status) => switch (status) {
      'requested' => 'Under review',
      'approved' || 'processing' => 'On its way',
      'completed' => 'Refunded',
      'rejected' => 'Not approved',
      'failed' => 'Failed',
      _ => status ?? '',
    };
