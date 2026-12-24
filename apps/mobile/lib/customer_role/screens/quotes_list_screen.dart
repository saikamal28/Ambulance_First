import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class QuotesListScreen extends StatelessWidget {
  const QuotesListScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final quotes = state.quotes;

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Operations Quotes',
          subtitle: 'Authoritative Pricing',
          onBack: state.goBack,
        ),
        Expanded(
          child: quotes.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: EmptyStateCard(
                    title: 'No quotes available yet',
                    description:
                        'When Operations Desk issues a quotation for an active transport or care request, it will appear here.',
                    icon: Icons.receipt_long_outlined,
                  ),
                )
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                  itemCount: quotes.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (context, index) {
                    final q = quotes[index];
                    return InkWell(
                      onTap: () {
                        state.setSelectedQuoteId(q.id);
                        state.navigateTo(AppScreen.quoteDetail);
                      },
                      borderRadius: BorderRadius.circular(20),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: q.status == 'pending'
                                ? AppColors.warningBorder
                                : AppColors.cardBorder,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Text(
                                    'Ref #${q.bookingRef} • ${q.revision}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primaryTeal,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                StatusPill(
                                  label: _quoteStatusLabel(q.status),
                                  variant: _quoteStatusVariant(q.status),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            Text(
                              q.serviceTitle,
                              style: const TextStyle(
                                fontSize: 15.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Valid until ${q.validUntil}',
                              style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                            ),
                            const Divider(height: 20, color: AppColors.cardBorder),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                const Text(
                                  'Total Quoted Fare (incl. GST)',
                                  style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
                                ),
                                Text(
                                  '₹${formatInr(q.total)}',
                                  style: const TextStyle(
                                    fontSize: 17,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryDark,
                                    fontFeatures: [FontFeature.tabularFigures()],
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

  String _quoteStatusLabel(String status) {
    switch (status) {
      case 'pending':
        return 'Pending review';
      case 'accepted':
        return 'Accepted';
      case 'declined':
        return 'Declined';
      case 'expired':
        return 'Expired';
      case 'superseded':
        return 'Superseded';
      default:
        return status;
    }
  }

  StatusPillVariant _quoteStatusVariant(String status) {
    switch (status) {
      case 'accepted':
        return StatusPillVariant.success;
      case 'pending':
        return StatusPillVariant.warning;
      case 'declined':
      case 'expired':
        return StatusPillVariant.brand;
      default:
        return StatusPillVariant.muted;
    }
  }
}
