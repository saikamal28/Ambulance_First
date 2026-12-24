import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class TransactionsScreen extends StatelessWidget {
  const TransactionsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Payment History',
          subtitle: '${state.transactions.length} transactions',
          onBack: state.goBack,
        ),
        Expanded(
          child: state.transactions.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: EmptyStateCard(
                    title: 'No payment transactions yet',
                    description: 'Completed trip payments and refunds will appear here.',
                    icon: Icons.payments_outlined,
                  ),
                )
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                  itemCount: state.transactions.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (ctx, i) {
                    final tx = state.transactions[i];
                    return InkWell(
                      onTap: () {
                        state.setSelectedTransactionId(tx.id);
                        if (tx.status == 'refunded') {
                          state.navigateTo(AppScreen.refundDetail);
                        } else {
                          _showReceipt(context, tx);
                        }
                      },
                      borderRadius: BorderRadius.circular(18),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  tx.transactionRef,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.primaryTeal,
                                  ),
                                ),
                                StatusPill(
                                  label: _txLabel(tx.status),
                                  variant: tx.status == 'success'
                                      ? StatusPillVariant.success
                                      : (tx.status == 'refunded'
                                          ? StatusPillVariant.warning
                                          : StatusPillVariant.muted),
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(
                              tx.serviceTitle,
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              '${tx.method} • ${tx.timestamp}',
                              style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                            ),
                            const Divider(height: 18, color: AppColors.cardBorder),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  tx.status == 'refunded'
                                      ? 'Tap to view refund timeline'
                                      : 'Booking Ref #${tx.bookingRef}',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.secondaryText,
                                  ),
                                ),
                                Text(
                                  '₹${formatInr(tx.amount)}',
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryDark,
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
      ],
    );
  }

  void _showReceipt(BuildContext context, PaymentTransaction tx) {
    final rows = {
      'Amount': '₹${formatInr(tx.amount)}',
      'Status': _txLabel(tx.status),
      'Method': tx.method,
      'Date': tx.timestamp,
      'Booking': tx.bookingRef,
      'Receipt number': tx.receiptNumber,
      'Payment reference': tx.gatewayRef,
    };
    showAppBottomSheet(
      context: context,
      title: 'Payment receipt',
      child: Column(
        children: [
          for (final e in rows.entries)
            if (e.value.trim().isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 130,
                      child: Text(e.key, style: const TextStyle(fontSize: 13, color: AppColors.secondaryText)),
                    ),
                    Expanded(
                      child: SelectableText(
                        e.value,
                        style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppColors.primaryDark),
                      ),
                    ),
                  ],
                ),
              ),
        ],
      ),
    );
  }

  String _txLabel(String status) {
    switch (status) {
      case 'success':
        return 'Paid';
      case 'refunded':
        return 'Refunded';
      case 'failed':
        return 'Failed';
      default:
        return 'Pending';
    }
  }
}

class RefundDetailScreen extends StatelessWidget {
  const RefundDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    PaymentTransaction? tx;
    for (final item in state.transactions) {
      if (item.id == state.selectedTransactionId) {
        tx = item;
        break;
      }
    }
    tx ??= state.transactions.isNotEmpty ? state.transactions.last : null;

    if (tx == null) {
      return Column(
        children: [
          SimpleScreenHeader(title: 'Refund Detail', onBack: state.goBack),
          const Expanded(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: EmptyStateCard(
                title: 'Refund record not found',
                description: 'Return to Payment History to view refunds.',
                icon: Icons.payments_outlined,
              ),
            ),
          ),
        ],
      );
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Refund Tracker',
          subtitle: tx.refundRef ?? tx.transactionRef,
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTealLight,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.successBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Refund Credited',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.successGreen,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '₹${formatInr(tx.refundAmount ?? tx.amount)}',
                        style: const TextStyle(
                          fontSize: 28,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Credited back to ${tx.method} on ${tx.refundDate ?? tx.timestamp}',
                        style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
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
                        'Refund Reason',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        tx.refundReason ?? 'Cancelled prior to dispatch window.',
                        style: const TextStyle(fontSize: 13, color: AppColors.secondaryText),
                      ),
                      const SizedBox(height: 18),
                      JourneyLineWidget(
                        vertical: true,
                        steps: [
                          JourneyStep(
                            id: 'init',
                            label: 'Cancellation Confirmed',
                            time: tx.timestamp,
                            isConfirmed: true,
                          ),
                          const JourneyStep(
                            id: 'rev',
                            label: 'Gateway Reversal Initiated',
                            time: 'Same day',
                            isConfirmed: true,
                          ),
                          JourneyStep(
                            id: 'done',
                            label: 'Refund Credited to Source Account',
                            time: tx.refundDate,
                            isConfirmed: true,
                            isCurrent: true,
                          ),
                        ],
                      ),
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
}
