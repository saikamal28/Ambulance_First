import 'package:flutter/material.dart';

import '../services/driver_ratings.dart';
import '../theme/app_theme.dart';

/// "My ratings": what customers said after the driver's completed trips.
/// Reviews are anonymous here; Operations can see who wrote them and hide abusive ones.
class RatingsScreen extends StatelessWidget {
  const RatingsScreen({super.key, required this.ratings});

  final DriverRatingsController ratings;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My ratings', style: TextStyle(fontWeight: FontWeight.bold))),
      body: SafeArea(
        child: ListenableBuilder(
          listenable: ratings,
          builder: (context, _) {
            final s = ratings.summary;
            return RefreshIndicator(
              onRefresh: ratings.refresh,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
                children: [
                  _SummaryCard(summary: s),
                  if (ratings.error != null) ...[
                    const SizedBox(height: 10),
                    Text(ratings.error!, style: const TextStyle(color: AppColors.emergencyRed, fontSize: 12.5)),
                  ],
                  if (s.topTags.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    const Text('What customers mention',
                        style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final t in s.topTags)
                          Chip(label: Text('${DriverRatingsController.tagLabel(t.key)} · ${t.value}')),
                      ],
                    ),
                  ],
                  const SizedBox(height: 18),
                  Text(s.count == 0 ? 'No reviews yet' : 'Reviews',
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
                  const SizedBox(height: 8),
                  if (s.count == 0 && !ratings.loading)
                    const Text(
                      'After each completed trip the customer can rate you from 1 to 5 stars. Their ratings and comments appear here.',
                      style: TextStyle(fontSize: 13, height: 1.45, color: AppColors.textMuted),
                    ),
                  for (final r in s.reviews) _ReviewTile(review: r),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({required this.summary});
  final DriverRatingSummary summary;

  @override
  Widget build(BuildContext context) {
    final avg = summary.average;
    final most = summary.distribution.values.fold<int>(0, (a, b) => a > b ? a : b);
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Column(
            children: [
              Text(avg == null ? '—' : avg.toStringAsFixed(1),
                  key: const Key('driver-average-rating'),
                  style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w900, color: AppColors.textPrimary)),
              _Stars(value: avg ?? 0, size: 16),
              const SizedBox(height: 4),
              Text('${summary.count} review${summary.count == 1 ? '' : 's'}',
                  style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
            ],
          ),
          const SizedBox(width: 20),
          Expanded(
            child: Column(
              children: [
                for (var star = 5; star >= 1; star--)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Row(
                      children: [
                        SizedBox(width: 12, child: Text('$star', style: const TextStyle(fontSize: 12))),
                        const SizedBox(width: 6),
                        Expanded(
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: LinearProgressIndicator(
                              minHeight: 8,
                              value: most == 0 ? 0 : (summary.distribution[star] ?? 0) / most,
                              backgroundColor: AppColors.surface,
                              color: AppColors.warningAmber,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        SizedBox(
                          width: 24,
                          child: Text('${summary.distribution[star] ?? 0}',
                              textAlign: TextAlign.right, style: const TextStyle(fontSize: 12)),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ReviewTile extends StatelessWidget {
  const _ReviewTile({required this.review});
  final DriverReview review;

  @override
  Widget build(BuildContext context) {
    final when = DateTime.tryParse(review.createdAt)?.toLocal();
    final date = when == null
        ? ''
        : '${when.day.toString().padLeft(2, '0')}/${when.month.toString().padLeft(2, '0')}/${when.year}';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _Stars(value: review.rating.toDouble(), size: 16),
              const Spacer(),
              Text([review.bookingReference, date].where((x) => x != null && x.isNotEmpty).join(' · '),
                  style: const TextStyle(fontSize: 11.5, color: AppColors.textSubtle)),
            ],
          ),
          if (review.tags.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(review.tags.map(DriverRatingsController.tagLabel).join(' · '),
                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppColors.textPrimary)),
          ],
          if (review.comment != null && review.comment!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text('"${review.comment}"', style: const TextStyle(fontSize: 13, height: 1.4, color: AppColors.textMuted)),
          ],
        ],
      ),
    );
  }
}

class _Stars extends StatelessWidget {
  const _Stars({required this.value, this.size = 18});
  final double value;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 1; i <= 5; i++)
          Icon(
            value >= i ? Icons.star_rounded : (value >= i - 0.5 ? Icons.star_half_rounded : Icons.star_outline_rounded),
            size: size,
            color: AppColors.warningAmber,
          ),
      ],
    );
  }
}
