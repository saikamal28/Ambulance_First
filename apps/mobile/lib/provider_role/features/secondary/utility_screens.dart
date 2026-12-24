import '../../../auth/af_session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../state/app_state.dart';
import '../../../customer_role/data/catalogue_loader.dart';
import '../../../shared/af_app_data.dart';
import '../../../customer_role/data/contacts_data.dart';

/// Loads the Operations phone from the server and opens the dialler.
Future<void> dialOperationsDesk(void Function(String) toast) async {
  try {
    await loadOperationsContact();
  } catch (_) {}
  final m = await dialNumber(kOperationsContact.phone);
  if (m != null) toast(m);
}

class InfoScreen extends ConsumerWidget {
  const InfoScreen({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    this.rows = const [],
    this.actionLabel,
    this.onAction,
  });
  final String title;
  final String subtitle;
  final IconData icon;
  final List<String> rows;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          children: [
            PageHeader(title: title, onBack: () => context.pop()),
            AppCard(
              child: Column(
                children: [
                  Container(
                    width: 56,
                    height: 56,
                    decoration: const BoxDecoration(
                      color: AppColors.amberTint,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(icon, color: AppColors.ink, size: 25),
                  ),
                  const SizedBox(height: 13),
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    subtitle,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      height: 1.5,
                      color: AppColors.muted,
                    ),
                  ),
                ],
              ),
            ),
            if (rows.isNotEmpty) ...[
              const SizedBox(height: 14),
              AppCard(
                padding: EdgeInsets.zero,
                child: Column(
                  children: rows
                      .asMap()
                      .entries
                      .map(
                        (entry) => Column(
                          children: [
                            if (entry.key > 0)
                              const Divider(
                                height: 1,
                                indent: 16,
                                endIndent: 16,
                              ),
                            Padding(
                              padding: const EdgeInsets.all(15),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(
                                    LucideIcons.checkCircle2,
                                    size: 17,
                                    color: AppColors.olive,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      entry.value,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        height: 1.45,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      )
                      .toList(),
                ),
              ),
            ],
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 18),
              PrimaryButton(
                label: actionLabel!,
                onPressed: onAction!,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class HelpScreen extends ConsumerWidget {
  const HelpScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final controller = ref.read(appStateProvider.notifier);
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          children: [
            PageHeader(title: 'Help & Operations', onBack: () => context.pop()),
            AppCard(
              color: AppColors.taupe,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Provider support desk',
                    style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 7),
                  const Text(
                    'Routine Home Care bookings are routed directly to providers without Operations intervention. Contact the desk for account access or an exceptional coordination issue.',
                    style: TextStyle(
                      fontSize: 12,
                      height: 1.5,
                      color: Color(0xFF4B3F33),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            _HelpAction(
              icon: LucideIcons.phoneCall,
              title: 'Call Operations Desk',
              subtitle: 'Speak with provider support',
              onTap: () => dialOperationsDesk(controller.showToast),
            ),
            const SizedBox(height: 10),
            _HelpAction(
              icon: LucideIcons.messageCircle,
              title: 'Message Operations',
              subtitle: 'Send a support request',
              onTap: () => context.push('/report/general'),
            ),
            const SizedBox(height: 10),
            _HelpAction(
              icon: LucideIcons.fileText,
              title: 'Policy & FAQs',
              subtitle: 'Provider policies and common questions',
              onTap: () => controller.showToast('Provider policies are shared by the Operations desk on request.'),
            ),
            const SizedBox(height: 20),
            const Center(
              child: Text(
                'Hyderabad provider support',
                style: TextStyle(fontSize: 11, color: AppColors.muted),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HelpAction extends StatelessWidget {
  const _HelpAction({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => AppCard(
    padding: const EdgeInsets.all(15),
    onTap: onTap,
    child: Row(
      children: [
        Container(
          width: 40,
          height: 40,
          decoration: const BoxDecoration(
            color: AppColors.app,
            shape: BoxShape.circle,
          ),
          child: Icon(icon, size: 17),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Text(
                subtitle,
                style: const TextStyle(fontSize: 11, color: AppColors.muted),
              ),
            ],
          ),
        ),
        const Icon(LucideIcons.chevronRight, size: 16, color: AppColors.muted),
      ],
    ),
  );
}

class ReportIssueScreen extends ConsumerStatefulWidget {
  const ReportIssueScreen({super.key, required this.bookingId});
  final String bookingId;
  @override
  ConsumerState<ReportIssueScreen> createState() => _ReportIssueScreenState();
}

class _ReportIssueScreenState extends ConsumerState<ReportIssueScreen> {
  String selected = 'Access or entry difficulty';
  static const options = [
    'Access or entry difficulty',
    'Schedule timing issue',
    'Unable to reach the location',
    'Other operational issue',
  ];
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.app,
    body: SafeArea(
      child: Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
              children: [
                PageHeader(
                  title: 'Report an issue',
                  onBack: () => context.pop(),
                ),
                const AppCard(
                  child: Text(
                    'Report a non-clinical access or schedule issue. Do not include diagnosis, treatment notes, or other clinical information.',
                    style: TextStyle(
                      fontSize: 13,
                      height: 1.5,
                      color: AppColors.muted,
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                AppCard(
                  child: RadioGroup<String>(
                    groupValue: selected,
                    onChanged: (value) => setState(() => selected = value!),
                    child: Column(
                      children: options
                          .map(
                            (option) => RadioListTile<String>(
                              value: option,
                              contentPadding: EdgeInsets.zero,
                              dense: true,
                              activeColor: AppColors.ink,
                              title: Text(
                                option,
                                style: const TextStyle(fontSize: 13),
                              ),
                            ),
                          )
                          .toList(),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 14),
            child: Column(
              children: [
                PrimaryButton(
                  label: 'Report to Operations',
                  onPressed: () async {
                    final sent = await ref
                        .read(appStateProvider.notifier)
                        .reportIssue(widget.bookingId, selected);
                    if (sent && context.mounted) context.pop();
                  },
                ),
                TextButton(
                  onPressed: () => context.pop(),
                  child: const Text(
                    'Cancel',
                    style: TextStyle(color: AppColors.muted),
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

class ReschedulePreviewScreen extends ConsumerStatefulWidget {
  const ReschedulePreviewScreen({super.key, required this.bookingId});
  final String bookingId;
  @override
  ConsumerState<ReschedulePreviewScreen> createState() =>
      _ReschedulePreviewScreenState();
}

class _ReschedulePreviewScreenState extends ConsumerState<ReschedulePreviewScreen> {
  int slot = 0;
  bool sending = false;
  final reason = TextEditingController();

  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  /// "Tue 15 Dec · 10:00 AM – 11:00 AM IST" -> 2026-12-15 (the next such date from today).
  static String? _isoDate(String choice) {
    final m = RegExp(r'(\d{1,2}) ([A-Z][a-z]{2})').firstMatch(choice);
    if (m == null) return null;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    final month = months.indexOf(m.group(2)!) + 1;
    if (month == 0) return null;
    final now = DateTime.now();
    var d = DateTime(now.year, month, int.parse(m.group(1)!));
    if (d.isBefore(DateTime(now.year, now.month, now.day))) d = DateTime(now.year + 1, month, d.day);
    return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
  }

  Future<void> _send() async {
    final choice = choices[slot];
    final window = choice.contains('·') ? choice.split('·').last.trim() : choice;
    setState(() => sending = true);
    final ok = await ref.read(appStateProvider.notifier).proposeReschedule(
          widget.bookingId,
          window,
          visitDate: _isoDate(choice),
          reason: reason.text,
        );
    if (!mounted) return;
    setState(() => sending = false);
    if (ok) context.pop();
  }
  static final choices = afUpcomingSlots();
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.app,
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        children: [
          PageHeader(title: 'Reschedule visit', onBack: () => context.pop()),
          const Text(
            'Propose an alternative time',
            style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 6),
          const Text(
            'The customer must confirm the proposed time before the appointment changes.',
            style: TextStyle(fontSize: 12, color: AppColors.muted, height: 1.5),
          ),
          const SizedBox(height: 16),
          ...choices.asMap().entries.map(
            (entry) => Padding(
              padding: const EdgeInsets.only(bottom: 9),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                color: slot == entry.key ? AppColors.amberTint : Colors.white,
                onTap: () => setState(() => slot = entry.key),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        entry.value,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    Icon(
                      slot == entry.key
                          ? LucideIcons.circle
                          : LucideIcons.circle,
                      size: 18,
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: reason,
            maxLength: 300,
            decoration: const InputDecoration(labelText: 'Reason for the customer (optional)'),
          ),
          const SizedBox(height: 6),
          PrimaryButton(
            label: sending ? 'Sending…' : 'Send proposal',
            onPressed: sending ? null : _send,
            enabled: !sending,
          ),
          Center(
            child: TextButton(
              onPressed: () => context.pop(),
              child: const Text(
                'Cancel',
                style: TextStyle(color: AppColors.muted),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Provider sign-in happens on the shared sign-in screen. These routes only explain that
/// and send the provider there.
class AuthScreen extends StatelessWidget {
  const AuthScreen({super.key, required this.mode});
  final String mode;

  @override
  Widget build(BuildContext context) {
    final ended = mode == 'auth-ended';
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(LucideIcons.lock, size: 48, color: AppColors.ink),
                const SizedBox(height: 16),
                Text(
                  ended ? 'You are signed out' : 'Sign in to continue',
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: AppColors.ink),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Use your provider email and password on the Ambulance First sign-in screen. '
                  'Forgot your password? Use Forgot password there.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.muted, height: 1.5),
                ),
                const SizedBox(height: 20),
                PrimaryButton(label: 'Go to sign-in', onPressed: AfSession.signOut),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class SystemStateScreen extends ConsumerWidget {
  const SystemStateScreen({super.key, required this.variant, this.message});
  final String variant;
  final String? message;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (title, text, icon, label) = switch (variant) {
      'offline' => (
        "You're offline",
        'Some information may be unavailable. Actions that require confirmation are limited while offline.',
        LucideIcons.wifi,
        'Try again',
      ),
      'stale' => (
        'Data may be out of date',
        'Refresh to check for the latest booking and appointment updates.',
        LucideIcons.refreshCw,
        'Refresh',
      ),
      'maintenance' => (
        'Down for maintenance',
        'The provider service is temporarily unavailable. Please try again later.',
        LucideIcons.wrench,
        'Dismiss',
      ),
      'update' => (
        'Update required',
        'Install the latest version to continue using the provider app.',
        LucideIcons.download,
        'Dismiss',
      ),
      'forbidden' => (
        'This booking is not available',
        'You do not have permission to access this item.',
        LucideIcons.shieldAlert,
        'Back to appointments',
      ),
      'not_found' => (
        'This booking is not available',
        'The booking may have been removed or reassigned.',
        LucideIcons.helpCircle,
        'Back to appointments',
      ),
      _ => (
        'Something went wrong',
        message ??
            'Please try again. Your saved appointments have not changed.',
        LucideIcons.alertCircle,
        'Try again',
      ),
    };
    return Scaffold(
      backgroundColor: AppColors.app,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const SizedBox(height: 1),
              Column(
                children: [
                  Container(
                    width: 62,
                    height: 62,
                    decoration: const BoxDecoration(
                      color: AppColors.amberTint,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(icon, size: 26, color: AppColors.ink),
                  ),
                  const SizedBox(height: 17),
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 23,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    text,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13,
                      height: 1.55,
                      color: AppColors.muted,
                    ),
                  ),
                ],
              ),
              Column(
                children: [
                  PrimaryButton(
                    label: label,
                    onPressed: () {
                      if (variant == 'stale') {
                        ref.read(appStateProvider.notifier).refreshData();
                      }
                      context.pop();
                    },
                  ),
                  const SizedBox(height: 6),
                  TextButton(
                    onPressed: () => context.pop(),
                    child: const Text(
                      'Dismiss',
                      style: TextStyle(color: AppColors.muted),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class TeamRosterScreen extends StatefulWidget {
  const TeamRosterScreen({super.key});

  @override
  State<TeamRosterScreen> createState() => _TeamRosterScreenState();
}

class _TeamRosterScreenState extends State<TeamRosterScreen> {
  List<Map<String, dynamic>>? members;
  String? error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final list = await AfAppData.team();
      if (mounted) setState(() => members = list);
    } catch (e) {
      if (mounted) setState(() => error = 'Could not load your team. Pull down to try again.');
    }
  }

  String _label(Object? v) => '${v ?? ''}'.replaceAll('_', ' ');

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.app,
        body: SafeArea(
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
              children: [
                PageHeader(title: 'Team roster', onBack: () => context.pop()),
                const Text(
                  'Everyone registered under your organisation by the Ambulance First Admin team. '
                  'Ask the Operations desk to add or remove someone.',
                  style: TextStyle(fontSize: 12, height: 1.5, color: AppColors.muted),
                ),
                const SizedBox(height: 12),
                if (error != null)
                  AppCard(child: Text(error!, style: const TextStyle(fontSize: 13, color: AppColors.muted)))
                else if (members == null)
                  const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
                else if (members!.isEmpty)
                  const AppCard(
                    child: Text('No team members are registered yet.', style: TextStyle(fontSize: 13, color: AppColors.muted)),
                  )
                else
                  for (final m in members!)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 9),
                      child: AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(children: [
                              Expanded(
                                child: Text('${m['name'] ?? ''}',
                                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                              ),
                              if (m['active'] == false)
                                const Text('Inactive', style: TextStyle(fontSize: 11, color: AppColors.muted)),
                            ]),
                            const SizedBox(height: 4),
                            Text(
                              [
                                _label(m['professionalType'] ?? m['role']),
                                if (m['qualification'] != null) _label(m['qualification']),
                                if (m['verification'] != null) 'verification: ${_label(m['verification'])}',
                                if (m['availability'] != null) _label(m['availability']),
                              ].where((x) => x.isNotEmpty).join(' · '),
                              style: const TextStyle(fontSize: 12, color: AppColors.muted),
                            ),
                            if (m['phone'] != null || m['email'] != null)
                              Text([m['phone'], m['email']].whereType<String>().join(' · '),
                                  style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                            if (m['hasAppAccess'] == false)
                              const Text('No app sign-in', style: TextStyle(fontSize: 11, color: AppColors.muted)),
                          ],
                        ),
                      ),
                    ),
              ],
            ),
          ),
        ),
      );
}
