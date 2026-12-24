# Ambulance First — Driver Module Product Requirements Document (Flutter + Dart)

**Version:** 3.0  
**Status:** Flutter/Dart implementation blueprint; backend schemas, contracts, and policies require verification  
**Target app:** Flutter mobile app (Dart), responsive where tablet/web support is required  
**Backend:** Existing canonical Ambulance First backend (source references Supabase/Postgres)  
**Audience:** Product, engineering, QA, Operations, safety, and security reviewers

---

## 1. Executive summary

The Driver module is an ambulance-trip execution workspace. It reads the canonical assignment/allocation and dispatch information created and owned by **Operations** (the merged Customer Care + Team Lead role), presents the permitted trip details, and supports explicitly authorized driver-response and trip-execution actions. It may support duty display/control, location, readiness reporting, contacts/SOS, profile, and history only under verified operational policy and backend authorization.

Operations owns ambulance/resource allocation, assignment creation, reassignment, and dispatch-readiness decisions. Driver reads allocation data; it is read-only. Driver never allocates, reassigns, selects/replaces resources, creates assignments, edits allocation, or decides dispatch readiness. A driver assignment-response contract is separate from allocation ownership and must be explicitly defined and verified. This PRD does not assume that acceptance/decline exists, is mandatory, or has any particular consequence.

Care providers (centres and independent doctors/nurses) are separate apps/roles, not ambulance drivers by default. Provider visits (including home/rehab visits) are not ambulance trip execution. Clinical notes stay with providers. Driver must not see care records except expressly approved minimum operational handover data for the specific ambulance trip. Provider notifications following verification/consent are not a Driver concern.

### 1A. Flutter implementation expectations
- Use Flutter widgets and Dart services/models, reusing existing project app shell, navigation, state-management, Supabase integration, and driver files.
- Keep async backend/GPS work out of `build()`; dispose streams/controllers/timers and check lifecycle/mounted state.
- Represent loading, empty, offline/stale, error, unauthorized, pending, and uncertain mutation outcomes.
- A foreground Flutter location stream is not guaranteed background GPS; use native Android support only if approved policy requires it, and verify on devices.

## 2. Product goals
1. Give drivers a clear, low-friction ambulance execution workflow suitable for time pressure.
2. Show only canonical assignments and operational data authorized for the signed-in driver.
3. Make Operations-owned allocation visible but immutable in Driver UI and backend authorization.
4. Support only separately verified assignment response and trip-execution actions; prevent duplicate/stale/conflicting transitions.
5. Make duty, readiness, location freshness, and failures explicit without implying dispatch approval.
6. Navigate to the correct pickup/destination using validated coordinates.
7. Provide real, truthful Operations escalation/SOS and quick-contact behavior.
8. Preserve server-backed trip history and audit trail.
9. Keep ambulance trips, provider visits, and provider clinical records separated.

## 3. Non-goals and hard boundaries
- Driver does not create bookings or assignments, allocate/reassign resources, select an ambulance/crew, edit canonical allocation/pairing, or decide dispatch readiness.
- Driver does not issue quotations, verify customer requests, or perform Operations workflows.
- Driver response is not presumed: do not invent acceptance/decline requirements, deadlines, penalties, or outcomes. Implement a response control only when a separate contract is approved and deployed.
- Driver does not make clinical diagnoses, read provider care records/clinical notes, or execute home/rehab provider visits.
- Driver does not edit customer-owned booking data outside an explicitly approved correction workflow.
- Driver does not use client-side state as proof of assignment response, trip completion, location publish, or SOS delivery.
- Driver does not access unrelated patient, provider, financial, or staff data.
- UI never allows a driver to choose resources or change Operations allocation, even offline.

## 4. Users and operating context

**Primary user:** authenticated, provisioned Driver with valid linked driver profile. Typical use is a mobile device in a moving ambulance; tablet/web responsiveness may be required. Network can fail, GPS permissions may be denied, and canonical state can change while the app is open.

Constraints include app resume/re-login, multiple devices, duplicate taps, stale allocation snapshots, unavailable map provider, incomplete readiness data, and device background restrictions. Driver must see freshness and last-sync times; stale cached data is a display-only snapshot, not permission to mutate.

## 5. Role responsibilities

### 5.1 Authentication and identity
- Authenticate through approved staff session; resolve `DRIVER` role from trusted authorization source.
- Require a valid linked driver record; distinguish Auth user, profile, driver, booking, and assignment IDs.
- Never trust client-supplied driver ID as authorization; handle expiry and sign-out safely.

### 5.2 Allocation and assignment view
- Read only canonical assignments/allocation authorized for this Driver.
- Show assigned vehicle/crew, dispatch-related status and relevant service details as permitted; all allocated resources are read-only.
- No create, assign, reassign, select, swap, or edit action; no global unassigned-job board.
- Do not conflate assignment visibility with a right to accept/decline. Optional response exists only under a distinct verified Driver-response contract.
- If assignment changed or disappeared, refresh and show authoritative state. Escalate exception to Operations; Driver does not reassign.

### 5.3 Assignment response (conditional)
If and only if explicitly specified and deployed, Driver may perform the allowed response action for their canonical assignment. UI must show the actual contract result and safely reconcile uncertain timeout. Do not infer the response policy from an `ASSIGNED` status or a sample RPC name. A decline or non-response never reallocates a resource through the Driver app; Operations decides the next action.

### 5.4 Duty and readiness
- View current persisted duty status and assigned ambulance/pairing.
- Change duty only if a verified authorized operation permits it; exact enum/transitions are unverified.
- Driver may complete approved driver-side checks/report readiness only when explicitly authorized. Operations alone determines dispatch readiness and whether allocated resources are eligible.
- Do not equate `AVAILABLE` and `ON_DUTY`; do not assume a checklist means dispatch-ready.
- Never permit a local checklist or cached value to modify allocation eligibility/decision.

### 5.5 Trip execution
- Display current canonical milestone and only verified next action.
- Navigate to pickup/destination according to confirmed trip phase and valid coordinates.
- Explicitly confirm pickup, onboard, arrival, handover/completion only when required by approved contract/policy; GPS proximity is not confirmation.
- Do not invent an event/state, skip required transition, or edit closed trip. Persisted history is server-backed.
- Service completion pertains to ambulance transport, not provider clinical service or home/rehab visit.

Source notes illustrate `ASSIGNED`, `DRIVER_ASSIGNED`, `PICKUP_STARTED`, `PATIENT_PICKED_UP`, `IN_TRANSIT`, `ARRIVED`, `SERVICE_COMPLETED`, and duty values such as `AVAILABLE`, `ON_DUTY`, `ON_TRIP`, `OFF_DUTY`, `LEAVE`. These are **unverified examples**; exact live state names and transitions must be checked.

### 5.6 Location and navigation
- Request/check location permissions/services; publish only under verified policy and contract.
- Track device fix separately from last successful backend publish; expose stale/accuracy/time state.
- Stop tracking at verified policy/auth boundaries; do not claim background tracking unless device tested.
- Validate origin/destination coordinates; distinguish route/fare, current GPS, and live ETA. No dummy coordinates or fabricated estimates.
- External navigation is convenience, not proof of location persistence.

### 5.7 Readiness/inventory
- Default to read-only equipment/vehicle readiness and allocation-relevant display.
- Driver may submit only explicitly authorized inspection/check fields that do not edit allocation or determine dispatch readiness.
- Do not invent regulatory checklist or schema fields; distinguish missing, unavailable, defective, and not inspected when supported.

### 5.8 Communication, exception, SOS
- Driver exceptions and SOS escalate to Operations by default unless a verified emergency-contact path identifies another recipient.
- Show approved contact details/action and actual success, pending, failure, or unknown status.
- No implied dispatch of help; safe fallback instructions must be approved. Provider notifications are outside Driver scope.

### 5.9 Profile and history
Show only permitted driver profile data and server-persisted own trip history. No provider visit or clinical record in Driver trip history; no editing completed trips.

## 6. Cross-role lifecycle

```mermaid
flowchart LR
  C[Customer submits ambulance request] --> O[Operations: verification, coordination and quotation]
  O --> U[Customer accepts applicable terms]
  U --> O2[Operations creates canonical allocation/assignment and decides dispatch readiness]
  O2 --> D[Driver reads assignment/allocation; allocation is read-only]
  D --> R{Separate verified response contract?}
  R -->|No| T[Only approved trip workflow when authorized]
  R -->|Yes| DR[Driver performs only contracted response]
  DR --> T
  T --> X[Pickup → transport → arrival → operational handover/completion]
  X --> H[Canonical history/status]
  D -. exception/SOS .-> O
  P[Care provider app and clinical records] -. separate workflow .-> P
```

Care-provider centre/doctor/nurse work is separate; do not add provider assignments, home/rehab visits, clinical notes, or post-verification notifications to the Driver flow.

## 7. Canonical data and transition rules

Use the deployed backend’s canonical assignment relationship; source mentions `booking_assignments` and booking-linked driver fields, so verify which is authoritative. Allocation is not duplicated client-side and is read-only to Driver. Any response contract is distinct. Backend validates authenticated driver, canonical assignment ownership, current state, permitted transition, required inputs, concurrency/idempotency, and audit trail. Client refreshes after mutation and never selects an arbitrary target status.

Trip status labels/transitions cited above are target-source examples, not guaranteed production enums. Duty enums, active-trip conflict behavior, location fields/cadence, inventory schema, and SOS outcomes also require verification.

## 8. Functional requirements

### Authentication
- `DR-AUTH-01`: trusted `DRIVER` role and valid driver link are required.
- `DR-AUTH-02`: screen/deep-link/API cannot bypass backend authorization.
- `DR-AUTH-03`: session expiry stops protected actions and location publishing until reauthentication.

### Assignment and allocation
- `DR-ASG-01`: show only authorized canonical assignments.
- `DR-ASG-02`: allocation, ambulance/crew selection, pairing, assignment creation/reassignment, and dispatch-readiness decision are read-only/not available in Driver app.
- `DR-ASG-03`: response action appears only if a distinct verified contract specifies it; no assumed accept/decline policy.
- `DR-ASG-04`: stale/conflicting assignment refreshes; timeout is reconciled before retry.
- `DR-ASG-05`: Driver decline/exception never performs reassignment or creates a second booking.

### Dashboard, duty, readiness
- `DR-DASH-01`: show persisted duty, canonical trip/assignment, location freshness, permitted next action, and approved readiness summaries.
- `DR-DUTY-01`: duty mutation only through verified authorized operation; show server result.
- `DR-READY-01`: driver-side reporting, if supported, cannot set dispatch-ready status or override Operations.

### Trip
- `DR-TRIP-01`: only verified next action for current canonical state is enabled.
- `DR-TRIP-02`: milestones persist and reload from backend.
- `DR-TRIP-03`: invalid, duplicate, stale, or out-of-order transitions are rejected/reconciled.
- `DR-TRIP-04`: pickup/arrival/handover acknowledgements use approved requirements.
- `DR-TRIP-05`: completed ambulance trip appears in history; no provider clinical service status is written.

### GPS/navigation
- `DR-GPS-01`: permission/service failures have cause-specific recovery.
- `DR-GPS-02`: stale location never appears live.
- `DR-GPS-03`: location tied to authenticated driver and trip only as contract requires.
- `DR-GPS-04`: cadence, retention, and shutdown obey verified policy.
- `DR-GPS-05`: map target requires valid coordinates and current origin.
- `DR-GPS-06`: Android background limitations are disclosed unless physically verified.

### Communication/privacy
- `DR-COMMS-01`: contacts use authorized, verified contact path; exception/SOS to Operations unless verified emergency path differs.
- `DR-COMMS-02`: report only confirmed SOS outcomes.
- `DR-PRIV-01`: no care records/clinical notes; only approved minimum ambulance handover data.

## 9. Data, privacy, reliability, and accessibility

Least privilege and backend RLS apply. Do not expose clinical notes, provider records, provider visits, financial details, or unrelated bookings. Avoid sensitive lock-screen previews, query strings, logs, analytics, and crash reports. Do not log tokens, full phone numbers, or precise coordinates unnecessarily. Follow approved location retention/visibility policy and clear protected cached data on authorization loss.

Offline mode may display timestamped cached canonical data as stale/read-only. No allocation editing is possible in any state. Do not queue and blindly replay trip, response, duty, SOS, or other high-impact mutations; reconcile online state first. Distinguish GPS failure, offline network, backend rejection, unknown timeout, and unauthorized state.

Usability: large clearly labelled trip action, strong current/next-state distinction, not color-only statuses, accessible focus/dialog semantics, keyboard navigation, large touch targets, readable contrast, responsive layouts, and plain-language high-pressure error messages.

## 10. QA, acceptance criteria, and release gates

Test model mapping and nullable fields; canonical ID separation; Driver-vs-Operations permissions; allocation immutability; optional response gating; transition guards; network timeout/reconciliation; location freshness; permission recovery; map coordinate validation; SOS false-success prevention; provider-record isolation; responsive and accessible states.

Release only when:
1. Role checks and RLS prevent cross-driver access and unauthorized provider-record access.
2. Driver cannot create/reassign assignments, edit/select allocation/resources, or decide dispatch readiness, including through backend write paths.
3. Any assignment response is supported by a separately approved verified contract; otherwise no response action is exposed.
4. Trip transitions match deployed state machine and persist with audit/history.
5. Offline/stale/timeout actions reconcile without false success or unsafe replay.
6. GPS permission/freshness/network/background behavior and shutdown are tested on target devices.
7. Navigation uses valid coordinates; unsupported ETA/map values are hidden.
8. Readiness writes, if any, are authorized and do not override Operations.
9. SOS/exception reaches Operations or a verified emergency contact path in safe end-to-end tests.
10. No production mock data and no provider clinical/home-care workflow appears in Driver app.
11. Cross-role views remain consistent with canonical booking/assignment state.
12. Backend schema, RLS/grants, signing, privacy, platform permission/store policy, and rollback are reviewed.

### Open decisions (must not be guessed)
- Exact deployed assignment/allocation relationship, statuses and APIs.
- Whether any Driver assignment-response action exists and its policy, consequences, and recipient.
- Duty enum and transition rules; location tracking and background policy.
- What driver-side inspection/readiness information, if any, is writable.
- Exact SOS/exception recipient and verified fallback path.
- Location fields, publishing cadence/freshness/retention; inventory ownership/schema.
- Whether arrival needs a separate operational handover acknowledgement.
