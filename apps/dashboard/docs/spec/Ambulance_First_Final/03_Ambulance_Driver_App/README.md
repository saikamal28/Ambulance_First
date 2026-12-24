# Ambulance First — Driver Module Documentation (Flutter + Dart)

**Target:** Flutter application written in Dart, integrated with the existing Ambulance First backend (source materials reference Supabase/Postgres).  
**Purpose:** Implementation blueprint for the ambulance Driver role, retaining the supplied Flutter workflow, architecture, screens, location, duty/readiness, trip milestones, offline, security, testing, and deployment guidance.

## Contents
1. [`driver prd.md`](driver%20prd.md) — scope, responsibilities, workflows, requirements, failure cases, privacy, acceptance criteria, and open decisions.
2. [`include screens.md`](include%20screens.md) — screen/widget inventory, dialogs, overlays, empty/loading/error/offline states, and implementation notes.
3. [`sitemap.md`](sitemap.md) — Flutter navigation hierarchy, role boundaries, status-aware actions, and cross-role flows.
4. [`architecture.md`](architecture.md) — Flutter/Dart architecture, canonical-data access, GPS lifecycle, authorization, offline handling, testing, and release plan.

## Source alignment
Prepared from all five source documents in `Driver_Module_Documentation_Flutter` (`README.md`, `architecture.md`, `driver prd.md`, `include screens.md`, and `sitemap.md`). The source identifies these Flutter/Dart components for reuse where they exist:
- `lib/roles/driver/screens/driver_app.dart`
- `lib/features/driver/presentation/screens/driver_dashboard_screen.dart`
- `lib/features/driver/presentation/screens/driver_assignments_screen.dart`
- `lib/features/driver/presentation/screens/driver_active_trip_screen.dart`
- `lib/features/driver/presentation/screens/driver_trip_history_screen.dart`
- `lib/features/driver/presentation/screens/driver_profile_screen.dart`
- `lib/features/driver/presentation/widgets/driver_duty_switcher.dart`
- `lib/core/models/driver_models.dart`
- `lib/core/services/driver_location_service.dart` and `driver_navigation_service.dart`
- Driver GPS/navigation tests and Phase 15 driver-assignment notes.

This is a specification, not evidence that every named screen, field, status, RPC, service, or policy is currently deployed. Reuse the repository's established Flutter navigation, state management, data layer, and models; do not create parallel implementations without need.

## Non-negotiable role boundary
- **Operations** is the merged Customer Care + Team Lead operational role. Operations owns ambulance/resource allocation, assignment creation, reassignment, and dispatch-readiness decisions.
- Driver reads the canonical assignment, allocation, vehicle/crew pairing, and dispatch state. These allocation records and resource choices are **read-only** in the Driver app. Driver must not allocate, reassign, select, replace, or edit allocated resources, create assignments, or decide dispatch readiness.
- Any driver assignment response (for example acknowledge/accept/decline) is a **separate, optional driver-response contract**, not allocation ownership. Do not assume an acceptance/decline policy, response deadline, status transition, decline consequence, or backend operation; implement only after the contract is explicitly verified.
- Care providers (centres and independent doctors/nurses) are distinct apps/roles, not ambulance drivers by default. Home/rehabilitation visits are not ambulance-trip tasks. Clinical notes remain with providers; Driver receives no care record other than explicitly approved minimum operational handover data needed on a specific ambulance trip. Provider notification after verification/consent is outside Driver scope.
- Driver trip exceptions and SOS escalation go to Operations unless a verified emergency-contact path specifies a different recipient. Do not imply emergency services or another recipient were contacted without confirmation.

## Platform, backend, and trust boundaries
- This package specifies **Flutter UI and Dart services/models**, not React, JavaScript, JSX, or Vite.
- The existing backend and its canonical booking/assignment records remain authoritative; do not create a parallel booking/allocation database.
- Proposed backend names, statuses, tables, RPCs, columns, grants, Edge Functions, and RLS policies are unverified examples. Check the live project and written operational contract before integration.
- Never embed a Supabase service-role key in the app. Use configured public/anon credentials plus backend-enforced authorization.
- A foreground Flutter location stream does not guarantee GPS updates while backgrounded or terminated. Verify actual Android behavior; implement background tracking only if required, permitted, and tested on physical devices.

## Cross-role ambulance lifecycle
Customer submits a request → Operations verifies it and handles quotation/customer coordination → customer accepts the applicable terms → Operations creates the canonical allocation/assignment and determines dispatch readiness → Driver reads the assigned job and, only if a separately verified driver-response contract exists, responds → authorized trip execution (pickup, transport, arrival, operational handover/completion) → canonical status/history is visible to authorized roles. Operations—not Driver—owns allocation changes and reassignment. Care-provider workflows and their clinical records are separate.

## Recommended implementation sequence
1. Read all supplied source docs and audit the actual Flutter repository, deployed schema, RPC signatures, RLS/grants, authentication, and profile-to-driver mapping.
2. Record the canonical booking/assignment/allocation source and distinguish read-only allocation fields from any separately authorized Driver response/trip mutations.
3. Normalize typed Dart models and verify duty/trip states and transitions; label unverified values explicitly.
4. Confirm login, role guard, linked driver profile, duty/readiness display, and location permission/lifecycle behavior.
5. Implement dashboard and assignment read views; add driver-response controls only after a documented contract is verified.
6. Implement active-trip milestones, map/navigation, and location publishing using verified contracts.
7. Add approved driver-side readiness reporting, SOS/contact escalation, profile, and history without exposing provider clinical records.
8. Test role isolation, read-only allocation, trip conflicts, duplicate actions, offline recovery, lifecycle cleanup, and physical-device location behavior.
9. Validate signing, privacy, permissions, backend policies, and release configuration before deployment.
