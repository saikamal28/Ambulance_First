import 'package:flutter/material.dart';
import '../data/contacts_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class HelpCenterScreen extends StatefulWidget {
  const HelpCenterScreen({super.key});

  @override
  State<HelpCenterScreen> createState() => _HelpCenterScreenState();
}

class _HelpCenterScreenState extends State<HelpCenterScreen> {
  String _search = '';
  final _faqs = const [
    (
      'When do I pay for an ambulance transport?',
      'Payment is collected after trip completion once the driver records safe patient handover. You first review and accept an Operations Desk quotation before dispatch.'
    ),
    (
      'How do I cancel or change a pickup address?',
      'Open Booking Detail from the Bookings tab. If a vehicle has not been dispatched yet, you can cancel directly. Once en route, contact our 24/7 Operations Desk immediately.'
    ),
    (
      'Are rehabilitation centres and home nurses verified?',
      'Yes. Only verified clinicians and partner rehabilitation centres appear in our booking directory, and your minimum details are shared only after you approve consent.'
    ),
    (
      'Does Ambulance First replace 112 emergency services?',
      'No. For acute life-threatening situations like cardiac arrest or severe trauma, dial 112 immediately for National Emergency Services.'
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final filteredFaqs = _faqs.where((f) {
      if (_search.trim().isEmpty) return true;
      final q = _search.toLowerCase();
      return f.$1.toLowerCase().contains(q) || f.$2.toLowerCase().contains(q);
    }).toList();

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Help Center & Support',
          subtitle: '24/7 Care & Redressal',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Helpline & Emergency Card
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTealLight,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.successBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Toll-Free Patient Support: 1800 266 0911',
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Operations Desk: $operationsPhoneText • National Emergency: 112',
                        style: const TextStyle(
                            fontSize: 12, color: AppColors.secondaryText),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          Expanded(
                            child: SecondaryButton(
                              label: 'New Support Case',
                              leadingIcon: Icons.add_comment_outlined,
                              onPressed: () =>
                                  _openNewTicketSheet(context, state),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: SecondaryButton(
                              label: '112 Guidance',
                              textColor: AppColors.ambulanceCrimson,
                              leadingIcon: Icons.emergency_outlined,
                              onPressed: () =>
                                  state.navigateTo(AppScreen.urgentHelp),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 18),
                const Text(
                  'My Support Cases',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryDark,
                  ),
                ),
                const SizedBox(height: 10),
                for (final c in state.supportCases)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InkWell(
                      onTap: () {
                        state.setSelectedCaseId(c.id);
                        state.navigateTo(AppScreen.supportCaseDetail);
                      },
                      borderRadius: BorderRadius.circular(18),
                      child: Container(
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
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  c.caseNumber,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryTeal,
                                  ),
                                ),
                                StatusPill(
                                  label: c.status,
                                  variant: c.status == 'Open'
                                      ? StatusPillVariant.warning
                                      : StatusPillVariant.success,
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(
                              c.subject,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              c.lastMessage,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  fontSize: 12, color: AppColors.secondaryText),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                const SizedBox(height: 14),
                const Text(
                  'Frequently Asked Questions',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryDark,
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  onChanged: (v) => setState(() => _search = v),
                  decoration: const InputDecoration(
                    hintText: 'Search FAQs...',
                    prefixIcon: Icon(Icons.search),
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    children: [
                      for (int i = 0; i < filteredFaqs.length; i++) ...[
                        ExpansionTile(
                          title: Text(
                            filteredFaqs[i].$1,
                            style: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryDark,
                            ),
                          ),
                          childrenPadding:
                              const EdgeInsets.fromLTRB(16, 0, 16, 14),
                          children: [
                            Text(
                              filteredFaqs[i].$2,
                              style: const TextStyle(
                                fontSize: 12.5,
                                color: AppColors.secondaryText,
                                height: 1.45,
                              ),
                            ),
                          ],
                        ),
                        if (i < filteredFaqs.length - 1)
                          const Divider(height: 1, color: AppColors.cardBorder),
                      ],
                    ],
                  ),
                ),

                const SizedBox(height: 18),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceSlate,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: const Text(
                    'Grievance Officer (DPDP Act 2023): Adv. Sandeep Ramanujam • grievance@ambulancefirst.in • Response within 48 hours.',
                    style: TextStyle(
                        fontSize: 12,
                        color: AppColors.secondaryText,
                        height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _openNewTicketSheet(BuildContext context, AppState state) {
    final subjCtrl = TextEditingController();
    final msgCtrl = TextEditingController();
    String category = 'Dispatch & Operations';

    showAppBottomSheet(
      context: context,
      title: 'Create Support Ticket',
      child: StatefulBuilder(
        builder: (ctx, setSheetState) {
          return Column(
            children: [
              DropdownButtonFormField<String>(
                initialValue: category,
                decoration: const InputDecoration(labelText: 'Category'),
                items: const [
                  DropdownMenuItem(
                      value: 'Dispatch & Operations',
                      child: Text('Dispatch & Operations')),
                  DropdownMenuItem(
                      value: 'Billing / Refund',
                      child: Text('Billing / Refund')),
                  DropdownMenuItem(
                      value: 'Home Care & Rehab',
                      child: Text('Home Care & Rehab')),
                ],
                onChanged: (v) {
                  if (v != null) setSheetState(() => category = v);
                },
              ),
              const SizedBox(height: 10),
              TextField(
                controller: subjCtrl,
                decoration: const InputDecoration(labelText: 'Subject'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: msgCtrl,
                maxLines: 3,
                decoration:
                    const InputDecoration(labelText: 'Describe your issue'),
              ),
              const SizedBox(height: 14),
              PrimaryButton(
                label: 'Submit Ticket',
                onPressed: () async {
                  if (subjCtrl.text.trim().isEmpty) return;
                  final num = await state.createSupportCase(
                    category: category,
                    subject: subjCtrl.text.trim(),
                    message: msgCtrl.text.trim().isEmpty
                        ? 'Submitted via Help Center.'
                        : msgCtrl.text.trim(),
                  );
                  if (num == null) return;
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  state.showToast('Support case $num created.');
                  state.navigateTo(AppScreen.supportCaseDetail);
                },
              ),
            ],
          );
        },
      ),
    );
  }
}

class SupportCaseDetailScreen extends StatefulWidget {
  const SupportCaseDetailScreen({super.key});

  @override
  State<SupportCaseDetailScreen> createState() =>
      _SupportCaseDetailScreenState();
}

class _SupportCaseDetailScreenState extends State<SupportCaseDetailScreen> {
  final _replyCtrl = TextEditingController();

  @override
  void dispose() {
    _replyCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    SupportCase? c;
    for (final item in state.supportCases) {
      if (item.id == state.selectedCaseId) {
        c = item;
        break;
      }
    }
    c ??= state.supportCases.isNotEmpty ? state.supportCases.first : null;

    if (c == null) {
      return Column(
        children: [
          SimpleScreenHeader(title: 'Support Case', onBack: state.goBack),
          const Expanded(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: EmptyStateCard(
                title: 'No case selected',
                description: 'Open a support ticket from Help Center.',
                icon: Icons.support_agent_outlined,
              ),
            ),
          ),
        ],
      );
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: c.caseNumber,
          subtitle: c.category,
          onBack: state.goBack,
          trailing:
              StatusPill(label: c.status, variant: StatusPillVariant.warning),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        c.subject,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Assigned Team: ${c.assignedTeam} • Created ${c.createdAt}',
                        style: const TextStyle(
                            fontSize: 12, color: AppColors.secondaryText),
                      ),
                      const Divider(height: 20, color: AppColors.cardBorder),
                      Text(
                        c.lastMessage,
                        style: const TextStyle(
                          fontSize: 13.5,
                          color: AppColors.primaryDark,
                          height: 1.45,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _replyCtrl,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Add Follow-up Message',
                    hintText:
                        'Share additional details with Operations support...',
                  ),
                ),
                const SizedBox(height: 12),
                PrimaryButton(
                  label: 'Send Follow-up',
                  onPressed: () async {
                    final text = _replyCtrl.text.trim();
                    if (text.isEmpty) return;
                    if (await state.replyToSupportCase(c!.id, text)) {
                      _replyCtrl.clear();
                      state.showToast('Reply sent to ${c!.assignedTeam}.');
                    }
                  },
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
