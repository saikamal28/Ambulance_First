# Driver ProviderNotFoundException fix

## Cause
The unified role selector previously instantiated `AmbulanceFirstApp` directly.
The original Driver `main()` had created `MultiProvider`, but that `main()` is
not executed when a widget is imported and instantiated from another app.
Consequently `_DriverSessionGate` could not find `Provider<DriverState>`.

## Fix
- Added `DriverRoleApp`, a widget that wraps the Driver MaterialApp in its
  original `MultiProvider`.
- The unified role selector now opens `driver.DriverRoleApp()`.
- The Driver standalone `main()` also launches `DriverRoleApp()`.
- Provider's Riverpod `ProviderScope` remains isolated in `ProviderRoleApp`.

## After replacing the project
Run a full restart, not hot reload:
```bash
flutter clean
flutter pub get
flutter run
```

This addresses the reported missing DriverState provider scope. Flutter
compilation and browser/device testing still need to be run in the Flutter
development environment.
