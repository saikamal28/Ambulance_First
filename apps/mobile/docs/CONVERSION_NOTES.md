# React/TypeScript to Flutter/Dart conversion notes

The original archive contained a React + TypeScript application in `src/` and a partial Flutter implementation in `flutter/`. This deliverable promotes the Flutter implementation to the project root and excludes the React app so the project folder follows a conventional Flutter/Dart structure.

## Ported prototype areas

- Dashboard and duty-state presentation
- Assignment list
- Active trip progression and route presentation
- Clinical handover form
- Driver profile and fleet rating widgets
- Device location readiness check
- Vehicle readiness checklist
- Help/support guidance
- Trip history disconnected state

## Not automatically portable

React hooks, DOM components, CSS, browser geolocation, Google Maps web widgets, and browser PWA behaviors cannot be copied directly into Dart. They must be implemented using Flutter widgets and platform plugins. The included Dart code uses `geolocator`, `maplibre`, `flutter_tts`, `provider`, and `url_launcher` where appropriate. The active-trip map uses MapLibre with an OpenFreeMap Liberty style and OSRM route geometry.

## Backend integration checklist

1. Resolve the actual Supabase project schema and role/session contract.
2. Implement sign-in and restore session; verify the trusted `DRIVER` role before showing protected data.
3. Fetch driver profile and assignments by authenticated driver ID, using RLS and approved RPCs.
4. Accept/decline assignments with server-side state checks and duplicate-submit protection.
5. Persist trip milestones and clinical handover only after server confirmation.
6. Implement foreground/background location publishing with permission, freshness, network and retry states.
7. Connect SOS to an approved backend workflow and verify delivery; never show success before server confirmation.
8. Replace prototype inventory checks with the organization-approved checklist and persistence contract.
9. Add integration tests and test offline, permission-denied, session-expired and stale-assignment cases.
