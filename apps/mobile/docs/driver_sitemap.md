# Ambulance First — Driver Module Sitemap (Flutter + Dart)

## 1. Navigation map at a glance

This is a logical screen map, not a mandate to use URL screen/navigations. In Flutter, map these destinations to the existing Navigator/Screen/navigationr convention and pass typed IDs/arguments rather than unvalidated raw strings.

```text
DriverApp / SessionEntry
├── SignInOrSessionRestore
├── AccessDeniedScreen
└── DriverShell                                      [RequireAuth + RequireRole(DRIVER)]
    ├── /readiness                               [conditional gate]
    ├── /dashboard
    ├── /duty                                    [optional dedicated view]
    ├── /readiness-checklist                     [policy dependent]
    ├── /assignments
    │   ├── /:assignmentId                       [or canonical booking screen/navigation]
    │   └── /:assignmentId/decline               [optional]
    ├── /trips/:bookingId
    │   ├── /timeline
    │   ├── /complete                            [conditional]
    │   └── /exception                           [conditional; backend contract required]
    ├── /location                                [optional full view; dashboard panel may suffice]
    ├── /inventory
    ├── /profile
    ├── /history
    │   └── /:bookingId
    ├── /notifications                           [only if backed by real data]
    ├── /help
    └── *
```

The screen names are proposed. Align them with the existing Flutter app shell and navigation convention. Do not create a second navigation system or duplicate the current driver screens.

## 2. Navigation model

### Primary navigation
1. Dashboard
2. Assignments
3. Active Trip (shown when an active trip exists)
4. Inventory / Readiness
5. Trip History
6. Profile

### Secondary/global actions
- Duty status control.
- Location readiness/freshness indicator.
- Quick contact and SOS when the relevant operational context exists.
- Notifications only if a persisted notification service exists.
- Help and sign-out.

### State-aware navigation
- If no valid session: screen/navigation to `/staff/sign-in`.
- If authenticated role is not `DRIVER`: screen/navigation to `/staff/access-denied`.
- If driver profile is missing or invalid: block operations and show support guidance.
- If location readiness is required and not satisfied: screen/navigation to `/driver/readiness`; allow only approved recovery actions.
- If a trip is active: dashboard and shell link to the active trip.
- If no assignment exists: show an empty assignment state, not fabricated jobs.
- If the assignment changed elsewhere: refresh and reconcile before enabling actions.
- If session expires: stop protected mutations/location publishing and reauthenticate.

## 3. Role and screen/navigation access matrix

| Screen/navigation/group | DRIVER | Customer | Customer Care | Team Lead | Admin |
|---|---:|---:|---:|---:|---:|
| Sign-in | Yes | Shared policy | Shared policy | Shared policy | Shared policy |
| Driver dashboard | Yes | No | No | No | Only through separate authorized admin views |
| Driver assignments | Own/authorized only | No | No | No; Team Lead has its own allocation view | No direct driver impersonation |
| Active trip | Assigned/authorized trip only | Customer-safe view only | Operational view per policy | Monitoring view per policy | Administrative view per policy |
| Driver location status | Own status | Customer-safe trip location if permitted | Authorized operational location | Authorized operational location | Authorized administrative location |
| Driver inventory | Assigned/authorized data only | No | No | Readiness/allocation-relevant fields per policy | Fleet administration per policy |
| Driver profile | Own permitted profile | No | No | Operational fields per policy | Admin fields per policy |
| Driver trip history | Own authorized history | Own customer bookings only | Scoped workflow history | Scoped operations history | Audited admin access |
| SOS/contact | Configured operational actions | Customer-specific support flow | Customer Care workflow | Team Lead escalation workflow | Admin workflow if explicitly authorized |

The table describes intended boundaries. Backend RLS, RPC authorization, and policy—not screen/navigation visibility—must enforce them.

## 4. Main workflow diagrams

### 4.1 Assignment to completion

```mermaid
flowchart TD
    A[Team Lead allocates after customer accepts quote] --> B[Assignment visible to assigned driver]
    B --> C[Driver reviews details]
    C --> D{Accept?}
    D -- No --> E[Persist decline]
    E --> F[Team Lead authorized reassignment]
    D -- Yes --> G[Server validates assignment and pairing]
    G --> H[DRIVER_ASSIGNED]
    H --> I[PICKUP_STARTED]
    I --> J[PATIENT_PICKED_UP]
    J --> K[IN_TRANSIT]
    K --> L[ARRIVED]
    L --> M[SERVICE_COMPLETED]
    M --> N[History updated; active resources released]
```

### 4.2 Location readiness and publishing

```mermaid
flowchart TD
    A[Driver session restored] --> B[Check location permission/services]
    B --> C{Valid current fix?}
    C -- No --> D[Show cause-specific recovery]
    D --> B
    C -- Yes --> E[Start permitted tracking]
    E --> F[Publish through verified backend contract]
    F --> G{Publish confirmed?}
    G -- No --> H[Show stale/error state; retry safely]
    H --> F
    G -- Yes --> I[Update last-published timestamp]
    I --> J{Duty/trip policy still allows tracking?}
    J -- Yes --> F
    J -- No --> K[Stop stream and publishing]
```

### 4.3 Cross-module lifecycle

```mermaid
flowchart LR
    C[Customer submits one canonical booking] --> CC[Customer Care verifies]
    CC --> TL[Team Lead prepares quote]
    TL --> CU[Customer accepts/rejects]
    CU -->|Accepted| AL[Team Lead allocates eligible resources]
    AL --> D[Driver accepts/declines assignment]
    D -->|Accepts| TR[Pickup → onboard → transit → arrival → completion]
    D -->|Declines| RA[Authorized reassignment]
    RA --> AL
    TR --> H[Persisted history and customer-safe status]
```

## 5. Status-aware actions

| Persisted state | Driver action allowed in UI | Not allowed |
|---|---|---|
| `ASSIGNED` | Review and accept/decline, if supported | Start trip before acceptance |
| `DRIVER_ASSIGNED` | Start pickup if authorized | Accept another conflicting assignment |
| `PICKUP_STARTED` | Navigate to pickup; confirm pickup | Confirm transit before required pickup |
| `PATIENT_PICKED_UP` | Confirm patient onboard if required; start transit | Mark completed directly |
| `IN_TRANSIT` | Navigate to destination; confirm arrival | Revert to pickup without authorized exception |
| `ARRIVED` | Complete required handover and service | Treat arrival as completion automatically |
| `SERVICE_COMPLETED` | View result/history; remain on duty if allowed | Continue mutating the closed trip |
| `OFF_DUTY` / `LEAVE` | View allowed profile/history; change status through permitted flow | Accept/start new assignments |
| Unknown/stale state | Refresh and reconcile | Guess the next action |

Exact statuses must be reconciled with the deployed schema before implementation.

## 6. URL and navigation rules
- Use canonical IDs in screen/navigation parameters; never use patient names as identifiers.
- Deep links must repeat auth, role, assignment ownership, and state checks.
- A direct link to another driver's booking must be denied by the backend.
- Screen/navigation guards improve UX but do not replace RLS/RPC authorization.
- Avoid exposing sensitive booking information in query strings or device logs.
- After mutation, navigate based on the server-returned state, not a hard-coded optimistic assumption.

## 7. Unknown screen/navigations and error screen/navigations
- Unknown protected screen/navigation: show a safe not-found screen within the driver shell only if authorized.
- Session expired: reauthenticate and reload current state.
- Access denied: do not leak whether a booking or driver exists.
- Assignment not found/no longer assigned: show safe message and return to refreshed assignment list.
- Backend unavailable: show retry and last successful sync; do not fall back to fake data.


## 8. Flutter navigation and argument conventions
- Prefer typed route arguments such as `assignmentId`, `bookingId`, and a typed `DriverBooking` only when it is a non-authoritative display snapshot. Re-fetch the canonical record before mutations.
- A protected screen must re-check the current session/role/profile after app resume or auth changes.
- If an active trip exists, make it immediately reachable from the shell and preserve the booking ID across navigation.
- Prevent duplicate active-trip pages for the same booking when possible.
- Back navigation must not imply cancellation, decline, trip completion, or logout.
- Deep links/notifications, if supported, must resolve through authorization checks and must not expose booking/patient details on the lock screen.
