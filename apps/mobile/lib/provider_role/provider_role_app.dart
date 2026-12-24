import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/af_accounts.dart';
import '../shared/af_bus.dart';
import 'app/app_router.dart';
import 'domain/models.dart';
import 'state/app_state.dart';

/// Provider role application. Its Riverpod container remains isolated
/// from the Driver module's ChangeNotifierProvider container.
///
/// When [account] is given (shared sign-in), the app opens as that provider's
/// sub-role (doctor, nurse, rehab centre, ...) and receives live Home Care and
/// Rehabilitation requests from the shared booking bus.
class ProviderRoleApp extends StatelessWidget {
  const ProviderRoleApp({super.key, this.account});

  final AfAccount? account;

  static ProviderRole roleFor(String? providerRole) => ProviderRole.values.firstWhere(
        (r) => r.name == providerRole,
        orElse: () => ProviderRole.doctor,
      );

  @override
  Widget build(BuildContext context) {
    final account = this.account;
    if (account == null) return const ProviderScope(child: AppRoot());
    return ProviderScope(
      overrides: [
        appStateProvider.overrideWith(
          (ref) => AppController(role: roleFor(account.providerRole), bus: AfBus.instance),
        ),
      ],
      child: const AppRoot(),
    );
  }
}
