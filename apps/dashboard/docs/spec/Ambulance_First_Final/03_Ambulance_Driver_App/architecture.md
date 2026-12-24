# Ambulance First — Driver Module Architecture (Flutter + Dart)

**Version:** 3.0  
**Target:** Flutter UI + Dart services/models; existing Ambulance First backend (source references Supabase/Postgres)  
**Status:** Target architecture. Verify live schema, backend contracts, policies, and Android location behavior before implementation. All statuses and operation names cited here are source-document examples, not verified production contracts.

---

## 1. Purpose and role boundaries

The Driver module is an ambulance-trip execution workspace. It reads canonical booking, assignment, allocation, vehicle/crew pairing, duty, and dispatch-readiness information authorized for the signed-in driver. Operations (merged Customer Care + Team Lead) owns verification/coordination, ambulance and resource allocation, assignment creation, reassignment, and dispatch-readiness decisions.

Driver must not create assignments, allocate or select resources, edit allocation data, reassign a job, or set dispatch readiness. Allocation and pairing data are read-only in Driver UI and API contracts. A distinct **driver-response contract** may permit acknowledgement, acceptance, decline, or another response, but it is not allocation ownership. Its existence, policy, allowed actions, consequences, timing, and status effects must be explicitly verified; do not invent them. Trip-execution milestones are also limited to explicitly authorized backend transitions.

Care providers (centres and independent doctors/nurses) are separate roles/apps and are not ambulance drivers by default. Do not include home/rehab visits in ambulance trip flows. Provider clinical notes remain in provider workflows. Driver may receive only expressly approved minimum operational handover data for the specific ambulance trip. Provider notification after verification and consent is not a Driver responsibility.

Driver exceptions and SOS escalation are directed to Operations unless a verified emergency-contact procedure says otherwise. Never claim that an alert was sent, received, or acted upon unless confirmed by the actual action result.

### Non-negotiable principles
1. **Backend is authoritative:** widgets/cache are not truth for assignment, allocation, duty, trip, dispatch readiness, or persisted location.
2. **Operations owns allocation:** Driver can read canonical allocation; never allocate, reassign, select, replace, or edit resources.
3. **Response is separate:** any assignment response exists only when an explicit verified driver-response contract allows it.
4. **Authorization is server-enforced:** UI guards never replace RLS, grants, and backend authorization.
5. **Canonical identity:** preserve the same booking/assignment references across roles; do not make shadow records.
6. **Explicit transitions and reconciliation:** mutations use verified contracts; after an uncertain result, fetch canonical state before retrying.
7. **No fabricated operations:** no mock assignments, coordinates, ETA, readiness, SOS success, or locally completed trips presented as persisted facts.
8. **Least privilege:** only trip-relevant operational and minimum patient data are exposed; no provider clinical records.
9. **Real platform lifecycle:** foreground GPS is not background tracking.

## 2. Proposed layered architecture

```mermaid
flowchart TB
  subgraph UI[Flutter Presentation]
    APP[DriverApp: auth and role gate]
    SCREENS[Dashboard, Assignments, Active Trip, History, Profile]
    WIDGETS[Duty, Assignment Card, Trip Stepper, Map, SOS, Readiness]
    STATE[Loading, Data, Empty, Offline/Stale, Error]
  end
  subgraph DOMAIN[Dart Domain]
    MODELS[Typed Driver, Assignment, Allocation, Trip, Location]
    RULES[Verified Trip and Duty Rules]
    USECASES[Read Canonical Assignment; Optional Response; Trip; Duty; Location]
  end
  subgraph DATA[Data and Platform]
    REPO[Driver Repository]
    API[Existing Auth / Database / RPC / Realtime]
    GPS[Existing Location Adapter]
    NAV[Driver Navigation Service]
    ANDROID[Android Lifecycle / Foreground Service if required]
  end
  APP --> SCREENS
  SCREENS --> WIDGETS
  SCREENS --> STATE
  STATE --> USECASES
  USECASES --> MODELS
  USECASES --> REPO
  REPO --> API
  USECASES --> GPS
  USECASES --> NAV
  GPS --> ANDROID
```

This is a separation-of-concerns target, not a claim that every component or operation exists. Follow the established repository pattern; do not add a competing state/navigation framework without a reason.

## 3. Flutter/Dart project layout

Reuse current files and conventions first. This is illustrative; do not duplicate working code.

```text
lib/
├── roles/driver/screens/driver_app.dart       # Entry, auth/role/profile bootstrap
├── features/driver/
│   ├── domain/
│   │   ├── entities/driver_profile.dart
│   │   ├── entities/driver_assignment.dart     # canonical, read-only allocation view
│   │   ├── entities/driver_trip.dart
│   │   ├── rules/trip_transition_rules.dart
│   │   └── usecases/
│   │       ├── load_assignments.dart
│   │       ├── respond_to_assignment.dart      # only if explicitly contracted
│   │       ├── advance_trip.dart               # verified trip actions only
│   │       ├── change_duty_status.dart
│   │       └── publish_driver_location.dart
│   ├── data/driver_repository.dart
│   └── presentation/
│       ├── screens/driver_dashboard_screen.dart
│       ├── screens/driver_assignments_screen.dart
│       ├── screens/driver_active_trip_screen.dart
│       ├── screens/driver_trip_history_screen.dart
│       ├── screens/driver_profile_screen.dart
│       └── widgets/driver_duty_switcher.dart
├── core/models/driver_models.dart
├── core/services/driver_location_service.dart
├── core/services/driver_navigation_service.dart
└── test/driver_gps_lifecycle_test.dart
    test/driver_navigation_service_test.dart
```

Optional inventory/readiness/location subviews should only be added when the underlying data and permission model are confirmed.

## 4. Authentication, profile resolution, authorization

### Bootstrap
1. Restore/create session using approved staff authentication.
2. Resolve trusted profile for the authenticated identity; require exact trusted `DRIVER` role.
3. Load the linked driver record through the canonical relationship (source mentions `drivers.profile_id`; verify).
4. Confirm driver record is operationally active if the backend defines that status.
5. Load only necessary profile fields, persisted duty state, canonical assignment/trip, and read-only allocation/pairing/readiness summaries.
6. Apply only verified operational/location gates before enabling a permitted action.

Keep Auth user ID, profile ID, driver ID, booking ID, and assignment ID distinct. Do not trust client-supplied driver IDs as authorization. Missing/inactive profile yields safe access/configuration guidance and sign-out/support; never create a driver record from the app.

RLS and backend functions must scope records to authenticated identity and canonical assignment. Driver must not gain mutation rights on allocation/vehicle/resource assignment fields, including through direct table writes or permissive client APIs. Deep links and hidden UI do not bypass server checks.

## 5. Domain data and workflow

### Canonical booking, assignment, and allocation
Booking is the service request; assignment/allocation records associate Operations-selected resources. Source references both `booking_assignments` and booking-linked driver fields; establish one authoritative relationship in the deployed project. Do not maintain competing sources. Driver reads canonical resource selection and assignment state. There is no Driver allocation-edit use case, resource picker, reassign command, or dispatch-readiness decision.

The Driver-facing projection should contain only trip-relevant pickup/destination, service type, permitted patient/transport detail, approved contact path, operational instructions, assigned vehicle/crew, and current canonical milestone. Clinical care notes, provider records, unrelated bookings, financial data, and provider-visit details are excluded. Any handover data must be explicitly approved, minimum, and tied to an ambulance trip.

### Assignment response contract
Source material mentions `driver_respond_to_assignment` and accept/decline UI, but neither names nor policies are verified. Treat response as optional until Operations/product/backend define: whether a response is required, valid response choices, timing, reasons, resulting state, timeout/idempotency behavior, and what Operations does next. The Driver client may invoke only the verified response operation for the currently authorized canonical assignment. Decline/exception never performs reassignment; Operations owns any reallocation.

### Duty and readiness
Source notes cite values such as `AVAILABLE`, `ON_TRIP`, `OFF_DUTY`, `LEAVE`, and `ON_DUTY`; verify enums and allowed transitions. Driver may view persisted duty and use a duty-status action only if authorized by a confirmed contract. Driver-side inspection/readiness reporting may be enabled only for explicitly permitted fields and workflow. Operations retains dispatch-readiness decision and resource eligibility authority. Never treat Driver checklist completion as dispatch approval.

### Trip milestones
Source documentation illustrates `ASSIGNED` → `DRIVER_ASSIGNED` → `PICKUP_STARTED` → `PATIENT_PICKED_UP` → `IN_TRANSIT` → `ARRIVED` → `SERVICE_COMPLETED`. These names and transitions are unverified examples. Map UI labels to deployed canonical states and expose only explicitly authorized next trip action. Pickup, onboard, arrival, handover/completion requirements are policy/backend decisions; no local free-form status mutation. No home/rehab provider visit state enters this ambulance trip state machine.

### Location and inventory
Source mentions `geo_lat`, `geo_lng`, `geo_speed_kmh`, `geo_heading`, `geo_last_ping`, and `driver_location_pings`; verify the authoritative current/history fields and write path. Do not write to multiple sources without contract. Inventory may belong to an ambulance, driver, or separate entity; read-only by default. Any Driver inspection/report update must be individually authorized and cannot edit allocation or override Operations' dispatch decision.

## 6. Repository and service responsibilities

### `DriverRepository`
- Load authenticated driver's linked profile, authorized assignments, canonical booking/trip state, read-only allocation/pairing summary, permitted history, and explicitly approved readiness fields.
- Map nullable database values to typed Dart models and normalize safe errors.
- Keep separate calls/interfaces for reads, verified Driver response, trip milestones, duty, and location publishing.
- Never use service-role key, bypass RLS, write allocation/resource selection, create/reassign assignments, or infer unverified API contracts.

### Response and trip use cases
- Driver response is unavailable unless explicit contract and authorization are verified. It must not create/reassign an assignment or modify allocation.
- Trip mutation submits only a verified next transition; pre-check locally for UX, rely on backend for authority, then refetch canonical state.
- Prevent duplicate in-flight requests; on timeout/unknown outcome fetch state before retry. Handle conflicts by reconciling, not by guessing.
- Preserve backend audit/history behavior and do not claim a result not returned by server.

### `DriverLocationService`
- Check permission, device location services, fix accuracy/time; manage stream lifecycle/cancellation.
- Publish only through verified contract/cadence and track device fix separately from last successful backend publish.
- Label stale/weak/unavailable location honestly and handle permission denial, GPS off, network loss, session expiry, and write failure.
- Stop at sign-out, authorization loss, or policy-defined off-duty/leave boundary. Continue after completion only if an approved policy permits.

### `DriverNavigationService`
- Validate coordinate ranges; reject null/placeholder locations and do not substitute a generic origin.
- Target pickup before confirmed pickup, destination during transport, subject to verified trip phase.
- Treat map handoff/route estimate, fare, current GPS, and live ETA as distinct; external navigation does not prove server location publication.

### SOS / exception escalation
Use the configured verified workflow; Operations is the default recipient for driver exception/SOS escalation unless a verified emergency contact path defines another. Distinguish pending, failed, unknown, and confirmed outcomes. Provide approved fallback guidance; never imply dispatch/help was contacted if action status is unknown.

## 7. State management, offline, and asynchronous UI

Use existing project state management. Data-driven views model loading, loaded, empty, refreshing, stale/offline, recoverable error, unauthorized/session-expired, mutation pending, and failed/unknown outcome.

- Never call backend or start GPS streams inside `build()`.
- Keep canonical allocation read-only in all UI states, including offline cache.
- Offline cache is a timestamped display snapshot only; it cannot enable assignment response or trip/duty mutations without an online verified authorization/contract. No queued high-impact mutation is replayed blindly.
- On reconnect, app resume, auth change, or realtime update, re-fetch/reconcile canonical records before enabling actions. Realtime is a freshness aid, not the sole authority.
- Cancel subscriptions, timers, controllers, and GPS streams in the owning lifecycle; check `mounted` after async work.
- Avoid optimistic high-impact status changes. If pending state is shown, restore/reconcile from backend on failure.
- Preserve safe unsent input only when it contains no unnecessary patient/clinical data.

## 8. Backend contracts and validation

Source notes mention operations such as `driver_respond_to_assignment`, `driver_advance_booking`, `publish_driver_location`, `set_driver_duty_status`, and adjacent `allocate_booking`. These are **unverified names**, not a deployment claim or permission grant. `allocate_booking` and every assignment creation/reassignment/allocation operation belong to Operations, not Driver.

Before integration, inspect deployed migrations/schema/functions; verify canonical assignment relationship, arguments/types/returns, grants, actor checks, RLS, status enums/transitions, idempotency/conflict handling, audit behavior, location write path/cadence/retention, duty/readiness policy, and SOS routing. Confirm no Driver write path can mutate allocation, select resources, or change dispatch readiness. Test separate Operations, Driver, Customer, provider, and Admin identities in non-production.

Conceptual Dart shape (illustrative only; omit response method if no verified contract):

```dart
abstract interface class DriverRepository {
  Future<DriverProfile> loadCurrentDriver();
  Future<List<DriverAssignment>> loadCanonicalAssignments(); // read-only allocation projection
  Future<DriverTrip?> loadActiveTrip();
  Future<List<DriverTrip>> loadTripHistory();
  // Add respondToAssignment only for a separately verified response contract.
  Future<DriverTrip> advanceTrip(String bookingId, TripMilestone milestone);
  Future<void> setDutyStatus(DriverDutyStatus status);
  Future<void> publishLocation(DriverLocationFix fix);
}
```

## 9. Authorization, allocation, pairing, consistency

- RLS limits Driver reads to own authorized records and relevant canonical trips.
- Backend verifies authenticated identity/profile-to-driver linkage; client IDs are not authorization.
- Driver cannot view another driver's assignment unless an explicitly approved scope allows it, and never writes allocation.
- Operations owns ambulance/resource assignment, primary pairing, reassignment, and dispatch readiness. The app displays server-returned assignments/pairing read-only.
- Active-trip conflict behavior is enforced by backend; do not invent response or duty policy.
- Driver trip actions never overwrite permanent pairing or allocation.
- Backend should atomically validate actor, current state, assigned driver, allowed transition, required trip inputs, and audit/history writes, then return canonical state.

## 10. GPS and Android deployment

Expected lifecycle: resolve authenticated driver and policy → check permission/services → get fresh fix with timestamp/accuracy → start only approved stream → publish at approved cadence → track last device fix and successful publish separately → mark stale on configured threshold → stop on policy/auth boundary. A visible Flutter screen does not guarantee updates in background/after process termination.

If background tracking is required, choose a maintained compatible Flutter implementation; request only justified permissions; implement Android foreground-service notification/lifecycle as applicable; handle battery and manufacturer restrictions; test minimized, locked, killed, revoked permission, GPS off, network loss, and expired session. Do not promise post-termination tracking until verified on physical devices and reviewed against platform/store policy. Operations monitoring must show stale state rather than an implied live location.

## 11. Navigation and route semantics

Validate pickup/destination coordinates and choose destination by verified trip phase. Source says route/fare calculation is backend-managed; verify. Planned distance, fare estimate, current GPS, and live ETA are separate. If map provider/API unavailable, give a clear fallback, never dummy coordinates. Opening external navigation is not evidence that location was persisted.

## 12. Security and privacy

- Only public/anon app key; no service-role secret in the binary.
- Least-privilege reads, RLS and backend authorization on all sensitive data/actions.
- No clinical notes/provider records. Expose only necessary ambulance-trip operational handover fields explicitly approved for Driver.
- Do not mix home/rehab provider visits into ambulance trips or Driver history.
- Avoid patient data in lock-screen notifications, logs, URLs, analytics, crash reports, and debug output; never log tokens, full phone numbers, or precise coordinates unnecessarily.
- Restrict/clear cached sensitive data when authorization ends and follow approved location visibility/retention.
- SOS/contact flows use approved routing and accurate delivery outcomes; audit sensitive actions where supported.
- Error messages must not leak SQL, secrets, identities, or protected record existence.

## 13. Error handling and resilience

Normalize session/role/profile errors; assignment no longer authorized or changed; response unsupported/contract error; stale/conflicting trip state; invalid transition; GPS permission/service/accuracy errors; network timeout; backend authorization/server error; readiness-report validation; and SOS pending/failed/unknown. After uncertain mutation, fetch canonical state before retry. Keep failure distinct from success.

## 14. Testing strategy

**Unit:** DTO/null mapping; role/model isolation; verified transition rules; read-only allocation invariant; location freshness/coordinates/target selection; retry/reconciliation; duty/readiness guard logic.

**Widget:** loading/empty/stale/offline/error/unauthorized; allocation has no edit/select/reassign controls; optional response UI appears only when enabled by verified contract; trip action gated by canonical state; permission recovery; SOS failure; accessibility and responsive layouts.

**Integration:** auth→trusted role→driver row; canonical assignment visibility; Driver RLS and denial of allocation writes; response only if deployed; milestone persistence/history; duty/location policies; reconnect reconciliation; history after new session; two-driver isolation; provider clinical records inaccessible to Driver.

**Device/E2E:** assigned ambulance trip from login through verified trip milestones; rapid duplicate actions and concurrent state changes; network loss during action; app background/lock/revoked permission/GPS off/battery optimization; real SOS/contact recipient; Operations and Customer views reflect canonical state; no provider/home-care visit in Driver flow.

Retain and extend source tests `driver_gps_lifecycle_test.dart` and `driver_navigation_service_test.dart` against actual configured behavior.

## 15. Definition of done and deployment

- Only authorized Driver identities can enter and read their allowed canonical records.
- Allocation, assignment creation/reassignment, resource selection, pairing, and dispatch-readiness decisions remain Operations-owned; Driver app exposes no edit/write path for them.
- Any Driver response action is covered by a separately approved, verified contract and is not treated as an allocation decision.
- Trip milestones follow verified states and persist; offline/stale states cannot masquerade as committed changes.
- Location permissions, freshness, publishing, cleanup, and background limitations are honestly handled and physically tested.
- Clinical/provider records stay separate; only approved minimum trip handover information is exposed.
- SOS/exception escalation reaches Operations or a verified emergency contact; outcomes are truthful.
- Automated tests and critical role-isolation/security checks pass.
- Before release, review production schema/RLS/grants, signing, environment configuration, Android permissions/background behavior, privacy/retention, store policy, monitoring, and rollback plan. No schema/API/status is considered verified merely because this document names it.
