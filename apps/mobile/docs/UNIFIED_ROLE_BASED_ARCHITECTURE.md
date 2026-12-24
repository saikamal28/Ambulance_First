# Unified Role-Based Application Architecture

## Request flow
```text
Unified Flutter Entry (lib/main.dart)
   |
   +-- Driver / Paramedic
   |      -> Existing Driver sign-in
   |      -> Driver home / assignments / active trip
   |      -> MapLibre + GPS + OSRM + WebSocket client
   |
   +-- Service Provider
          -> Existing Provider sign-in
          -> Provider home / appointments / profile
          -> Provider sub-roles: Doctor, Nurse, Lab, Attendant,
             Dietitian, Equipment, Rehab, Organization Staff
```

## What was merged
- Driver application source copied into `lib/driver_role/`.
- Provider application source copied into `lib/provider_role/`.
- Driver's Android/iOS/Web platform project retained as the base.
- Dependencies from both pubspec files merged.
- Provider's Riverpod state remains isolated using a ProviderScope wrapper.
- Driver's ChangeNotifier state remains isolated in its own app wrapper.
- Unified role selection added to the root `lib/main.dart`.
- Provider initial route changed from `/home` to `/auth-signin`.

## Production work still required
1. Implement one backend authentication endpoint.
2. Resolve user role from trusted server-side account data.
3. Issue access/refresh tokens and store them securely.
4. Route authenticated users based on server-issued role.
5. Enforce authorization in FastAPI and database policies.
6. Replace both demo login flows with the shared auth service.
7. Implement a logout action that clears credentials and returns to
   the unified role portal.
8. Verify package versions, native plugin configuration, permissions,
   app identifiers, and release signing.

## Important
The root role selector chooses which frontend to open. It does not
authenticate a person or secure API data. Authorization must be enforced
by the backend.
