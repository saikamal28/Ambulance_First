import 'package:flutter/material.dart';

import '../customer_role/state/app_state.dart';
import 'af_accounts.dart';
import 'customer_account_screen.dart';

/// Called just before a booking is sent. A signed-in customer passes straight through.
/// A guest (someone who started booking without an account) is asked to create one, or to
/// sign in, and the booking then goes out under that account. Returns false if they back out;
/// the request stays filled in so they can send it later.
Future<bool> ensureCustomerAccount(BuildContext context, AppState state) async {
  if (!state.isGuestUser) return true;
  final account = await Navigator.of(context).push<AfAccount>(
    MaterialPageRoute(
      builder: (_) => const CustomerAccountScreen(
        reason: 'Almost done. Create your account (or sign in) so we can send this request and keep you '
            'updated on the ambulance. Your details stay filled in.',
      ),
    ),
  );
  if (account == null) return false;
  state.adoptAccount(account);
  return true;
}
