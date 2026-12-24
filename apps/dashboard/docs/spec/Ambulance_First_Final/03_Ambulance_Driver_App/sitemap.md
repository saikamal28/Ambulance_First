# Ambulance First — Driver Module Sitemap (Flutter + Dart)

This is a logical navigation map, not a mandate for URL routes. Use the existing Flutter Navigator/router and typed arguments. Source statuses, schema, operations, and policies are proposals until verified against the deployed backend.

## 1. Navigation map

```text
DriverApp / SessionEntry
├── SignInOrSessionRestore
├── AccessDenied / DriverProfileUnavailable
└── DriverShell [authenticated + trusted DRIVER role]
    ├── /readiness-location [conditional permission/status gate]
    ├── /dashboard
    ├── /duty [only if duty-control contract exists]
    ├── /readiness-checklist [only approved driver-side reporting]
    ├── /assignments [canonical assignment list; allocation read-only]
    │   └── /:assignmentId [canonical assignment detail]
    │       └── /response [conditional: separate verified contract only]
    ├── /trips/:bookingId [active ambulance trip]
    │   ├── /timeline
    │   ├── /complete [conditional verified trip step]
    │   └── /exception [conditional, Operations escalation]
    ├── /location [optional status view]
    ├── /readiness [read-only vehicle/equipment status]
    ├── /profile
    ├── /history [ambulance trips only]
    │   └── /:bookingId
    ├── /notifications [only if real Driver notification source]
    ├── /help
    └── * [safe not found]
```

No route for Driver allocation editing, resource selection, assignment creation/reassignment, or dispatch-readiness decision. These remain Operations workflows. Provider centre/doctor/nurse apps and home/rehab visits are separate; no provider route or clinical record appears here.

## 2. Navigation model and guards

Primary destinations: Dashboard, Assignments, Active Trip (when present), Readiness (read-only/approved Driver checks), Trip History, Profile. Global actions: duty control if verified, location freshness, Operations contact/SOS when supported, help, sign-out.

- No valid session → staff sign-in.
- Role not `DRIVER` or linked driver record invalid → access/configuration screen without protected data.
- Location gate only when approved; it cannot imply dispatch readiness.
- Assignment list/detail shows canonical backend allocation read-only. Offline cache is stale display only.
- Driver response route/action exists only if a separate, verified assignment-response contract defines it; do not infer acceptance/decline from assignment visibility or status.
- Active trip opens from canonical server state; stale/changed state refreshes before action.
- Session expiry/auth loss stops mutations and location publishing.
- Deep links recheck identity, role, ownership, and state; patient details do not appear in URLs or lock-screen notifications.

## 3. Role and data access matrix

| Capability / data | Driver app | Operations (Customer Care + Team Lead) | Customer | Care providers (centres, doctors/nurses) | Admin |
|---|---|---|---|---|---|
| Verify request / customer coordination / quotation | No | Owns per workflow | Own request/response | No | Separate authorized administration |
| Ambulance/resource allocation, assignment creation, reassignment | No; canonical allocation read-only | **Owns** | No | No | Separate authorized fleet/admin functions |
| Dispatch-readiness decision | No; may see approved status | **Owns** | No | No | Separate authorized administration |
| Driver assignment response | Only if separately verified contract permits | Defines/monitors its operational workflow | No | No | Audited access only if authorized |
| Ambulance trip execution | Own authorized trip, contracted milestones | Operational oversight per policy | Customer-safe status only | Not a driver workflow | Audited administrative view |
| Driver location | Own status and authorized sharing | Operational location per policy | Customer-safe trip location if permitted | No default access | Authorized administrative access |
| Vehicle/equipment readiness | Read-only; optional contracted driver-side report | Uses authoritative data for dispatch decision | No | No | Fleet administration |
| Provider clinical notes/care records | **No**; only minimum approved trip handover data | Scoped operational information only if policy allows | Own customer data as appropriate | **Provider-owned** | Explicitly authorized audit only |
| Home/rehab provider visits | Not ambulance trips | Separate coordination if applicable | Own service context | Separate provider workflow | Separate authorized administration |
| Driver exception/SOS | Escalate to Operations unless verified emergency path differs | Default recipient/operational handling | Customer support flow separate | Not default recipient | Separate escalation if explicitly configured |
| Driver profile/history | Own permitted profile and ambulance-trip history | Scoped operational view | Own booking/status only | Provider's own workflow only | Audited administrative access |

Backend RLS, grants, and verified operation authorization enforce the matrix; route visibility does not.

## 4. Cross-role flows

### 4.1 Ambulance request to trip completion

```mermaid
flowchart LR
  C[Customer submits one canonical ambulance request] --> O[Operations verifies/co-ordinates and handles quotation]
  O --> U[Customer accepts applicable terms]
  U --> O2[Operations creates canonical assignment/allocation and decides dispatch readiness]
  O2 --> D[Driver reads canonical assignment and read-only resource allocation]
  D --> R{Separate verified Driver-response contract?}
  R -->|No| T[Proceed only according to authorized trip contract/state]
  R -->|Yes| DR[Driver performs only explicitly allowed response]
  DR --> T
  T --> M[Pickup → transport → arrival → approved handover/completion]
  M --> H[Canonical status/history]
  D -. exception/SOS .-> O
```

Driver response is not allocation; decline, if supported, does not reassign. Operations determines reassignment. Exact acceptance, duty, and dispatch policies are not assumed by this diagram.

### 4.2 Location lifecycle

```mermaid
flowchart TD
  A[Driver session restored] --> B[Check permission/services and verified tracking policy]
  B --> C{Valid current fix?}
  C -- No --> D[Show cause-specific recovery; no fabricated fix]
  D --> B
  C -- Yes --> E[Start only approved location stream]
  E --> F[Publish through verified backend contract]
  F --> G{Publish confirmed?}
  G -- No --> H[Show stale/error; reconcile safely]
  H --> F
  G -- Yes --> I[Update last-success timestamp]
  I --> J{Policy/auth still permits?}
  J -- Yes --> F
  J -- No --> K[Stop stream/publishing]
```

A foreground stream is not proof of background tracking; verify Android behavior on target devices.

### 4.3 Separate care-provider workflow

```mermaid
flowchart LR
  V[Verification/consent in Operations or customer workflow] --> P[Separate care-provider app/role]
  P --> C[Provider care records and clinical notes]
  T[Ambulance trip] --> H[Only expressly approved minimum operational handover data, if required]
```

Provider notification after verification/consent does not enter Driver workflow. A provider visit, including home/rehab care, must not appear as a Driver ambulance assignment or trip.

## 5. Status-aware Driver actions

Exact backend statuses and transitions must be verified. Source examples include `ASSIGNED`, `DRIVER_ASSIGNED`, `PICKUP_STARTED`, `PATIENT_PICKED_UP`, `IN_TRANSIT`, `ARRIVED`, `SERVICE_COMPLETED`, plus duty labels such as `AVAILABLE`, `ON_TRIP`, `OFF_DUTY`, and `LEAVE`.

| Canonical state/data | Driver UI behavior | Not permitted |
|---|---|---|
| Assignment/allocation visible | Read canonical assignment, allocated ambulance/crew and approved details | Create assignment, allocate/select/swap/reassign resources, edit allocation, set dispatch-ready |
| Response pending/available | Offer only the action defined in separately verified Driver-response contract; otherwise display state only | Assume accept/decline policy, invent deadline/reason, reassign on decline |
| `DRIVER_ASSIGNED` or equivalent | Offer only verified trip-start action if authorized | Modify resource pairing/allocation |
| Pickup leg | Navigate to validated pickup; explicit pickup action only if contracted | Treat GPS proximity as pickup confirmation |
| Patient picked up/onboard | Follow verified next trip milestone | Skip required confirmation or write clinical notes |
| In transit | Navigate to valid destination; confirm arrival only if authorized | Arbitrary status selection or unsupported clinical fields |
| Arrived | Show approved operational handover/completion step | Automatically treat arrival as completed |
| Completed | Read result/history; refresh canonical data | Mutate closed trip or release/change allocation in client |
| Duty off/leave or unknown/stale | Show persisted state; refresh and reconcile | Guess transition or enable response/trip action from stale cache |

## 6. Route and argument rules
- Use canonical typed IDs (`assignmentId`, `bookingId`); patient names are never identifiers. Re-fetch canonical record before mutations.
- Recheck current session, role, driver link, assignment ownership, and trip state on deep-link entry/app resume.
- Deny direct links to another driver's assignment via backend authorization.
- Do not expose patient/clinical data in query strings, device logs, or push previews.
- Navigate based on server-returned canonical state, not optimistic assumptions. Back navigation does not imply decline, cancellation, completion, or logout.
- Prevent duplicate active-trip pages where practical.

## 7. Error and offline routes/states
- Missing/expired session → safe reauthentication; protected actions/location stop.
- Missing driver profile or unauthorized role → safe support/access screen.
- Assignment changed/not authorized → refresh and return to canonical inbox; no reassignment control.
- Network unavailable → timestamped stale read-only view and retry; do not queue/replay high-impact actions blindly.
- Uncertain response/trip mutation → re-fetch canonical state before retry.
- Invalid/stale coordinates or unavailable map → clear safe fallback; never fake route.
- SOS outcome unknown/failure → honest status and verified fallback; Operations default escalation.
- Unknown protected route → safe not-found within authorized shell only.

## 8. Flutter navigation conventions
Use current project Navigator/router/state conventions; no second navigation system. Protected pages refresh/revalidate after resume/auth changes; typed route args are display hints, not authority. Location/GPS and backend subscriptions must be lifecycle-safe. Cached allocation stays read-only in all navigation and error states.
