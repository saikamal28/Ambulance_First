// The signed-in account, as the API returned it (see AfAuthService).
// Role and subjectId always come from the server's verified token.

enum AfRole { customer, driver, provider, operator, supervisor, admin }

enum AfSurface { mobile, dashboard }

class AfAccount {
  const AfAccount({
    required this.email,
    required this.password,
    required this.surface,
    required this.role,
    required this.subjectId,
    required this.name,
    this.providerRole,
    this.phone,
    this.mustChangePassword = false,
  });

  final String email;
  final String password;
  final AfSurface surface;
  final AfRole role;

  /// The record this login acts as: customer id, driver id (AF-DRV-xxx),
  /// provider id or staff id.
  final String subjectId;
  final String name;

  /// Provider sub-role: doctor | nurse | lab | attendant | dietitian |
  /// equipment | rehab | orgStaff.
  final String? providerRole;
  final String? phone;

  /// Signed in with a one-time password an admin made: they must choose their own before using the app.
  final bool mustChangePassword;
}

class AfSignInResult {
  const AfSignInResult._(this.account, this.error);
  const AfSignInResult.ok(AfAccount account) : this._(account, null);
  const AfSignInResult.fail(String error) : this._(null, error);
  final AfAccount? account;
  final String? error;
  bool get ok => account != null;
}
