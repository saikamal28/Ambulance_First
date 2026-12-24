import 'package:flutter/material.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class QuoteScreen extends StatelessWidget {
  const QuoteScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final QuoteData? quote = state.shownQuote;

    if (quote == null) {
      return Column(
        children: [
          SimpleScreenHeader(title: 'Quote Detail', onBack: state.goBack),
          const Expanded(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: EmptyStateCard(
                title: 'Quote not found',
                description:
                    'Return to Quotations Hub to view your active quotes.',
                icon: Icons.receipt_long_outlined,
              ),
            ),
          ),
        ],
      );
    }

    final q = quote;
    final bool isInactive = q.status == 'superseded' ||
        q.status == 'expired' ||
        q.status == 'declined' ||
        q.status == 'accepted';

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Transport Quote',
          subtitle: '${q.bookingRef} • ${q.revision}',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (q.status != 'pending')
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.only(bottom: 14),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: q.status == 'accepted'
                          ? AppColors.primaryTealLight
                          : AppColors.warningLight,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: q.status == 'accepted'
                            ? AppColors.successBorder
                            : AppColors.warningBorder,
                      ),
                    ),
                    child: Row(
                      children: [
                        Icon(
                          q.status == 'accepted'
                              ? Icons.check_circle_outline
                              : Icons.info_outline,
                          size: 18,
                          color: q.status == 'accepted'
                              ? AppColors.successGreen
                              : AppColors.warningAmber,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            q.status == 'accepted'
                                ? 'Quote accepted. Payment is collected after trip completion.'
                                : 'This quote is marked as ${q.status} and is no longer actionable.',
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: AppColors.primaryDark,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                // Quote Summary Card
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
                      Text(
                        q.serviceTitle,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Issued: ${q.issuedAt}\nValid until: ${q.validUntil}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppColors.secondaryText,
                          height: 1.45,
                        ),
                      ),
                      const Divider(height: 24, color: AppColors.cardBorder),
                      const Text(
                        'Itemized Breakdown',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 12),
                      _PriceRow(
                          label: 'Base Support & Dispatch', amount: q.baseFare),
                      if (q.distanceFare != null)
                        _PriceRow(
                          label: 'Distance Charge (${q.distanceKm ?? 0} km)',
                          amount: q.distanceFare!,
                        ),
                      if (q.equipmentFare != null)
                        _PriceRow(
                          label: 'Clinical Equipment & Oxygen Support',
                          amount: q.equipmentFare!,
                        ),
                      const Divider(height: 20, color: AppColors.cardBorder),
                      _PriceRow(label: 'Subtotal', amount: q.subtotal),
                      _PriceRow(label: 'GST (5%)', amount: q.tax),
                      const Divider(height: 20, color: AppColors.cardBorder),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Total Authorised Fare',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryDark,
                            ),
                          ),
                          Text(
                            '₹${formatInr(q.total)}',
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryTeal,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTealLight,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.successBorder),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.verified_outlined,
                          size: 18, color: AppColors.primaryTeal),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          q.terms,
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.primaryDark,
                            height: 1.4,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                if (!isInactive && q.total <= 0) ...[
                  const SizedBox(height: 22),
                  const Text(
                    'This quote has no amount yet. Ambulance First Operations will send the correct price; '
                    'please call them if it does not arrive soon.',
                    style: TextStyle(fontSize: 13, color: AppColors.errorRed, height: 1.4),
                  ),
                ],
                if (!isInactive && q.total > 0) ...[
                  const SizedBox(height: 22),
                  PrimaryButton(
                    label: 'Accept Quote (Pay After Trip Completion)',
                    trailingIcon: Icons.check_circle_outline,
                    onPressed: () => state.acceptQuote(),
                  ),
                  const SizedBox(height: 10),
                  SecondaryButton(
                    label: 'Decline Quote',
                    textColor: AppColors.errorRed,
                    onPressed: () => _openDeclineSheet(context, state),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _openDeclineSheet(BuildContext context, AppState state) {
    String selectedReason = 'Fare higher than expected';
    final reasons = [
      'Fare higher than expected',
      'Changed hospital or destination',
      'Transport no longer needed',
      'Timing does not work',
    ];

    showAppBottomSheet(
      context: context,
      title: 'Decline Quote',
      child: StatefulBuilder(
        builder: (ctx, setSheetState) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Tell Operations why you are declining this quote so we can assist with alternatives:',
                style: TextStyle(fontSize: 13, color: AppColors.secondaryText),
              ),
              const SizedBox(height: 8),
              RadioGroup<String>(
                  groupValue: selectedReason,
                  onChanged: (val) {
                    if (val != null) setSheetState(() => selectedReason = val);
                  },
                  child: Column(children: [
                    for (final reason in reasons)
                      RadioListTile<String>(
                        value: reason,
                        contentPadding: EdgeInsets.zero,
                        activeColor: AppColors.primaryTeal,
                        title:
                            Text(reason, style: const TextStyle(fontSize: 13)),
                      ),
                  ])),
              const SizedBox(height: 12),
              PrimaryButton(
                label: 'Confirm Decline',
                backgroundColor: AppColors.errorRed,
                onPressed: () {
                  Navigator.of(ctx).pop();
                  state.declineQuote(selectedReason);
                },
              ),
            ],
          );
        },
      ),
    );
  }
}

class _PriceRow extends StatelessWidget {
  final String label;
  final int amount;

  const _PriceRow({required this.label, required this.amount});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              label,
              style:
                  const TextStyle(fontSize: 13, color: AppColors.secondaryText),
            ),
          ),
          Text(
            '₹${formatInr(amount)}',
            style: const TextStyle(
              fontSize: 13.5,
              fontWeight: FontWeight.w600,
              color: AppColors.primaryDark,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}
