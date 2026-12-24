# Three-role unification notes

## Unified flow
```text
lib/main.dart
  |
  +-- Customer
  |     -> CustomerRoleApp
  |     -> CustomerApp(state: AppState(...), initialRoute: /main)
  |
  +-- Driver / Paramedic
  |     -> DriverRoleApp
  |     -> Driver MultiProvider / DriverState
  |
  +-- Service Provider
        -> ProviderRoleApp
        -> Riverpod ProviderScope / existing sign-in route
```

## Source files
- Existing unified project supplied as `Ambulance_First_Unified_Role_Based_App_FIXED (2).zip`.
- Customer project supplied as `customer.zip`.

## Customer initialization
The Customer source `lib/main.dart` loaded Catalog, set AppIcon mapping,
created AppState with SharedSimulatorRepository, called refreshShared and
launched CustomerApp at `/main`. These initialization steps were moved into
`CustomerRoleApp` so Customer can be selected from the shared portal without
calling a second `main()`.

## Important limitations from the supplied Customer source
- No separate customer login screen is present; Customer opens `/main`.
- The Customer ZIP has no SVG files inside its icon folders. A safe neutral
  icon fallback is used to avoid a debug assertion.
- No production auth backend was supplied as part of this merge.

## After extracting
Run `flutter clean`, `flutter pub get`, `flutter analyze`, then `flutter run`.
Test all three role entry flows on Android and web. Review any plugin-specific
native setup required by the final target platforms.
