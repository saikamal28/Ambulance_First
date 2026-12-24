import 'package:flutter/material.dart';

import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';

import '../theme/app_theme.dart';
import 'als_drug_audit_dialog.dart';

class InventoryScreen extends StatefulWidget {
  const InventoryScreen({super.key});

  @override
  State<InventoryScreen> createState() => _InventoryScreenState();
}

class _InventoryScreenState extends State<InventoryScreen> {
  static const _categories = [
    'Equipment',
    'Medications',
    'Oxygen & Airway',
    'Defibrillator & Monitoring',
    'Stretcher & Mobility',
    'Consumables & PPE',
  ];

  static const _items = [
    _InventoryItem(
      category: 'Oxygen & Airway',
      name: 'Portable O2 Cylinder (Size D)',
      quantity: '2 bottles, full',
      detail: 'Check cylinder pressure, regulator fit, tubing condition, and secure mounting.',
    ),
    _InventoryItem(
      category: 'Defibrillator & Monitoring',
      name: 'LIFEPAK 15 Defibrillator / Monitor',
      quantity: '1 unit with charged batteries',
      detail: 'Verify power-on, battery charge, ECG accessories, pads, and self-test status.',
    ),
    _InventoryItem(
      category: 'Stretcher & Mobility',
      name: 'Stryker Power-PRO XT Electric Stretcher',
      quantity: '1 Unit + Spare Battery',
      detail: 'Inspect stretcher operation, safety restraints, wheels, and spare battery.',
    ),
    _InventoryItem(
      category: 'Medications',
      name: 'Emergency ALS Medication Safe',
      quantity: 'Lockbox sealed',
      auditAction: true,
      detail: 'Confirm the medication safe seal and complete the separate ALS formulary audit.',
    ),
    _InventoryItem(
      category: 'Consumables & PPE',
      name: 'Trauma & Hemorrhage Control Kit',
      quantity: '2 Kits Full',
      detail: 'Check kit seal and verify trauma and hemorrhage-control supplies are present.',
    ),
    _InventoryItem(
      category: 'Stretcher & Mobility',
      name: 'Emergency Stair Chair (Ferno)',
      quantity: '1 Unit',
      detail: 'Inspect the chair frame, restraints, wheels, and carry handles.',
    ),
  ];

  final Map<String, bool> _checks = {
    'Ambulance exterior and cabin available': false,
    'Oxygen cylinder and regulator available': false,
    'Monitor / defibrillator available': false,
    'Suction unit available': false,
    'Stretcher and restraints available': false,
    'PPE and infection-control supplies available': false,
    'Emergency kit and trauma supplies available': false,
    'Medications and drug formulary available': false,
  };
  final Set<String> _inspectedItems = {};
  String _selectedCategory = _categories.first;
  Map<String, dynamic>? _lastCheck;
  Map<String, dynamic>? _lastAudit;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _loadReports();
  }

  Future<void> _loadReports() async {
    if (!AfApi.configured) return;
    try {
      final r = await AfAppData.myReports();
      if (!mounted) return;
      setState(() {
        _lastCheck = r['vehicleCheck'] is Map ? Map<String, dynamic>.from(r['vehicleCheck'] as Map) : null;
        _lastAudit = r['medicineAudit'] is Map ? Map<String, dynamic>.from(r['medicineAudit'] as Map) : null;
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final visibleItems = _selectedCategory == 'Equipment'
        ? _items
        : _items.where((item) => item.category == _selectedCategory).toList();
    final completedChecklist = _checks.values.where((value) => value).length;

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Vehicle Readiness',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          Text(
            'Vehicle Readiness & Inventory',
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(color: AppColors.navy, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 4),
          const Text(
            'Daily shift equipment check, drug formulary & serial verifications',
            style: TextStyle(color: AppColors.textMuted, fontSize: 13),
          ),
          const SizedBox(height: 14),
          _buildAuditBanner(context),
          const SizedBox(height: 14),
          _buildCategoryTabs(),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
            decoration: BoxDecoration(
              color: AppColors.amberLight,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFFDE68A)),
            ),
            child: const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.info_outline_rounded,
                  color: AppColors.warningAmber,
                  size: 19,
                ),
                SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Standard equipment checklist. Physically verify each item, then submit the pre-shift review below. Operations sees your submission straight away.',
                    style: TextStyle(
                      color: AppColors.textMuted,
                      fontSize: 12,
                      height: 1.35,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          for (final item in visibleItems) ...[
            _buildInventoryCard(context, item),
            const SizedBox(height: 10),
          ],
          const SizedBox(height: 8),
          _buildPreShiftChecklist(completedChecklist),
          if (_lastCheck != null) ...[
            const SizedBox(height: 8),
            Text(
              'Last readiness check sent ${afDisplayTime(_lastCheck!['submittedAt'] as String?)}'
              '${(_lastCheck!['issueCount'] ?? 0) > 0 ? ' · ${_lastCheck!['issueCount']} issue(s) reported' : ' · all OK'}',
              style: const TextStyle(color: AppColors.textMuted, fontSize: 12),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildAuditBanner(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.navy,
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: AppColors.navy.withValues(alpha: 0.14),
            blurRadius: 12,
            offset: const Offset(0, 5),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: AppColors.green.withValues(alpha: 0.22),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.medication_rounded,
                  color: AppColors.green,
                  size: 21,
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'ALS Drug & Medicine Formulary Audit',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    SizedBox(height: 3),
                    Text(
                      'ALS-125 / NRS 2026 AUDIT · 54 items',
                      style: TextStyle(
                        color: Color(0xFFB8D9A9),
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                color: Colors.white70,
                size: 22,
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Text(
            'Mandatory base drugs (P), transfer-only orders (T), and excluded drugs (—) for ALS ambulances.',
            style: TextStyle(color: Colors.white, fontSize: 12, height: 1.4),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: Text(
                  _lastAudit == null
                      ? '●  No audit submitted yet'
                      : '●  Last audit sent ${afDisplayTime(_lastAudit!['submittedAt'] as String?)}',
                  style: TextStyle(
                    color: Color(0xFFB8D9A9),
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              TextButton(
                style: TextButton.styleFrom(
                  foregroundColor: const Color(0xFFB8D9A9),
                  visualDensity: VisualDensity.compact,
                ),
                onPressed: () => _openDrugAudit(context),
                child: const Text(
                  'Audit Checklist  ›',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildCategoryTabs() {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final category in _categories) ...[
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ChoiceChip(
                label: Text(category),
                selected: category == _selectedCategory,
                onSelected: (_) => setState(() => _selectedCategory = category),
                selectedColor: AppColors.navy,
                backgroundColor: Colors.white,
                side: BorderSide(
                  color: category == _selectedCategory
                      ? AppColors.navy
                      : AppColors.cardBorder,
                ),
                labelStyle: TextStyle(
                  color: category == _selectedCategory
                      ? Colors.white
                      : AppColors.textPrimary,
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
                showCheckmark: false,
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 7,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildInventoryCard(BuildContext context, _InventoryItem item) {
    final inspected = _inspectedItems.contains(item.name);
    final complete = inspected;
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: complete ? AppColors.greenBorder : AppColors.cardBorder,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.category.toUpperCase(),
                      style: const TextStyle(
                        color: AppColors.textMuted,
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.25,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      item.name,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 15,
                        height: 1.2,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _availabilityBadge(inspected),
            ],
          ),
          const SizedBox(height: 9),
          Text(
            'Expected: ${item.quantity}',
            style: const TextStyle(
              color: AppColors.textMuted,
              fontSize: 12,
              fontWeight: FontWeight.w500,
            ),
          ),
          const SizedBox(height: 7),
          Row(
            children: [
              Expanded(
                child: Text(
                  inspected ? 'Inspected this shift' : 'Not inspected yet',
                  style: const TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 11,
                  ),
                ),
              ),
              TextButton(
                onPressed: () => _showInspection(context, item),
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.green,
                  visualDensity: VisualDensity.compact,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                ),
                child: Text(
                  item.auditAction ? 'Inspect & Audit Drugs' : 'Inspect Item',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    decoration: TextDecoration.underline,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _availabilityBadge(bool inspected) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.greenLight,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.check_circle, color: AppColors.green, size: 13),
          const SizedBox(width: 4),
          Text(
            inspected ? 'Inspected' : 'Available',
            style: const TextStyle(
              color: AppColors.green,
              fontSize: 10,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showInspection(
    BuildContext context,
    _InventoryItem item,
  ) async {
    if (item.auditAction) {
      await _openDrugAudit(context);
      return;
    }

    final inspected = _inspectedItems.contains(item.name);
    final shouldMarkInspected = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(item.name),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(item.detail),
            const SizedBox(height: 12),
            Text(
              'Expected: ${item.quantity}',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            const Text(
              'Record only a physical inspection.',
              style: TextStyle(color: AppColors.textMuted, fontSize: 12),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Close'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, !inspected),
            child: Text(inspected ? 'Undo inspection' : 'Mark inspected'),
          ),
        ],
      ),
    );

    if (shouldMarkInspected != null && mounted) {
      setState(() {
        if (shouldMarkInspected) {
          _inspectedItems.add(item.name);
        } else {
          _inspectedItems.remove(item.name);
        }
      });
    }
  }

  Future<void> _openDrugAudit(BuildContext context) => showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (_) => const AlsDrugAuditDialog(),
  ).then((_) => _loadReports());

  Widget _buildPreShiftChecklist(int completed) {
    return Card(
      child: ExpansionTile(
        title: const Text(
          'Pre-shift checklist',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 16,
            fontWeight: FontWeight.w800,
          ),
        ),
        subtitle: Text(
          '$completed of ${_checks.length} items confirmed available',
          style: const TextStyle(color: AppColors.textMuted, fontSize: 12),
        ),
        childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
        children: [
          const Padding(
            padding: EdgeInsets.only(bottom: 8),
            child: Text(
              'Check each item that is physically available and ready. Leave unavailable items unchecked and describe them in the review.',
              style: TextStyle(color: AppColors.textMuted, fontSize: 12),
            ),
          ),
          for (final entry in _checks.entries)
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              value: entry.value,
              onChanged: (value) =>
                  setState(() => _checks[entry.key] = value ?? false),
              activeColor: AppColors.green,
              title: Text(entry.key, style: const TextStyle(fontSize: 13)),
              controlAffinity: ListTileControlAffinity.leading,
            ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: _submitting ? null : _reviewReadiness,
              icon: const Icon(Icons.check_circle_outline),
              label: Text(_submitting ? 'Sending…' : 'Review readiness'),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _reviewReadiness() async {
    final unavailableItems = _checks.entries
        .where((entry) => !entry.value)
        .map((entry) => entry.key)
        .toList();
    final note = await showDialog<String>(
      context: context,
      builder: (_) =>
          _ReadinessReviewDialog(unavailableItems: unavailableItems),
    );
    if (note == null || !mounted) return;
    String slug(String v) => v.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '-');
    final items = <Map<String, dynamic>>[
      for (final e in _checks.entries)
        {'id': 'pre-${slug(e.key)}', 'label': e.key, 'category': 'Pre-shift', 'status': e.value ? 'OK' : 'MISSING'},
      for (final item in _items.where((i) => !i.auditAction))
        {
          'id': 'eq-${slug(item.name)}',
          'label': item.name,
          'category': item.category,
          'status': _inspectedItems.contains(item.name) ? 'OK' : 'NOT_CHECKED',
        },
    ];
    final messenger = ScaffoldMessenger.of(context);
    if (!AfApi.configured) {
      messenger.showSnackBar(const SnackBar(content: Text('This app is not connected to the server. Nothing was sent.')));
      return;
    }
    setState(() => _submitting = true);
    try {
      final saved = await AfAppData.submitVehicleCheck(items, remarks: note);
      if (!mounted) return;
      setState(() => _lastCheck = saved);
      messenger.showSnackBar(SnackBar(
        content: Text((saved['issueCount'] ?? 0) > 0
            ? 'Readiness sent. Operations has been told about ${saved['issueCount']} issue(s).'
            : 'Readiness sent to Operations.'),
      ));
    } on AfApiException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Not sent: ${e.message}')));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }
}

class _ReadinessReviewDialog extends StatefulWidget {
  const _ReadinessReviewDialog({required this.unavailableItems});

  final List<String> unavailableItems;

  @override
  State<_ReadinessReviewDialog> createState() => _ReadinessReviewDialogState();
}

class _ReadinessReviewDialogState extends State<_ReadinessReviewDialog> {
  final _reviewController = TextEditingController();

  @override
  void dispose() {
    _reviewController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final requiresDescription = widget.unavailableItems.isNotEmpty;
    return AlertDialog(
      title: const Text('Readiness review'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (requiresDescription) ...[
              const Text(
                'Items marked unavailable:',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 6),
              for (final item in widget.unavailableItems)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Text('• $item'),
                ),
              const SizedBox(height: 12),
            ] else
              const Text('All checklist items are confirmed available.'),
            TextField(
              key: const Key('readiness-review-description'),
              controller: _reviewController,
              minLines: 3,
              maxLines: 5,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: requiresDescription
                    ? 'Describe unavailable items *'
                    : 'Review notes (optional)',
                hintText: 'Add details or follow-up required',
                alignLabelWithHint: true,
                border: const OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 10),
            const Text(
              'Your review goes to Operations as soon as you submit.',
              style: TextStyle(color: AppColors.textMuted, fontSize: 12),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed:
              requiresDescription && _reviewController.text.trim().isEmpty
              ? null
              : () => Navigator.pop(context, _reviewController.text.trim()),
          child: const Text('Submit readiness'),
        ),
      ],
    );
  }
}

class _InventoryItem {
  const _InventoryItem({
    required this.category,
    required this.name,
    required this.quantity,
    required this.detail,
    this.auditAction = false,
  });

  final String category;
  final String name;
  final String quantity;
  final String detail;
  final bool auditAction;
}
