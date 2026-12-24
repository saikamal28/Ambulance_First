import 'package:flutter/material.dart';

import '../../../auth/af_session.dart';
import '../../../shared/account_privacy.dart';
import '../../../shared/af_legal_links.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';
import '../../domain/models.dart';
import '../../state/app_state.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final controller = ref.read(appStateProvider.notifier);
    Widget row(IconData icon, String title, String subtitle, String route) =>
        InkWell(
          onTap: () => context.push(route),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: const BoxDecoration(
                    color: AppColors.app,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, size: 17, color: AppColors.muted),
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
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Text(
                        subtitle,
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.muted,
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(
                  LucideIcons.chevronRight,
                  size: 17,
                  color: AppColors.muted,
                ),
              ],
            ),
          ),
        );
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 112),
        children: [
          const Text(
            'Profile',
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w700,
              letterSpacing: -.6,
            ),
          ),
          const SizedBox(height: 16),
          Column(
            children: [
              Container(
                width: 80,
                height: 80,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.amber,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 4),
                ),
                child: Text(
                  state.profile.initials,
                  style: const TextStyle(
                    fontSize: 27,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 11),
              Text(
                state.profile.name,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 21,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                alignment: WrapAlignment.center,
                spacing: 7,
                runSpacing: 7,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 11,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      border: Border.all(color: AppColors.line),
                      borderRadius: BorderRadius.circular(99),
                    ),
                    child: Text(
                      state.profile.serviceGroup.label,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 11,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.oliveTint,
                      borderRadius: BorderRadius.circular(99),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          LucideIcons.checkCircle2,
                          size: 13,
                          color: AppColors.oliveInk,
                        ),
                        const SizedBox(width: 5),
                        Text(
                          state.profile.verificationStatus,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.oliveInk,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
            ],
          ),
          const SizedBox(height: 22),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 15, 16, 12),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'SERVICES & AREA',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1,
                            color: AppColors.muted,
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.app,
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: const Text(
                          'Read-only',
                          style: TextStyle(
                            fontSize: 10,
                            color: AppColors.muted,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Text(
                    'Coverage: ${state.profile.coverageArea}',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                const SizedBox(height: 9),
                ...state.profile.servicesOffered.map(
                  (service) => Padding(
                    padding: const EdgeInsets.only(
                      left: 17,
                      right: 16,
                      bottom: 5,
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(
                            color: AppColors.olive,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            service,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.muted,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const Divider(height: 16),
                InkWell(
                  onTap: () => controller.showToast(
                    'Coverage changes require credential re-review by Operations.',
                  ),
                  child: const Padding(
                    padding: EdgeInsets.fromLTRB(16, 2, 16, 15),
                    child: Row(
                      children: [
                        Icon(
                          LucideIcons.briefcase,
                          size: 16,
                          color: AppColors.muted,
                        ),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Request coverage area change',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        Icon(
                          LucideIcons.chevronRight,
                          size: 16,
                          color: AppColors.muted,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (state.profile.details.isNotEmpty) ...[
            const SizedBox(height: 13),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('My details', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 10),
                  for (final (label, value) in state.profile.details)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 7),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SizedBox(
                            width: 140,
                            child: Text(label, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                          ),
                          Expanded(
                            child: Text(value, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 13),
          AppCard(
            padding: EdgeInsets.zero,
            child: row(
              LucideIcons.shieldCheck,
              'Verification status',
              'Authoritative clinical registry status',
              '/verification',
            ),
          ),
          // Every provider login sees it: the screen says so when the account is not a registered clinician.
          ...[
            const SizedBox(height: 13),
            AppCard(
              padding: EdgeInsets.zero,
              child: row(
                LucideIcons.calendarClock,
                'Home visit hours',
                'When customers can book you for a home visit',
                '/visit-hours',
              ),
            ),
            const SizedBox(height: 13),
            AppCard(
              padding: EdgeInsets.zero,
              child: row(
                LucideIcons.wallet,
                'Earnings & payouts',
                'Your share of completed visits and payouts received',
                '/earnings',
              ),
            ),
          ],
          if (state.canViewTeam) ...[
            const SizedBox(height: 13),
            AppCard(
              padding: EdgeInsets.zero,
              child: row(
                LucideIcons.users,
                'Centre team roster',
                'Manage facility staff assignments',
                '/team',
              ),
            ),
          ],
          const SizedBox(height: 13),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                row(
                  LucideIcons.bell,
                  'Notifications',
                  'Booking and account updates',
                  '/notifications',
                ),
                const Divider(height: 1, indent: 16, endIndent: 16),
                row(
                  LucideIcons.lock,
                  'Account and security',
                  'Sessions and sign-in options',
                  '/account',
                ),
                const Divider(height: 1, indent: 16, endIndent: 16),
                row(
                  LucideIcons.helpCircle,
                  'Help & Operations',
                  'Support desk and FAQs',
                  '/help',
                ),
                const Divider(height: 1, indent: 16, endIndent: 16),
                InkWell(
                  onTap: () => openLegalPage(context, AfLegalPage.privacy),
                  child: const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    child: Row(
                      children: [
                        Icon(
                          LucideIcons.fileText,
                          size: 17,
                          color: AppColors.muted,
                        ),
                        SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            'Privacy and legal',
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        Icon(
                          LucideIcons.chevronRight,
                          size: 17,
                          color: AppColors.muted,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Center(
            child: TextButton.icon(
              onPressed: AfSession.signOut,
              icon: const Icon(
                LucideIcons.logOut,
                size: 17,
                color: AppColors.brick,
              ),
              label: const Text(
                'Sign out',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.brick,
                ),
              ),
            ),
          ),
          Center(
            child: TextButton(
              key: const Key('provider-delete-account'),
              onPressed: () => showDeleteAccountDialog(context),
              child: const Text('Delete account', style: TextStyle(fontSize: 13, color: AppColors.muted)),
            ),
          ),
          const SizedBox(height: 4),
          const Center(
            child: Text(
              'Open policy: Provider onboarding & background re-verification cycle',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 10, color: AppColors.muted),
            ),
          ),
        ],
      ),
    );
  }
}
