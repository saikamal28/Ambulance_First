import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';

class TripHistoryScreen extends StatelessWidget {
  const TripHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<DriverState>();
    final history = state.tripHistory;

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Trip History',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.amberLight,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.warningAmber),
            ),
            child: const Text(
              'Trips Operations allocated to you that are now completed or cancelled.',
              style: TextStyle(
                fontSize: 12,
                height: 1.45,
                color: AppColors.textPrimary,
              ),
            ),
          ),
          const SizedBox(height: 16),
          if (state.tripHistoryError != null) ...[
            _HistoryNotice(message: state.tripHistoryError!, isError: true),
            const SizedBox(height: 12),
          ],
          if (!state.hasSession)
            const _HistoryNotice(
              message:
                  'Sign in with your driver account to see your trip history.',
            )
          else if (history.isEmpty)
            const _EmptyHistory()
          else ...[
            Text(
              '${history.length} ${history.length == 1 ? 'trip' : 'trips'}',
              style: const TextStyle(
                color: AppColors.textMuted,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 8),
            for (final entry in history) _TripHistoryCard(entry: entry),
          ],
        ],
      ),
    );
  }
}

class _EmptyHistory extends StatelessWidget {
  const _EmptyHistory();

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(vertical: 56, horizontal: 12),
    child: Column(
      children: [
        Icon(Icons.history_rounded, size: 56, color: AppColors.textSubtle),
        SizedBox(height: 14),
        Text(
          'No completed or cancelled trips yet',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.bold,
            color: AppColors.textPrimary,
          ),
        ),
        SizedBox(height: 8),
        Text(
          'Your completed and cancelled trips will appear here.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.textMuted, height: 1.5),
        ),
      ],
    ),
  );
}

class _TripHistoryCard extends StatelessWidget {
  const _TripHistoryCard({required this.entry});

  final TripHistoryEntry entry;

  @override
  Widget build(BuildContext context) {
    final completed = entry.status == TripHistoryStatus.completed;
    final statusColor = completed ? AppColors.green : AppColors.emergencyRed;
    final localTime = entry.closedAt.toLocal();

    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: completed ? AppColors.greenLight : AppColors.redLight,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                completed ? Icons.check_circle_outline : Icons.cancel_outlined,
                color: statusColor,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    entry.bookingRef,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    DateFormat('dd MMM yyyy, hh:mm a').format(localTime),
                    style: const TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 13,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: completed
                          ? AppColors.greenLight
                          : AppColors.redLight,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      completed ? 'Completed' : 'Cancelled',
                      style: TextStyle(
                        color: statusColor,
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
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

class _HistoryNotice extends StatelessWidget {
  const _HistoryNotice({required this.message, this.isError = false});

  final String message;
  final bool isError;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: isError ? AppColors.redLight : AppColors.surface,
      borderRadius: BorderRadius.circular(12),
      border: Border.all(
        color: isError ? AppColors.emergencyRed : AppColors.cardBorder,
      ),
    ),
    child: Text(
      message,
      style: TextStyle(
        color: isError ? AppColors.emergencyRed : AppColors.textMuted,
        height: 1.45,
      ),
    ),
  );
}
