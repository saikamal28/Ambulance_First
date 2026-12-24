# Ambulance First — Driver Module: Included Screens (Flutter + Dart)

**Purpose:** Proposed complete screen inventory for the Driver Flutter module. Names are target specifications aligned with supplied Flutter/Dart source; reuse existing screens and verify all backend contracts before implementation. Source statuses, RPC names, fields, and policies are unverified until checked against the deployed project.

## Role and screen conventions
- Operations (merged Customer Care + Team Lead) owns ambulance allocation, assignment creation/reassignment, and dispatch-readiness decisions. Driver screens show canonical allocation/vehicle/crew assignment as **read-only**. No Driver resource picker, allocation edit, assignment creation/reassignment, or dispatch-ready control.
- A Driver assignment response (acknowledge/accept/decline) is a separate optional contract; do not assume it exists or invent choices, rules, or outcomes. Response controls are absent unless explicitly verified and approved.
- Care providers (centres and independent doctors/nurses) are separate apps/roles, not ambulance drivers by default. No home/rehab visits or provider clinical records in Driver screens. Clinical notes remain with providers. Only expressly approved minimum operational handover details for a specific ambulance trip may appear. Provider notification after verification/consent is not a Driver screen or task.
- Driver exceptions/SOS escalate to Operations unless a verified emergency-contact path specifies otherwise.
- Every protected page requires valid session and trusted `DRIVER` role; RLS/backend authorization remains the security boundary. Every data screen needs loading, refreshing, empty, offline/stale, error, session-expired/unauthorized states as applicable. No mock bookings, fake coordinates/ETA, or fabricated SOS success.

## Flutter implementation mapping
The source identifies these files for reuse where present:
- `lib/roles/driver/screens/driver_app.dart` — entry, session/role validation, bootstrap.
- `lib/features/driver/presentation/screens/driver_dashboard_screen.dart` — dashboard/duty/readiness overview.
- `lib/features/driver/presentation/screens/driver_assignments_screen.dart` — authorized assignment list/details.
- `lib/features/driver/presentation/screens/driver_active_trip_screen.dart` — trip progress/navigation/telemetry.
- `lib/features/driver/presentation/screens/driver_trip_history_screen.dart` — persisted history.
- `lib/features/driver/presentation/screens/driver_profile_screen.dart` — profile.
- `lib/features/driver/presentation/widgets/driver_duty_switcher.dart` — duty control if contract permits.
- `lib/core/services/driver_location_service.dart`, `driver_navigation_service.dart`, and `lib/core/models/driver_models.dart`.

Implement as Flutter/Dart widgets following project state management; do not duplicate source screens merely to match names.

## 1. Access and application shell

### DR-S01 — Staff sign-in / session restore
**Purpose:** Authenticate staff and restore approved session. **Elements:** supported credentials, submit/loading, safe invalid-credential and recovery states. **Rules:** no public self-registration/self-assigned role; resolve trusted role before redirect; avoid account enumeration.

### DR-S02 — Access denied / driver profile unavailable
**Purpose:** Handle non-driver account or missing/inactive linked driver record. **Elements:** plain-language explanation, sign-out, approved support path. **Rules:** no protected data leakage; do not auto-create driver profile.

### DR-S03 — Driver application shell
**Navigation:** logical `/driver/*` family. **Elements:** identity, duty badge, active trip indicator, location freshness, last refresh, supported contact/help, sign-out. **Rules:** shell navigation is not authorization; session expiry stops protected actions and publishing.

### DR-S04 — Location and operational readiness gate (conditional)
**Purpose:** Check location permission/services/readiness only where approved policy requires it. **Elements:** permission, services, fix accuracy/time, network/publish state, retry/settings guidance. **States:** checking, ready, denied/permanently denied, service disabled, timeout, offline, backend failure. **Rules:** never fabricate fix or claim publish success; readiness gate cannot grant dispatch readiness.

## 2. Dashboard and duty

### DR-S05 — Driver dashboard
**Purpose:** Operational home. **Elements:** persisted duty state, read-only assigned ambulance/crew, active canonical trip, authorized assignment summary, next permitted action, location freshness, approved readiness summary, quick Operations contact/SOS where supported. **Rules:** canonical backend data only; no allocation or dispatch-readiness controls.

### DR-S06 — Duty status control (if authorized)
**Purpose:** Display/change duty status. **Elements:** persisted value, only contract-permitted choices, reason/confirmation when required, pending/failure/success. **Rules:** exact enum and transitions verified; do not equate `AVAILABLE`/`ON_DUTY`; no invented active-trip conflict rule.

### DR-S07 — Driver readiness/inspection report (conditional)
**Purpose:** Record approved driver-side checks only where a verified write contract exists. **Elements:** contracted checks/result/time/notes. **Rules:** do not invent a regulatory checklist or schema. Driver report does not decide dispatch readiness or resource eligibility; Operations retains those decisions. Allocation-related summary remains read-only.

## 3. Assignment queue and detail (read-only allocation)

### DR-S08 — Assignment inbox
**Navigation:** logical `/driver/assignments`. **Purpose:** List canonical assignments authorized for this driver. **Elements:** permitted filters/search, booking reference, service/pickup/destination summary, update age, canonical state, refresh. **States:** loading, empty, stale/offline, fetch failure, changed elsewhere. **Rules:** no global unassigned-job list; assigned resource data is read-only.

### DR-S09 — Assignment detail
**Navigation:** assignment/booking ID route as existing app supports. **Elements:** reference, minimum permitted patient/transport data, pickup/destination, time/service type, assigned ambulance/crew, required equipment/operational instructions, canonical assignment state. **Rules:** allocation/resource selection is display-only. Include no care record/clinical note. Response actions only if separately verified.

### DR-S10 — Driver response confirmation (conditional; contract required)
**Type:** Dialog. **Purpose:** Confirm only the response action defined by the explicit Driver-response contract. **Rules:** omit screen/action if no contract; do not assume acceptance/decline policy; server result required; disable duplicate submit; response cannot allocate/reassign.

### DR-S11 — Driver response reason (conditional; contract required)
**Type:** Dialog/page. **Elements:** only contract-approved response choices/reason fields. **Rules:** no invented decline categories, timing or consequence; never cancel canonical booking or claim reassignment. Operations decides follow-up.

### DR-S12 — Assignment/response result
**Type:** Conditional result. **Elements:** server-confirmed outcome, conflict/unknown state, refresh/reconcile. **Rules:** after timeout re-fetch canonical assignment before retry; never show assumed success.

## 4. Active trip and navigation

### DR-S13 — Active ambulance trip workspace
**Navigation:** logical `/driver/trips/:bookingId`. **Elements:** canonical trip stage, permitted next action, pickup/destination, assigned resources (read-only), authorized operational contact, minimum approved handover data if required, map/location, timeline, Operations escalation/SOS. **Rules:** never arbitrary status picker; no home/rehab/provider visit task or provider care record.

### DR-S14 — Pickup-leg navigation
**Type:** active-trip section or external map handoff. **Elements:** validated pickup, origin freshness, navigation action. **Rules:** only when supported by trip state; no placeholder coordinates or silent generic origin.

### DR-S15 — Pickup confirmation (conditional)
**Type:** Dialog. **Elements:** explicit pickup confirmation and approved operational fields. **Rules:** GPS proximity alone is insufficient; backend validates actor/state.

### DR-S16 — Patient-onboard confirmation (conditional)
**Type:** Section/dialog only if required by approved policy. **Rules:** use approved language only; no clinical/legal attestation invented.

### DR-S17 — Destination navigation
**Type:** active-trip section/map handoff. **Elements:** validated destination, location freshness, supported route/ETA. **Rules:** show only valid sourced values; planned estimate distinct from live telemetry.

### DR-S18 — Arrival confirmation (conditional)
**Type:** Dialog. **Rules:** backend validates trip; arrival is not automatic completion.

### DR-S19 — Operational handover/service completion (conditional)
**Elements:** approved transport completion/handover requirements only. **Rules:** no clinical note authoring; retry-safe server persistence; release/allocation changes remain Operations/backend policy, never client allocation edits.

### DR-S20 — Trip timeline
**Elements:** persisted milestones/timestamps and current state. **Rules:** read-only except explicit contracted trip actions.

### DR-S21 — Navigation unavailable / coordinate error
**Elements:** specific safe error, retry, permitted Operations contact. **Rules:** no misleading route with placeholder coordinates.

## 5. GPS, map, telemetry

### DR-S22 — Location status
**Elements:** permission, last fix, last successful publish, accuracy, freshness/tracking state. **Rules:** distinguish device fix from server publish; stale is not live.

### DR-S23 — Live map viewport
**Elements:** current location and canonical pickup/destination markers/route if available; last update. **Rules:** privacy-aware, no stale marker as live; allocated resource identity read-only.

### DR-S24 — Telemetry details
**Elements:** accuracy, last ping, supported speed/heading, network/publish status, valid ETA only. **Rules:** do not fake GPS/network/ETA.

### DR-S25 — Location permission recovery
**Elements:** cause-specific denied/restricted/off/timeout guidance and retry. **Rules:** respect OS semantics; do not loop prompts; do not claim background continuity without verification.

## 6. Equipment/readiness display

### DR-S26 — Ambulance/equipment readiness view
**Purpose:** Read approved vehicle/equipment status. **Elements:** supported status, quantity/condition/inspection time. **Rules:** display only; no resource selection or allocation edits. Any separately approved Driver inspection/report action belongs in DR-S07, not dispatch approval.

### DR-S27 — Driver-side inspection detail (conditional)
**Purpose:** Inspect/report a supported item if explicitly authorized. **Rules:** schema/required checks verified; cannot mark Operations dispatch-ready or override eligibility/allocation.

### DR-S28 — Inspection report result (conditional)
**Elements:** pending/saved/error and reload. **Rules:** report only persisted state; reconcile unknown timeout; never change canonical allocation.

## 7. Communication and emergency

### DR-S29 — Quick contact
**Elements:** approved recipient/role and authorized call/message action. **Rules:** Operations is the default exception/escalation recipient; use another emergency contact only if verified; do not expose unrelated numbers.

### DR-S30 — SOS initiation
**Elements:** approved emergency action with safe confirmation pattern and explicit recipient. **Rules:** verified route only; avoid dangerous delay; do not imply emergency services contacted without confirmation.

### DR-S31 — SOS outcome/fallback
**Elements:** confirmed/pending/failed/unknown outcome, approved retry/fallback. **Rules:** fallback path must be verified; Operations default absent a verified alternative.

### DR-S32 — Report ambulance-trip exception
**Navigation:** conditional trip exception view. **Examples:** breakdown, inaccessible pickup, patient absent, route obstruction. **Elements:** approved category/description, escalation result. **Rules:** route to Operations unless a verified emergency path applies; no invented status, cancellation, or reassignment.

## 8. Profile, history, notifications, help

### DR-S33 — Driver profile
**Elements:** permitted driver identity/contact/licence/experience/duty and read-only ambulance association. **Rules:** minimize sensitive fields; no allocation editing.

### DR-S34 — Ambulance trip history
**Elements:** server-backed completed/cancelled ambulance trips, supported filters, reference/milestones. **Rules:** no provider visits or clinical records; read-only.

### DR-S35 — Trip-history detail
**Elements:** permitted operational summary and persisted milestones. **Rules:** no editing completed trip; no clinical notes.

### DR-S36 — Notifications (only if real Driver notification source exists)
**Elements:** authorized operational/assignment event summary and open action. **Rules:** no provider notification-after-verification/consent flow; no lock-screen patient detail; no mock alerts.

### DR-S37 — Help and operational guidance
**Elements:** approved app/GPS guidance, Operations contact and verified emergency instructions. **Rules:** no unapproved medical or emergency advice.

### DR-S38 — Session expired / reauthentication
**Elements:** safe expiry message and sign-in. **Rules:** stop protected writes/location publishing, clear/revalidate authorization after login.

## 9. Global states and screen definition of done

Reusable states: loading/empty, offline banner and last sync, stale data, permission denied, assignment/trip conflict, pending/unknown mutation result, accessible confirmation, duty/trip/location badges, safe error boundary, responsive layout. Cached allocation remains read-only and cannot enable mutation while offline.

A screen is complete when role/access is defined, canonical data is read through approved repository contract, error/offline/session states are handled, no forbidden allocation/provider data action exists, mutations are authorized and duplicate-safe, no fake success is shown, and accessibility/responsive/conflicting-state tests pass.

## Flutter-specific lifecycle and accessibility
- Use existing Flutter navigation/state-management; accessible `Scaffold`, `SafeArea`, lists/forms, dialogs/sheets as appropriate.
- Dispose controllers/timers/streams/realtime/GPS subscriptions; check mounted/lifecycle after async work.
- Request location permission in context with reason/recovery; do not rely on a background widget for GPS.
- Use semantic labels, large touch targets, contrast, clear focus, and confirmations without unnecessary operational delay.
