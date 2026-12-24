import 'package:flutter/material.dart';
import '../auth/af_accounts.dart';
import 'main.dart' show AmbulanceFirstApp;

/// Hosts the Customer application inside the unified three-role application.
class CustomerRoleApp extends StatelessWidget {
  const CustomerRoleApp({
    super.key,
    this.startAuthenticated = false,
    this.startAsGuest = false,
    this.account,
  });

  final bool startAuthenticated;
  final bool startAsGuest;
  final AfAccount? account;

  @override
  Widget build(BuildContext context) =>
      AmbulanceFirstApp(
        startAuthenticated: startAuthenticated,
        startAsGuest: startAsGuest,
        account: account,
      );
}
