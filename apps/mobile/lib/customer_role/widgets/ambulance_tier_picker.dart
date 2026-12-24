import 'package:flutter/material.dart';
import '../data/tiers_data.dart';
import '../models/booking.dart';
import '../theme/app_colors.dart';
import 'common_widgets.dart';

class AmbulanceTierPicker extends StatelessWidget {
  final CapabilityRequested? selectedCapability;
  final ValueChanged<CapabilityRequested> onSelectCapability;
  final bool oxygenThroughout;
  final ValueChanged<bool> onOxygenChange;
  final OxygenMethod? oxygenMethod;
  final ValueChanged<OxygenMethod>? onOxygenMethodChange;

  const AmbulanceTierPicker({
    super.key,
    required this.selectedCapability,
    required this.onSelectCapability,
    required this.oxygenThroughout,
    required this.onOxygenChange,
    this.oxygenMethod,
    this.onOxygenMethodChange,
  });

  void _showCompareModal(BuildContext context) {
    showAppBottomSheet(
      context: context,
      title: 'Compare ambulance types',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Operations confirms the final vehicle equipment and crew based on clinical triage.',
            style: TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
          ),
          const SizedBox(height: 12),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: DataTable(
              headingRowColor:
                  WidgetStateProperty.all(AppColors.backgroundLight),
              columnSpacing: 16,
              horizontalMargin: 10,
              columns: const [
                DataColumn(
                  label: Text('Feature',
                      style:
                          TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
                ),
                DataColumn(
                    label: Text('BLS',
                        style: TextStyle(
                            fontWeight: FontWeight.w700, fontSize: 12))),
                DataColumn(
                    label: Text('ALS',
                        style: TextStyle(
                            fontWeight: FontWeight.w700, fontSize: 12))),
                DataColumn(
                    label: Text('ICU',
                        style: TextStyle(
                            fontWeight: FontWeight.w700, fontSize: 12))),
                DataColumn(
                    label: Text('NICU',
                        style: TextStyle(
                            fontWeight: FontWeight.w700, fontSize: 12))),
              ],
              rows: kTierCompareRows.map((row) {
                Widget cellWidget(String val) {
                  final bool isYes = val.startsWith('yes');
                  final bool isNo = val == 'no';
                  return Text(
                    val,
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: isYes ? FontWeight.w700 : FontWeight.w500,
                      color: isYes
                          ? AppColors.primaryTeal
                          : (isNo
                              ? AppColors.mutedText
                              : AppColors.primaryDark),
                    ),
                  );
                }

                return DataRow(
                  cells: [
                    DataCell(Text(row.feature,
                        style: const TextStyle(
                            fontSize: 12, fontWeight: FontWeight.w600))),
                    DataCell(cellWidget(row.bls)),
                    DataCell(cellWidget(row.als)),
                    DataCell(cellWidget(row.icu)),
                    DataCell(cellWidget(row.nicu)),
                  ],
                );
              }).toList(),
            ),
          ),
        ],
      ),
    );
  }

  void _showTierSpecsSheet(BuildContext context, dynamic tier) {
    showAppBottomSheet(
      context: context,
      title: tier.name,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            tier.headline,
            style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryDark),
          ),
          const SizedBox(height: 6),
          Text(
            'Often requested for: ${tier.oftenRequestedFor}',
            style: const TextStyle(
                fontSize: 12.5, color: AppColors.secondaryText, height: 1.4),
          ),
          const SizedBox(height: 14),
          for (final grp in tier.onBoard) ...[
            Text(
              grp.group,
              style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryTeal),
            ),
            const SizedBox(height: 6),
            for (final item in grp.items)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('• ',
                        style: TextStyle(
                            color: AppColors.primaryTeal,
                            fontWeight: FontWeight.w700)),
                    Expanded(
                      child: Text(item,
                          style: const TextStyle(
                              fontSize: 12.5, color: AppColors.primaryDark)),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 10),
          ],
          if ((tier.notStandard as List).isNotEmpty) ...[
            const Text(
              'Not on board as standard',
              style: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.ambulanceCrimson),
            ),
            const SizedBox(height: 6),
            for (final ns in tier.notStandard)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('– ',
                        style: TextStyle(color: AppColors.secondaryText)),
                    Expanded(
                      child: Text(ns,
                          style: const TextStyle(
                              fontSize: 12.5, color: AppColors.secondaryText)),
                    ),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Select support level',
              style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryDark),
            ),
            TextButton.icon(
              onPressed: () => _showCompareModal(context),
              icon: const Icon(Icons.table_chart_outlined,
                  size: 16, color: AppColors.primaryTeal),
              label: const Text(
                'Compare all types',
                style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryTeal),
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),

        for (final tier in kAmbulanceTiers) ...[
          _buildTierCard(context, tier),
          const SizedBox(height: 10),
        ],

        // "I'm not sure" card
        InkWell(
          onTap: () => onSelectCapability(CapabilityRequested.unsure),
          borderRadius: BorderRadius.circular(18),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: selectedCapability == CapabilityRequested.unsure
                  ? AppColors.primaryTealLight.withAlpha(110)
                  : Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: selectedCapability == CapabilityRequested.unsure
                    ? AppColors.primaryTeal
                    : AppColors.cardBorder,
                width: selectedCapability == CapabilityRequested.unsure
                    ? 1.8
                    : 1.0,
              ),
            ),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: AppColors.navCream,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.help_outline,
                      color: AppColors.primaryDark),
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        "I'm not sure — let Customer Care advise",
                        style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryDark),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Our medical coordinator will recommend the right ambulance after speaking with you.',
                        style: TextStyle(
                            fontSize: 12, color: AppColors.secondaryText),
                      ),
                    ],
                  ),
                ),
                if (selectedCapability == CapabilityRequested.unsure)
                  const Icon(Icons.check_circle, color: AppColors.primaryTeal),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),

        // Continuous Oxygen Toggle & Method
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppColors.cardBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.air, color: AppColors.primaryTeal, size: 20),
                  const SizedBox(width: 10),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Continuous oxygen needed throughout trip?',
                          style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryDark),
                        ),
                        Text(
                          'Helps Operations ensure high-pressure backup cylinders.',
                          style: TextStyle(
                              fontSize: 11.5, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  Switch(
                    value: oxygenThroughout,
                    activeThumbColor: AppColors.primaryTeal,
                    onChanged: onOxygenChange,
                  ),
                ],
              ),
              if (oxygenThroughout && onOxygenMethodChange != null) ...[
                const SizedBox(height: 10),
                const Text(
                  'Oxygen delivery method (if known)',
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.secondaryText),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final opt in [
                      (OxygenMethod.mask, 'Face mask'),
                      (OxygenMethod.nasal, 'Nasal cannula'),
                      (OxygenMethod.unsure, 'Unsure'),
                    ])
                      ChoiceChip(
                        label: Text(opt.$2),
                        selected: oxygenMethod == opt.$1,
                        selectedColor: AppColors.primaryTealLight,
                        labelStyle: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: oxygenMethod == opt.$1
                              ? AppColors.primaryTeal
                              : AppColors.primaryDark,
                        ),
                        onSelected: (_) => onOxygenMethodChange!(opt.$1),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildTierCard(BuildContext context, dynamic tier) {
    final bool isSelected = selectedCapability == tier.id;
    return InkWell(
      onTap: () => onSelectCapability(tier.id),
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: isSelected
              ? AppColors.primaryTealLight.withAlpha(110)
              : Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: isSelected ? AppColors.primaryTeal : AppColors.cardBorder,
            width: isSelected ? 1.8 : 1.0,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                  decoration: BoxDecoration(
                    color: isSelected
                        ? AppColors.primaryTeal
                        : AppColors.backgroundLight,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    tier.shortLabel,
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w800,
                      color: isSelected ? Colors.white : AppColors.primaryDark,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    tier.name,
                    style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark),
                  ),
                ),
                Icon(
                  isSelected
                      ? Icons.check_circle
                      : Icons.radio_button_unchecked,
                  color:
                      isSelected ? AppColors.primaryTeal : AppColors.cardBorder,
                  size: 22,
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              tier.headline,
              style: const TextStyle(
                  fontSize: 12.5, color: AppColors.secondaryText),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final chip in tier.keyChips)
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceSlate,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Text(
                      chip,
                      style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primaryDark),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            Align(
              alignment: Alignment.centerLeft,
              child: InkWell(
                onTap: () => _showTierSpecsSheet(context, tier),
                child: const Padding(
                  padding: EdgeInsets.symmetric(vertical: 2),
                  child: Text(
                    "What's on board →",
                    style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryTeal),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
