import 'package:flutter/material.dart';

import '../../auth/af_accounts.dart';
import '../../auth/customer_account_screen.dart';
import '../models/app_screen.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);

    return Scaffold(
      backgroundColor: AppColors.backgroundLight,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 28, 20, 32),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 56,
                    height: 56,
                    decoration: BoxDecoration(
                      color: AppColors.primaryTealLight,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: const Icon(
                      Icons.local_hospital_outlined,
                      color: AppColors.primaryTeal,
                      size: 30,
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Ambulance First',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ambulanceCrimson,
                      letterSpacing: 0.4,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Welcome back',
                    style: TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      color: AppColors.primaryDark,
                      letterSpacing: -0.5,
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Sign in to manage patient transport, verified home clinicians, and GST invoices.',
                    style: TextStyle(
                      fontSize: 14,
                      color: AppColors.secondaryText,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 24),
                  PrimaryButton(
                    label: 'Sign in or create account',
                    trailingIcon: Icons.arrow_forward,
                    onPressed: () async {
                      final account = await Navigator.of(context).push<AfAccount>(
                        MaterialPageRoute(builder: (_) => const CustomerAccountScreen(startWithSignIn: true)),
                      );
                      if (account == null) return;
                      state.adoptAccount(account);
                      state.setTab(MainTab.home);
                      state.showToast('Signed in successfully.');
                    },
                  ),
                  const SizedBox(height: 10),
                  SecondaryButton(
                    label: 'Continue as Guest',
                    onPressed: () {
                      state.signInAsGuest();
                      state.showToast('Continuing in Guest view.');
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
