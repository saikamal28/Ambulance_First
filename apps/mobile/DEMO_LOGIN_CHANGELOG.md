# Demo login changes

- Replaced the debug driver-profile picker as the initial entry point with a branded email/password sign-in screen.
- Added email validation, required-password validation, password visibility toggle, and invalid-credential feedback.
- Added three local demo identities backed by the existing `DemoDriverSessions` fixtures.
- Added a Forgot Password dialog that clearly states email recovery is not connected.
- Preserved the existing `DriverState.selectDemoDriver` session setup and dashboard navigation.
- Kept the demo login behind `driverDemoLoginEnabled` (`kDebugMode` plus the opt-in compile-time flag); release/profile builds remain behind the real-authentication-required screen.
- No Supabase tables, credentials, or authentication services were changed.
