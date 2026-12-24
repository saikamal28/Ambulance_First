# Ambulance First — Operations Module: Sitemap

**Route status:** Proposed React Router paths, pending repository and backend verification. **52 surfaces** are inventoried in `include screens.md`; some are dialogs, panels, or conditional states rather than standalone routes. Route names are not deployed API contracts.

## 1. Route tree

```text
/staff
├── /sign-in                                           [OPS-S01]
├── /access-denied                                     [OPS-S02]
└── /ops                                               [authenticated staff + verified Operations access]
    ├── /dashboard                                     [OPS-S03 shell + OPS-S04]
    ├── /intake                                        [OPS-S05; intake capability]
    ├── /contact-pending                               [OPS-S06; intake]
    ├── /verification-pending                          [OPS-S07; verify]
    ├── /ready-for-quote                               [OPS-S14; quote]
    ├── /quotes
    │   ├── /preparing                                 [OPS-S17]
    │   ├── /awaiting-customer                         [OPS-S21]
    │   ├── /accepted                                  [OPS-S22]
    │   └── /closed                                    [OPS-S23]
    ├── /allocation                                    [OPS-S25; allocate]
    ├── /active-trips                                  [OPS-S29]
    ├── /care                                          [provider_coord; only after data gates]
    │   ├── /requests                                  [OPS-S31]
    │   ├── /intake-routing                            [OPS-S32; non-clinical]
    │   ├── /offers                                    [OPS-S33–S35]
    │   ├── /scheduled                                 [OPS-S37]
    │   ├── /exceptions                                [OPS-S38]
    │   └── /settlements                               [OPS-S40; conditional/read-only]
    ├── /exceptions                                    [OPS-S41]
    ├── /bookings                                      [OPS-S44; scoped search]
    │   └── /:bookingId                                [OPS-S08]
    │       ├── /verify                                [OPS-S09]
    │       ├── /calls                                 [OPS-S10]
    │       ├── /verification-result                   [OPS-S11; dialog/route]
    │       ├── /ready                                  [OPS-S14–S16; internal stage transition]
    │       ├── /review                                 [OPS-S15]
    │       ├── /quote/new                              [OPS-S17–S18]
    │       ├── /quotes/:quoteId                        [OPS-S19]
    │       ├── /quotes/:quoteId/revise                 [OPS-S20; conditional]
    │       ├── /decision                               [OPS-S24]
    │       ├── /allocation                             [OPS-S26–S28; allocate]
    │       ├── /care/intake-routing                    [OPS-S32; non-clinical]
    │       ├── /care/provider                          [OPS-S33]
    │       ├── /care/offers/:offerId                   [OPS-S34–S35]
    │       ├── /care/schedule                          [OPS-S36]
    │       ├── /care/fee                               [OPS-S39; home service only]
    │       └── /timeline                               [OPS-S48]
    ├── /telephone-intake                               [OPS-S12; conditional]
    ├── /drafts                                        [OPS-S13; conditional]
    ├── /notifications                                 [OPS-S46]
    │   └── /:notificationId                           [OPS-S47]
    ├── /help                                          [OPS-S52; optional]
    ├── /search-results                                [OPS-S45; panel/route]
    ├── /not-found                                     [OPS-S49]
    └── *                                              [OPS-S50 error/offline host; OPS-S51 dialog host]
```

`OPS-S27` is an allocation confirmation dialog; `OPS-S30` a conditional telemetry panel; `OPS-S42` escalation dialog; `OPS-S43` cancellation/resolution dialog. `OPS-S44–S48` and `OPS-S50–S51` can be implemented as route sections, panels, dialogs, or global states as specified in the screen inventory. Route hosting does not authorize an action.

## 2. Navigation

Capability-aware primary navigation:

1. Dashboard.
2. Intake and verification: New intake, Contact pending, Verification pending.
3. Quotation: Ready for quotation, Preparing, Awaiting customer, Accepted / next action, Closed.
4. Allocation and trips: Allocation, Active trips.
5. Care coordination: Care requests, Offers, Scheduled visits, Provider exceptions.
6. Unified exceptions, scoped bookings/search, notifications.

Settlements are not a default write workflow. If exposed after Finance provides a contract, Operations visibility is read-only. Help is optional and must be Operations-reviewed. Preserve queue filters and pagination when opening and returning from a booking. Never put phone numbers, patient details, or clinical notes in URLs.

## 3. Route and capability access matrix

| Route family | Intended Operations capability | Boundary |
|---|---|---|
| Sign-in / access-denied | None | Safe errors; no protected data. |
| Dashboard, scoped bookings, notifications, timeline, active-trip view | Authenticated, authorized Operations read scope | Return only fields allowed by backend scope. |
| Intake/contact/telephone intake | `ops.intake` (proposed) | Telephone intake is hidden until atomic find-or-create is verified. |
| Verification and ready-for-quotation stage transition | `ops.verify` (proposed) | Backend validates all requirements; stage transition remains within this Operations app. |
| Quotes, review, quote decision monitoring | `ops.quote` (proposed) | Operations prepares/issues within policy; customer alone decides acceptance/rejection. |
| Ambulance allocation | `ops.allocate` (proposed) | Operations owns create/change/reassign through backend; Driver app reads only and cannot mutate allocation. |
| Provider coordination | `ops.provider_coord` (proposed) | No offer/notification until contact/verification and explicit recorded consent pass. Share minimum necessary fields. |
| Exceptions/escalations | Scoped capability/assignment (open contract) | Resolve only through supported, audited server actions. |
| Settlements | Read-only only if Finance contract grants it | Finance owns settlement writes; no presumed payout or timing. |
| Telemetry | Conditional permission and freshness contract | Hide unless approved; show stale/unavailable distinctly. |

Capability identifiers are proposed pending verification and approval. RLS and server-side RPC authorization—not route guards—are authoritative. The prior Customer Care and Team Lead roles may exist in the current backend; migration is not implied by this sitemap.

## 4. Core flows

### 4.1 Request → Operations contact and verification → internal ready-for-quotation

```mermaid
flowchart TD
  A[Customer submits request or authorized intake] --> B[Canonical request/booking persisted]
  B --> C[Operations intake queue]
  C --> D[Review priority and permitted request fields]
  D --> E[Record contact attempt with outcome]
  E --> F{Contact outcome}
  F -->|No answer / busy| G[Save call log; remain pending; follow approved policy]
  G --> E
  F -->|Cancellation requested| H[Use authorized cancellation workflow]
  F -->|Urgent / worsening concern| I[Use approved non-clinical escalation path]
  F -->|Reached| J[Confirm reported details and operational requirements]
  J --> K{All required category checks satisfied?}
  K -->|No / unknown| L[Remain verification-pending; record unresolved items]
  L --> E
  K -->|Yes| M[Submit verification; server validates and audits]
  M --> N{Canonical backend confirms verified?}
  N -->|No / conflict| O[Explain; refresh; do not show success]
  O --> D
  N -->|Transport| P[Internal Operations stage: ready for quotation]
  N -->|Home service / rehabilitation| Q[Require explicit recorded consent as well]
  Q --> R{Verification AND consent both confirmed?}
  R -->|No| S[No provider notification; resolve missing gate]
  R -->|Yes| T[Non-clinical Operations intake/routing]
```

“Verified” and “ready for quotation” are distinct proposed internal states/events if the backend models them separately. They are not a cross-app handoff. The exact status transition and labels require backend verification.

### 4.2 Quote → customer decision → Operations ambulance allocation (transport)

```mermaid
flowchart LR
  A[Eligible ready-for-quotation request] --> B[Operations prepares quote]
  B --> C[Backend-authoritative calculation and preview]
  C --> D[Issue immutable quote version]
  D --> E[Customer reviews and decides]
  E -->|Accepts| F[Canonical customer decision]
  E -->|Rejects / expiry| G[Closed quote state; follow approved policy]
  F --> H[Server-enforced service-specific prerequisites]
  H --> I[Operations allocation workspace]
  I --> J[Atomic allocation mutation and audit]
  J --> K[Driver app reads confirmed allocation]
  K --> L[Driver owns execution and trip progress]
```

A quote sent/viewed is not accepted; acceptance is not payment; payment is not allocation or dispatch. Payment gates remain service-specific open contracts. Driver cannot create, change, or reassign an allocation.

### 4.3 Home service → provider connection/visit

```mermaid
flowchart TD
  A[Customer requests home service and uses provider filters/choice] --> B[Operations contacts and verifies request]
  B --> C[Explicit customer consent recorded for sharing]
  C --> D{Both verification and consent confirmed?}
  D -->|No| E[No provider notification; resolve missing gate]
  D -->|Yes| F[Operations non-clinical intake/routing]
  F --> G[Select provider consistent with customer choice and approved policy]
  G --> H[Share minimum necessary request data]
  H --> I[Provider notified / responds through provider app]
  I --> J[Operations coordinates quote/booking and customer decision]
  J --> K[Home-service economics: 10% platform share / 90% provider share]
  K --> L[Track permitted visit status and customer-visible summary]
```

The percentages do not define payment collection, custody, invoices, refunds, settlement, payout, tax base, or timing. Those require Finance/Legal/product and backend agreements. Clinical records remain provider-controlled and outside the platform.

### 4.4 Rehabilitation connection/booking

```mermaid
flowchart TD
  A[Customer requests rehabilitation and filters/chooses provider] --> B[Operations contacts/verifies and records explicit consent]
  B --> C{Both gates confirmed?}
  C -->|No| D[No provider notification]
  C -->|Yes| E[Operations coordinates connection/booking]
  E --> F[Minimum-necessary information shared with provider]
  F --> G[Provider/customer coordinate an agreed booking]
  G --> H[Record permitted visit status and customer-visible summary]
```

Rehabilitation has no platform commission. Billing, fees, invoices, and payment mechanics are not specified until the relevant parties agree; do not assume that the platform collects or processes payment.

### 4.5 Provider response, exception, and retry

Provider offer states, visit states, booking state, and customer decision are separate facts. Any response window/expiry is server-defined only after an approved provider-response policy exists. A decline, non-response, reschedule, cancellation race, or stale response routes to an exception if supported; do not invent an SLA. After a timeout, refetch canonical state before retry and avoid a duplicate offer.

### 4.6 Mutation timeout or concurrent update

1. Lock duplicate submission while a request is pending; send idempotency and expected-version metadata when supported.
2. Treat timeout/unknown outcome as neither success nor failure; refetch canonical data.
3. If the operation persisted, show that result without repeating it.
4. If state changed, disable stale controls and explain the current state.
5. Retry only when the backend contract confirms safe idempotent retry.

## 5. Deep-link and status-aware action rules

- All `/ops/*` routes require an authenticated staff session and trusted role/capability resolution before sensitive data loads.
- Booking, quote, provider, visit, and allocation IDs are identifiers, not authorization tokens. Use safe unavailable views for inaccessible/not-found records.
- Clear protected cached data on sign-out/session expiry. Non-sensitive query filters only; never place personal or clinical information in URL state.
- Unknown status, stale eligibility, missing consent, missing verification, or unresolved required fields results in a safe read-only state and no provider notification or workflow mutation.
- A provider notification requires both completed Operations contact/verification and explicit persisted customer consent; a UI checkbox alone is not an authoritative consent record.
- A customer acceptance/rejection is read from canonical customer action, never inferred from delivery, viewing, or payment attempt.
- Operations may create/change/reassign ambulance allocation only through its authorized backend contract. The Driver app is a read consumer for allocation.
- Operations cannot start or complete a trip. Drivers own execution statuses.
- Do not expose clinical notes; store/display only request, visit status, and customer-visible summary for the platform care record.

## 6. Cross-document consistency checks

Before release, verify that:

- Each surface OPS-S01–OPS-S52 maps to a route, host, dialog, panel, or marked conditional/optional entry in `include screens.md`.
- The count is consistently 52 surfaces; route count is not represented as the screen count.
- Intake, contact logging, verification, and ready-for-quotation are one Operations workflow; there is no Customer Care-to-Team Lead app handoff.
- Proposed statuses, RPCs, capability names, schema, and transitions remain labeled proposed pending backend verification.
- Customer remains owner of quote decisions and any customer payment action; Finance/payment contracts are not inferred.
- Home-service economics are 10%/90%; no unapproved collection, custody, payout, tax, or timing claim is made.
- Rehabilitation has no platform commission and its billing/payment mechanics are explicitly unresolved.
- Provider types, customer filtering/choice, consent gate, minimum-data disclosure, provider-owned clinical records, and the two mobile provider apps are represented consistently.
- Loading, empty, permission, error, stale/conflict, and safe-retry states are covered for each applicable surface.
