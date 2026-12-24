import 'package:flutter/material.dart';

import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';
import '../theme/app_theme.dart';
import 'als_drug_audit_screen.dart' show alsDrugItems;

class AlsDrugAuditDialog extends StatefulWidget {
  const AlsDrugAuditDialog({super.key});

  @override
  State<AlsDrugAuditDialog> createState() => _AlsDrugAuditDialogState();
}

class _AlsDrugAuditDialogState extends State<AlsDrugAuditDialog> {
  static const _filters = [
    ('MANDATORY', 'Mandatory ALS (P)'),
    ('TRANSFER_ONLY', 'Transfer Only (T)'),
    ('EXCLUDED', 'Excluded (—)'),
    ('ALL', 'All'),
  ];

  final _searchController = TextEditingController();
  final _sealController = TextEditingController();
  final _witnessController = TextEditingController();
  late final Map<String, bool> _audited;
  late final Map<String, bool> _present;
  late final Map<String, TextEditingController> _batch;
  late final Map<String, TextEditingController> _expiry;
  late final Map<String, TextEditingController> _notes;
  String _filter = 'MANDATORY';
  String _query = '';
  bool _sending = false;
  final String _startedAt = DateTime.now().toUtc().toIso8601String();

  int _count(String status) =>
      alsDrugItems.where((item) => item['requirementStatus'] == status).length;

  @override
  void initState() {
    super.initState();
    _audited = {for (final item in alsDrugItems) item['id'] as String: false};
    _present = {for (final item in alsDrugItems) item['id'] as String: false};
    _batch = {
      for (final item in alsDrugItems)
        item['id'] as String: TextEditingController(),
    };
    _expiry = {
      for (final item in alsDrugItems)
        item['id'] as String: TextEditingController(),
    };
    _notes = {
      for (final item in alsDrugItems)
        item['id'] as String: TextEditingController(),
    };
  }

  @override
  void dispose() {
    _searchController.dispose();
    _sealController.dispose();
    _witnessController.dispose();
    for (final controller in [
      ..._batch.values,
      ..._expiry.values,
      ..._notes.values,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final filteredItems = alsDrugItems.where((item) {
      final status = item['requirementStatus'] as String;
      final query = _query.trim().toLowerCase();
      return (_filter == 'ALL' || status == _filter) &&
          ('${item['name']} ${item['id']} ${item['therapeuticCategory']}'
              .toLowerCase()
              .contains(query));
    }).toList();
    final mandatory = alsDrugItems
        .where((item) => item['requirementStatus'] == 'MANDATORY')
        .toList();
    final auditedCount = mandatory
        .where((item) => _audited[item['id'] as String] == true)
        .length;
    final stockedCount = mandatory
        .where((item) => _present[item['id'] as String] == true)
        .length;

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 18),
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 620,
          maxHeight: size.height * 0.92,
        ),
        child: SizedBox(
          width: double.infinity,
          child: Column(
            children: [
              _buildHeader(context),
              // One scrolling list: on a small phone, or with the keyboard open, nothing is pushed off the screen.
              Expanded(
                child: ListView(
                  children: [
                    Container(
                      width: double.infinity,
                      margin: const EdgeInsets.symmetric(horizontal: 12),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.amberLight,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppColors.warningAmber),
                      ),
                      child: const Text(
                        'Check each item physically. Mark it audited, then present or missing. Missing mandatory drugs are reported to Operations when you commit.',
                        style: TextStyle(
                          fontSize: 11,
                          height: 1.35,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    _buildSummary(stockedCount, mandatory.length),
                    const Divider(height: 1, color: AppColors.cardBorder),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
                      child: _buildSearchAndFilters(),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 2, 12, 8),
                      child: _buildBulkVerifyRow(
                        filteredItems.length,
                        alsDrugItems.length,
                        mandatory.length,
                      ),
                    ),
                    for (final item in filteredItems)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                        child: _buildDrugCard(item),
                      ),
                  ],
                ),
              ),
              _buildFooter(
                context,
                auditedCount,
                stockedCount,
                mandatory.length,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHeader(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 14, 10, 10),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: const BoxDecoration(
              color: AppColors.greenLight,
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.assignment_turned_in_outlined,
              color: AppColors.green,
              size: 20,
            ),
          ),
          const SizedBox(width: 9),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'ALS-125 / NAS 2026 STANDARDS',
                  style: TextStyle(
                    color: AppColors.green,
                    fontSize: 10,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                SizedBox(height: 2),
                Text(
                  'ALS Drug Formulary Audit',
                  style: TextStyle(
                    color: AppColors.navy,
                    fontSize: 17,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Close audit',
            visualDensity: VisualDensity.compact,
            onPressed: () => Navigator.pop(context),
            icon: const Icon(Icons.close_rounded, color: AppColors.textMuted),
          ),
        ],
      ),
    );
  }

  Widget _buildSummary(int stockedCount, int mandatoryCount) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 0, 12, 10),
      child: Row(
        children: [
          Expanded(
            child: _summaryTile(
              title: 'MANDATORY (P)',
              value: '$stockedCount / $mandatoryCount',
              subtitle: mandatoryCount == 0
                  ? 'No mandatory items'
                  : '${(stockedCount * 100 / mandatoryCount).round()}% Stocked',
              foreground: AppColors.green,
              background: const Color(0xFFF1FBF4),
              border: const Color(0xFFA8E6BE),
            ),
          ),
          const SizedBox(width: 7),
          Expanded(
            child: _summaryTile(
              title: 'TRANSFER (T)',
              value: '${_count('TRANSFER_ONLY')} Items',
              subtitle: 'Doctor Order Only',
              foreground: const Color(0xFFB54708),
              background: const Color(0xFFFFF8EB),
              border: const Color(0xFFF6D69A),
            ),
          ),
          const SizedBox(width: 7),
          Expanded(
            child: _summaryTile(
              title: 'EXCLUDED (—)',
              value: '${_count('EXCLUDED')} Items',
              subtitle: 'NICU / Specialist',
              foreground: AppColors.textMuted,
              background: const Color(0xFFF4F7FA),
              border: AppColors.cardBorder,
            ),
          ),
        ],
      ),
    );
  }

  Widget _summaryTile({
    required String title,
    required String value,
    required String subtitle,
    required Color foreground,
    required Color background,
    required Color border,
  }) {
    return Container(
      constraints: const BoxConstraints(minHeight: 66),
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 8),
      decoration: BoxDecoration(
        color: background,
        border: Border.all(color: border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              title,
              maxLines: 1,
              style: TextStyle(
                color: foreground,
                fontSize: 9,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
          const SizedBox(height: 3),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              value,
              maxLines: 1,
              style: TextStyle(
                color: foreground,
                fontSize: 15,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
          const SizedBox(height: 2),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              subtitle,
              maxLines: 1,
              style: TextStyle(color: foreground, fontSize: 9),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSearchAndFilters() {
    return Column(
      children: [
        SizedBox(
          height: 40,
          child: TextField(
            controller: _searchController,
            onChanged: (value) => setState(() => _query = value),
            decoration: InputDecoration(
              hintText: 'Search by drug name (e.g. Adrenaline, Morphine)...',
              hintStyle: const TextStyle(
                fontSize: 12,
                color: AppColors.textSubtle,
              ),
              prefixIcon: const Icon(Icons.search_rounded, size: 18),
              prefixIconConstraints: const BoxConstraints(
                minWidth: 36,
                minHeight: 36,
              ),
              contentPadding: const EdgeInsets.symmetric(vertical: 8),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: const BorderSide(color: AppColors.cardBorder),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: const BorderSide(color: AppColors.cardBorder),
              ),
            ),
          ),
        ),
        const SizedBox(height: 7),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final (value, label) in _filters) ...[
                Padding(
                  padding: const EdgeInsets.only(right: 5),
                  child: ChoiceChip(
                    label: Text(label),
                    selected: _filter == value,
                    onSelected: (_) => setState(() => _filter = value),
                    showCheckmark: false,
                    visualDensity: VisualDensity.compact,
                    labelStyle: TextStyle(
                      color: _filter == value
                          ? Colors.white
                          : AppColors.textMuted,
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                    ),
                    backgroundColor: Colors.white,
                    selectedColor: AppColors.navy,
                    side: BorderSide(
                      color: _filter == value
                          ? AppColors.navy
                          : AppColors.cardBorder,
                    ),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 3,
                      vertical: 0,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildBulkVerifyRow(
    int displayedCount,
    int totalCount,
    int mandatoryCount,
  ) {
    return Row(
      children: [
        TextButton.icon(
          onPressed: () => setState(() {
            for (final item in alsDrugItems) {
              if (item['requirementStatus'] == 'MANDATORY') {
                _audited[item['id'] as String] = true;
              }
            }
          }),
          style: TextButton.styleFrom(
            foregroundColor: AppColors.green,
            backgroundColor: AppColors.greenLight,
            visualDensity: VisualDensity.compact,
            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
          ),
          icon: const Icon(Icons.fact_check_outlined, size: 14),
          label: Text(
            'Verify All $mandatoryCount Mandatory',
            style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800),
          ),
        ),
        const Spacer(),
        Flexible(
          child: Text(
            'Showing $displayedCount of $totalCount drugs',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: AppColors.textMuted, fontSize: 10),
          ),
        ),
      ],
    );
  }

  Widget _buildDrugCard(Map<String, dynamic> item) {
    final id = item['id'] as String;
    final status = item['requirementStatus'] as String;
    final category = item['therapeuticCategory'] as String;
    final mandatory = status == 'MANDATORY';
    final audited = _audited[id] ?? false;
    final present = _present[id] ?? false;
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(14),
      clipBehavior: Clip.antiAlias,
      child: Container(
        decoration: BoxDecoration(
          border: Border.all(
            color: audited && present
                ? AppColors.cardBorder
                : AppColors.warningAmber,
          ),
          borderRadius: BorderRadius.circular(14),
        ),
        child: ExpansionTile(
          tilePadding: const EdgeInsets.fromLTRB(10, 2, 10, 4),
          childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
          leading: _presentControl(id, present),
          title: Wrap(
            spacing: 5,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              _smallBadge(id, AppColors.navy, const Color(0xFFEAF0F8)),
              _smallBadge(
                mandatory ? 'REQUIRED ALS (P)' : status.replaceAll('_', ' '),
                mandatory ? AppColors.green : AppColors.textMuted,
                mandatory ? AppColors.greenLight : const Color(0xFFF1F4F7),
              ),
            ],
          ),
          subtitle: Padding(
            padding: const EdgeInsets.only(top: 5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item['name'] as String,
                  style: const TextStyle(
                    color: AppColors.navy,
                    fontSize: 13,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '$category • ${item['standardDoseStock']}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 10,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 5),
                Container(
                  padding: const EdgeInsets.all(7),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF6F9FC),
                    border: Border.all(color: AppColors.cardBorder),
                    borderRadius: BorderRadius.circular(9),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.info_outline_rounded,
                        color: Color(0xFF2563EB),
                        size: 13,
                      ),
                      const SizedBox(width: 5),
                      Expanded(
                        child: Text(
                          'Clinical requirement: ${item['clinicalReviewNote']}',
                          style: const TextStyle(
                            color: AppColors.textMuted,
                            fontSize: 10,
                            height: 1.3,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          children: [
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              value: audited,
              onChanged: (value) =>
                  setState(() => _audited[id] = value ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              title: const Text('Physically audited / verified'),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              dense: true,
              value: present,
              onChanged: (value) =>
                  setState(() => _present[id] = value ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              title: const Text('Stock present'),
            ),
            _info(
              'Protocol matrix',
              'BLS: ${item['bls']} · ALS: ${item['als']} · ICU: ${item['icu']} · NICU: ${item['nicu']} · Oxygen-only: ${item['oxygenOnly']}',
            ),
            _info('Source status', item['sourceStatus'] as String),
            _info('Controlled drug S8', '${item['isControlledDrugS8']}'),
            _info('Cold chain required', '${item['coldChainRequired']}'),
            const SizedBox(height: 4),
            TextField(
              controller: _batch[id],
              decoration: const InputDecoration(labelText: 'Batch number'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _expiry[id],
              decoration: const InputDecoration(
                labelText: 'Expiry date (YYYY-MM)',
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _notes[id],
              maxLines: 2,
              decoration: const InputDecoration(labelText: 'Audit notes'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _presentControl(String id, bool present) {
    return InkWell(
      onTap: () => setState(() => _present[id] = !present),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        width: 42,
        height: 48,
        decoration: BoxDecoration(
          color: present ? const Color(0xFFF1FBF4) : Colors.white,
          border: Border.all(
            color: present ? AppColors.green : AppColors.cardBorder,
          ),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              present
                  ? Icons.check_box_outlined
                  : Icons.check_box_outline_blank,
              color: present ? AppColors.green : AppColors.textMuted,
              size: 18,
            ),
            Text(
              present ? 'Present' : 'Missing',
              style: TextStyle(
                color: present ? AppColors.green : AppColors.textMuted,
                fontSize: 8,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _smallBadge(String label, Color foreground, Color background) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 3),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(4),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: foreground,
          fontSize: 8,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
  }

  Widget _info(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            style: const TextStyle(
              color: AppColors.textMuted,
              fontSize: 9,
              fontWeight: FontWeight.w900,
            ),
          ),
          Text(
            value,
            style: const TextStyle(
              color: AppColors.navy,
              fontSize: 11,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFooter(
    BuildContext context,
    int auditedCount,
    int stockedCount,
    int mandatoryCount,
  ) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: AppColors.cardBorder)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          LayoutBuilder(
            builder: (context, constraints) {
              final fields = [
                _footerField(
                  'TAMPER SEAL #',
                  _sealController,
                  'Enter seal number',
                  textCapitalization: TextCapitalization.characters,
                ),
                _footerField(
                  'S8 PARAMEDIC WITNESS',
                  _witnessController,
                  'Witness name',
                ),
              ];
              if (constraints.maxWidth < 390) {
                return Column(
                  children: [fields[0], const SizedBox(height: 6), fields[1]],
                );
              }
              return Row(
                children: [
                  Expanded(child: fields[0]),
                  const SizedBox(width: 8),
                  Expanded(child: fields[1]),
                ],
              );
            },
          ),
          const SizedBox(height: 9),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Cancel'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 2,
                child: FilledButton.icon(
                  onPressed: _sending
                      ? null
                      : () => _commit(
                          context,
                          auditedCount,
                          stockedCount,
                          mandatoryCount,
                        ),
                  icon: const Icon(Icons.check_circle_outline, size: 17),
                  label: const FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text('Commit ALS Drug Audit'),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _footerField(
    String label,
    TextEditingController controller,
    String hint, {
    TextCapitalization textCapitalization = TextCapitalization.words,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            color: AppColors.navy,
            fontSize: 9,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 3),
        SizedBox(
          height: 38,
          child: TextField(
            controller: controller,
            textCapitalization: textCapitalization,
            style: const TextStyle(fontSize: 11),
            decoration: InputDecoration(
              hintText: hint,
              hintStyle: const TextStyle(
                fontSize: 10,
                color: AppColors.textSubtle,
              ),
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 9,
                vertical: 8,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(9),
                borderSide: const BorderSide(color: AppColors.cardBorder),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(9),
                borderSide: const BorderSide(color: AppColors.cardBorder),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Future<void> _commit(
    BuildContext context,
    int auditedCount,
    int stockedCount,
    int mandatoryCount,
  ) async {
    if (_sealController.text.trim().isEmpty ||
        _witnessController.text.trim().isEmpty) {
      _showMessage(context, 'Enter the tamper seal and paramedic witness.');
      return;
    }
    if (auditedCount != mandatoryCount) {
      _showMessage(
        context,
        'Audit all $mandatoryCount mandatory items (present or missing) before committing.',
      );
      return;
    }
    if (!AfApi.configured) {
      _showMessage(
        context,
        'This app is not connected to the server. Nothing was sent.',
      );
      return;
    }
    final missing = mandatoryCount - stockedCount;
    if (missing > 0) {
      final go = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Mandatory drugs missing'),
          content: Text(
            '$missing mandatory item(s) are marked missing. Operations will be told to restock before the next ALS trip.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Go back'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Send audit'),
            ),
          ],
        ),
      );
      if (go != true || !context.mounted) return;
    }
    const groups = {'MANDATORY': 'baseline', 'TRANSFER_ONLY': 'conditional'};
    final items = <Map<String, dynamic>>[
      for (final item in alsDrugItems)
        if (groups.containsKey(item['requirementStatus']))
          () {
            final id = item['id'] as String;
            String? text(TextEditingController? c) =>
                (c?.text.trim().isEmpty ?? true) ? null : c!.text.trim();
            return {
              'candidateId': id,
              'name': item['name'],
              'group': groups[item['requirementStatus']],
              'result': _audited[id] == true
                  ? (_present[id] == true ? 'present' : 'absent')
                  : 'unchecked',
              if (text(_batch[id]) != null) 'batch': text(_batch[id]),
              if (text(_expiry[id]) != null) 'expiry': text(_expiry[id]),
              if (text(_notes[id]) != null) 'note': text(_notes[id]),
            };
          }(),
    ];
    setState(() => _sending = true);
    try {
      final saved = await AfAppData.submitMedicineAudit(
        items,
        remarks:
            'Tamper seal ${_sealController.text.trim()} · S8 witness ${_witnessController.text.trim()}',
        startedAt: _startedAt,
        catalogueVersion: 'ALS-125 / NRS 2026',
      );
      if (!context.mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Audit sent'),
          content: Text(
            'Audit ${saved['id']} is with Operations and the Admin team.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Done'),
            ),
          ],
        ),
      );
      if (context.mounted) Navigator.pop(context);
    } on AfApiException catch (e) {
      if (context.mounted) _showMessage(context, 'Not sent: ${e.message}');
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _showMessage(BuildContext context, String message) {
    ScaffoldMessenger.maybeOf(context)
        ?.showSnackBar(SnackBar(content: Text(message)));
  }
}
