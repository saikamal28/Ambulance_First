import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((e) => e.isNotEmpty).take(2).toList();
    if (parts.isEmpty) return '?';
    return parts.map((e) => e[0].toUpperCase()).join();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final initials = _initials(state.userName);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 110),
      children: [
        const Text(
          'Profile & Account',
          style: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.w800,
            color: AppColors.primaryDark,
            letterSpacing: -0.4,
          ),
        ),
        const SizedBox(height: 14),

        // User Card (uses Initials avatar, no stock portrait photos)
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: AppColors.cardBorder),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 54,
                    height: 54,
                    decoration: BoxDecoration(
                      color: AppColors.primaryTealLight,
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 2),
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      initials,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryTeal,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          state.userName,
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Primary Account Holder · ${state.selectedCity}',
                          style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const Divider(height: 20, color: AppColors.cardBorder),
              for (final row in <(String, String)>[
                ('Mobile', state.userMobile),
                ('Email', state.userEmail),
                ('Date of birth', state.profileDateOfBirth),
                ('Gender', state.profileGender),
                ('Emergency contact', state.emergencyContacts.isEmpty
                    ? ''
                    : '${state.emergencyContacts.first.name} · ${state.emergencyContacts.first.phone}'),
                ('Member since', state.profileMemberSince),
              ])
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: 130,
                        child: Text(row.$1, style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                      ),
                      Expanded(
                        child: Text(
                          row.$2.trim().isEmpty ? 'Not added yet' : row.$2,
                          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.primaryDark),
                        ),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  StatusPill(
                    label: state.isGuestUser ? 'Guest mode' : 'Mobile ✓',
                    variant: state.isGuestUser
                        ? StatusPillVariant.warning
                        : StatusPillVariant.success,
                    icon: Icons.check_circle_outline,
                  ),
                  if (!state.isGuestUser)
                    const StatusPill(
                      label: 'Email ✓',
                      variant: StatusPillVariant.success,
                      icon: Icons.check_circle_outline,
                    ),
                ],
              ),
            ],
          ),
        ),

        const SizedBox(height: 18),
        _ProfileGroup(
          title: 'Account & Medical Info',
          items: [
            _ProfileNavItem(
              icon: Icons.person_outline,
              label: 'Edit Profile',
              subtitle: state.userEmail,
              onTap: () => state.navigateTo(AppScreen.editProfile),
            ),
            _ProfileNavItem(
              icon: Icons.people_outline,
              label: 'Saved Patients',
              subtitle: '${state.savedPatients.length} patient profiles saved',
              onTap: () => state.navigateTo(AppScreen.savedPatients),
            ),
            _ProfileNavItem(
              icon: Icons.location_on_outlined,
              label: 'Saved Places',
              subtitle: '${state.savedLocations.length} pickup & hospital locations',
              onTap: () => state.navigateTo(AppScreen.savedLocations),
            ),
            _ProfileNavItem(
              icon: Icons.contact_phone_outlined,
              label: 'Emergency Contacts',
              subtitle: '${state.emergencyContacts.length} family or doctor contacts',
              onTap: () => state.navigateTo(AppScreen.emergencyContacts),
            ),
          ],
        ),

        const SizedBox(height: 16),
        _ProfileGroup(
          title: 'Billing & Insurance',
          items: [
            _ProfileNavItem(
              icon: Icons.receipt_long_outlined,
              label: 'Quotations Hub',
              subtitle: '${state.quotes.length} transport & care quotes',
              onTap: () => state.navigateTo(AppScreen.quotesList),
            ),
            _ProfileNavItem(
              icon: Icons.payments_outlined,
              label: 'Payment History & Refunds',
              subtitle: '${state.transactions.length} transactions',
              onTap: () => state.navigateTo(AppScreen.transactions),
            ),
            _ProfileNavItem(
              icon: Icons.description_outlined,
              label: 'GST Tax Invoices',
              subtitle: '${state.invoices.length} invoices ready for reimbursement',
              onTap: () => state.navigateTo(AppScreen.invoicesList),
            ),
            _ProfileNavItem(
              icon: Icons.health_and_safety_outlined,
              label: 'Insurance & Coverage Check',
              subtitle: 'Check policy transport reimbursement status',
              onTap: () => state.navigateTo(AppScreen.coverageCheck),
            ),
          ],
        ),

        const SizedBox(height: 16),
        _ProfileGroup(
          title: 'Preferences & Support',
          items: [
            _ProfileNavItem(
              icon: Icons.tune_outlined,
              label: 'App Preferences',
              subtitle: 'Language, High Contrast, Text Size, Reduce Motion',
              onTap: () => state.navigateTo(AppScreen.preferences),
            ),
            _ProfileNavItem(
              icon: Icons.help_outline,
              label: 'Help Center & Support Cases',
              subtitle: '${state.supportCases.length} support tickets & FAQs',
              onTap: () => state.navigateTo(AppScreen.helpCenter),
            ),
            _ProfileNavItem(
              icon: Icons.privacy_tip_outlined,
              label: 'Privacy Center & Legal',
              subtitle: 'DPDP Act rights, consent logs & account deletion',
              onTap: () => state.navigateTo(AppScreen.privacyCenter),
            ),
            _ProfileNavItem(
              icon: Icons.security_outlined,
              label: 'Security & Active Sessions',
              subtitle: 'Manage active devices and account sign-ins',
              onTap: () => state.navigateTo(AppScreen.securitySessions),
            ),
          ],
        ),

        const SizedBox(height: 20),
        SecondaryButton(
          label: 'Sign Out',
          textColor: AppColors.errorRed,
          leadingIcon: Icons.logout,
          onPressed: () => state.signOutToAuth(),
        ),
      ],
    );
  }
}

class _ProfileGroup extends StatelessWidget {
  final String title;
  final List<_ProfileNavItem> items;

  const _ProfileGroup({required this.title, required this.items});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4, bottom: 8),
          child: Text(
            title,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w800,
              color: AppColors.secondaryText,
            ),
          ),
        ),
        Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.cardBorder),
          ),
          child: Column(
            children: [
              for (int i = 0; i < items.length; i++) ...[
                InkWell(
                  onTap: items[i].onTap,
                  borderRadius: BorderRadius.vertical(
                    top: i == 0 ? const Radius.circular(20) : Radius.zero,
                    bottom: i == items.length - 1 ? const Radius.circular(20) : Radius.zero,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    child: Row(
                      children: [
                        Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            color: AppColors.backgroundLight,
                            borderRadius: BorderRadius.circular(11),
                          ),
                          child: Icon(items[i].icon, size: 19, color: AppColors.primaryTeal),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                items[i].label,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                              Text(
                                items[i].subtitle,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.secondaryText,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right, color: AppColors.mutedText, size: 20),
                      ],
                    ),
                  ),
                ),
                if (i < items.length - 1)
                  const Divider(height: 1, indent: 66, color: AppColors.cardBorder),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _ProfileNavItem {
  final IconData icon;
  final String label;
  final String subtitle;
  final VoidCallback onTap;

  const _ProfileNavItem({
    required this.icon,
    required this.label,
    required this.subtitle,
    required this.onTap,
  });
}
