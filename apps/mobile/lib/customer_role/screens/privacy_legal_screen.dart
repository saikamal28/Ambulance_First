import 'package:flutter/material.dart';
import '../../auth/af_api.dart';
import '../../shared/account_privacy.dart';
import '../../shared/af_legal_links.dart';
import '../../shared/af_app_data.dart';
import '../models/app_screen.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class PrivacyCenterScreen extends StatefulWidget {
  const PrivacyCenterScreen({super.key});

  @override
  State<PrivacyCenterScreen> createState() => _PrivacyCenterScreenState();
}

class _PrivacyCenterScreenState extends State<PrivacyCenterScreen> {
  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Privacy Center & Legal',
          subtitle: 'DPDP Act 2023 Compliance',
          onBack: state.goBack,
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
                    color: AppColors.primaryTealLight,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.successBorder),
                  ),
                  child: const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Minimum Data Sharing Guarantee',
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      SizedBox(height: 6),
                      Text(
                        'Only essential patient name, age, locality, and mobility needs are shared with verified clinicians after your explicit consent.',
                        style: TextStyle(
                            fontSize: 12.5,
                            color: AppColors.secondaryText,
                            height: 1.4),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                PrimaryButton(
                  label: 'Export My Account Data (JSON)',
                  trailingIcon: Icons.download_outlined,
                  onPressed: () => showMyDataExport(context),
                ),
                const SizedBox(height: 12),
                SecondaryButton(
                  label: 'Read Privacy Policy',
                  leadingIcon: Icons.policy_outlined,
                  onPressed: () => openLegalPage(context, AfLegalPage.privacy),
                ),
                const SizedBox(height: 10),
                SecondaryButton(
                  label: 'Read Terms & Conditions',
                  leadingIcon: Icons.gavel_outlined,
                  onPressed: () => openLegalPage(context, AfLegalPage.terms),
                ),
                const SizedBox(height: 10),
                SecondaryButton(
                  label: 'Request Account Deletion',
                  textColor: AppColors.errorRed,
                  leadingIcon: Icons.delete_forever_outlined,
                  onPressed: () => state.navigateTo(AppScreen.accountDeletion),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class PrivacyPolicyScreen extends StatelessWidget {
  const PrivacyPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final sections = [
      (
        '1. Minimum Clinical & Dispatch Data Collected',
        'We collect your mobile number, pickup and destination localities, patient initials/name, age, and clinical mobility needs solely to coordinate transport and home care.'
      ),
      (
        '2. Explicit Provider Consent (DPDP Act 2023)',
        'When coordinating home clinicians or verified rehabilitation centres, no clinical summary is shared until you review the data scope and grant consent.'
      ),
      (
        '3. Payment Tokenization & GST Compliance',
        'Post-trip payments are processed through PCI-DSS compliant gateways. GST invoices are retained as mandated under Indian tax regulations.'
      ),
      (
        '4. Data Principal Rights & Grievance Officer',
        'You may request access, correction, JSON export, or account deletion at any time. Contact Grievance Officer Adv. Sandeep Ramanujam at grievance@ambulancefirst.in.'
      ),
    ];

    return Column(
      children: [
        SimpleScreenHeader(
            title: 'Privacy Policy',
            subtitle: 'Updated Oct 2026',
            onBack: state.goBack),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.cardBorder),
              ),
              child: Column(
                children: [
                  for (int i = 0; i < sections.length; i++) ...[
                    ExpansionTile(
                      initiallyExpanded: i == 0,
                      title: Text(
                        sections[i].$1,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                      children: [
                        Text(
                          sections[i].$2,
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.secondaryText,
                            height: 1.45,
                          ),
                        ),
                      ],
                    ),
                    if (i < sections.length - 1)
                      const Divider(height: 1, color: AppColors.cardBorder),
                  ],
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class TermsConditionsScreen extends StatelessWidget {
  const TermsConditionsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final sections = [
      (
        '1. Scope of Medical Transport & 112 Guidance',
        'Ambulance First coordinates verified road ambulances and scheduled transfers. For acute cardiac arrest or critical trauma, dial 112 National Emergency Services immediately.'
      ),
      (
        '2. Post-Trip Settlement & Cancellation',
        'Operations quotes define transparent pricing prior to dispatch. Payment is settled after handover completion. Cancellations after dispatch require calling Operations Desk.'
      ),
      (
        '3. Independent Clinicians & Partner Centres',
        'Rehabilitation partner programmes and home nurse visits follow verified licensing standards; partner centres coordinate clinic fees directly with families.'
      ),
    ];

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Terms & Conditions',
          subtitle: 'Effective Oct 2026',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.cardBorder),
              ),
              child: Column(
                children: [
                  for (int i = 0; i < sections.length; i++) ...[
                    ExpansionTile(
                      initiallyExpanded: i == 0,
                      title: Text(
                        sections[i].$1,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                      children: [
                        Text(
                          sections[i].$2,
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.secondaryText,
                            height: 1.45,
                          ),
                        ),
                      ],
                    ),
                    if (i < sections.length - 1)
                      const Divider(height: 1, color: AppColors.cardBorder),
                  ],
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class AccountDeletionScreen extends StatefulWidget {
  const AccountDeletionScreen({super.key});

  @override
  State<AccountDeletionScreen> createState() => _AccountDeletionScreenState();
}

class _AccountDeletionScreenState extends State<AccountDeletionScreen> {
  final _passwordCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();
  bool _submitted = false;
  bool _busy = false;
  String _result = '';

  Future<void> _submit(AppState state) async {
    if (_passwordCtrl.text.isEmpty || _confirmCtrl.text.trim().toUpperCase() != 'DELETE') {
      state.showToast('Please enter your password and type DELETE to confirm.');
      return;
    }
    setState(() => _busy = true);
    try {
      final res = await AfAppData.deleteAccount(_passwordCtrl.text);
      if (!mounted) return;
      setState(() {
        _submitted = true;
        _result = (res['message'] ?? '').toString();
      });
    } on AfApiException catch (e) {
      state.showToast(e.message);
    } catch (_) {
      state.showToast('Could not reach the server. Please try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _passwordCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Delete Account',
          subtitle: 'DPDP Erasure Request',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: _submitted
                ? Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Done',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _result,
                          style: TextStyle(
                            fontSize: 13.5,
                            color: AppColors.secondaryText,
                            height: 1.45,
                          ),
                        ),
                        const SizedBox(height: 16),
                        PrimaryButton(
                          label: 'Return to Sign In',
                          onPressed: () => state.signOutToAuth(),
                        ),
                      ],
                    ),
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AppColors.surfaceSlate,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: const Text(
                          'Take your time. Deleting your account removes saved patients, saved locations, and consent records. Statutory GST invoices are retained only where required by law.',
                          style: TextStyle(
                            fontSize: 13,
                            color: AppColors.secondaryText,
                            height: 1.45,
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextField(
                        key: const Key('delete-password'),
                        controller: _passwordCtrl,
                        obscureText: true,
                        decoration: const InputDecoration(
                          labelText: 'Your password',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _confirmCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Type DELETE to confirm',
                        ),
                      ),
                      const SizedBox(height: 18),
                      PrimaryButton(
                        label: _busy ? 'Deleting...' : 'Confirm Permanent Account Deletion',
                        backgroundColor: AppColors.errorRed,
                        onPressed: _busy ? null : () => _submit(state),
                      ),
                    ],
                  ),
          ),
        ),
      ],
    );
  }
}
