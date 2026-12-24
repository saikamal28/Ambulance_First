import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

class ShiftTelemetryStrip extends StatelessWidget {
  const ShiftTelemetryStrip({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: AppColors.navy.withValues(alpha: 0.03),
            blurRadius: 12,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          _buildItem('ACTIVE SHIFT', '6h 24m', AppColors.textPrimary),
          Container(width: 1, height: 28, color: AppColors.divider),
          _buildItem('MISSIONS TODAY', '5 Completed', AppColors.textPrimary),
          Container(width: 1, height: 28, color: AppColors.divider),
          _buildItem('ON-TIME SLA', '99.4%', AppColors.green),
        ],
      ),
    );
  }

  Widget _buildItem(String label, String value, Color valueColor) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 9.5,
            fontWeight: FontWeight.bold,
            letterSpacing: 0.8,
            color: AppColors.textMuted,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: TextStyle(
            fontSize: 14.5,
            fontWeight: FontWeight.w800,
            color: valueColor,
          ),
        ),
      ],
    );
  }
}
