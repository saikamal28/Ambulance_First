# Ambulance First – Unified Three-Role Flutter Application

This project combines the supplied Driver + Service Provider unified project
and the separately supplied Customer Flutter application into one Flutter
project and one role-selection entry screen.

## Roles
- **Customer**: supplied customer booking, transport, home-care, provider
  directory, rehabilitation, trip tracking, account, support and finance UI.
- **Driver / Paramedic**: supplied driver application, including assignments,
  trip workflow, GPS services and MapLibre map.
- **Service Provider**: supplied provider application and its existing
  provider workflows.

## Run
Use Flutter 3.47+ and Dart 3.13.5+.

```bash
flutter clean
flutter pub get
flutter run
```

## Project layout
```text
lib/
  main.dart                 # Unified three-role portal
  driver_role/              # Driver app
  provider_role/            # Service Provider app
  customer_role/            # Customer app
assets/                     # Shared root assets for Customer UI
```

## Role entry behavior
- Customer opens its supplied `/main` route.
- Driver opens the existing Driver sign-in flow.
- Service Provider opens the existing Provider sign-in flow.

**Source limitation:** the supplied Customer Flutter app does not contain a
dedicated login screen; its `main.dart` initializes the Customer state and
opens `/main`. Therefore, the unified portal routes Customer to that existing
main screen rather than inventing a login flow that was not in the source.

**Authentication limitation:** the role selector is frontend navigation,
not authentication. For production, implement one FastAPI authentication
endpoint, resolve the user's role from trusted server-side account data,
issue tokens, and enforce authorization on every API. Do not trust a role
selected only in Flutter.

## State isolation
- Driver retains its `provider` ChangeNotifier state container.
- Service Provider retains its Riverpod ProviderScope.
- Customer retains its own AppState and CustomerApp lifecycle.

## Asset note
The supplied Customer ZIP contains empty `assets/icons/outline/` and
`assets/icons/filled/` directories with no SVG files. Customer AppIcon now
falls back to a neutral placeholder instead of asserting when those optional
icon files are absent. Add the intended SVG icon assets to restore the
original icon artwork.

## Validation
ZIP integrity and required source-file presence were checked during assembly.
Flutter dependency resolution, static analysis, compilation and device
testing still need to be run in your Flutter environment.
