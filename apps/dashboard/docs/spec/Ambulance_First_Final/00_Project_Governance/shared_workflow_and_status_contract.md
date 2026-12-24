# Shared Workflow and Status Contract

**Status:** Target vocabulary for alignment. This is not a claim that these exact enums or database fields are deployed. Backend/Product/Ops must freeze the versioned contract before implementation.

## 1. Contract principles

- One canonical request identity is used by all authorized modules.
- A booking/request status is not a substitute for quote, payment, ambulance allocation, trip, provider offer, visit, or settlement state.
- Customer-facing labels are projections from an approved server-side mapping; clients do not invent labels or transitions.
- An unknown value is neither success nor a safe default. Render it neutrally and disable state-changing controls.
- Every state transition is server-authorized, scoped, idempotent, auditable, and reconciled from canonical state.

## 2. Independent status dimensions

| Dimension | Conceptual values / notes | Primary owner |
|---|---|---|
| Request/intake | received/new, contact pending, verification pending, verified, ready for quote, in coordination, closed/cancelled/not serviceable. Exact values to approve. | Customer creates; Operations verifies and operates. |
| Verification | pending, in progress, verified, unable to confirm, returned for amendment, re-verification required. Checklist values include required, conditional, not applicable, unable to confirm; unknown remains separate. | Operations |
| Quote | draft, persisted, issued, delivery queued, delivered, customer-visible, accepted, declined, revision requested, expired, withdrawn, failed. Issued versions are immutable. | Operations issues; Customer decides. |
| Payment | not applicable, pending, provider-confirmed, failed, unknown, refunded, disputed/reconciliation-required. Provider redirect alone is not proof. | Customer action; trusted backend/Finance confirms. |
| Ambulance allocation | proposed, reserved, assigned, reassignment requested, reassigned, released/cancelled. Exact deployed values to verify. | Operations only |
| Driver response | pending, accepted, declined, expired, not applicable. Separate from allocation ownership and only enable after contract approval. | Driver/authorized backend |
| Ambulance trip | assigned, pickup started, patient picked up, in transit, arrived, service completed; exceptions include no-show, breakdown, reroute, failed handover, cancellation. Exact transitions require approval. | Driver/authorized backend |
| Provider offer | prepared, offered, viewed, accepted, declined, expired, withdrawn, failed/unknown. | Operations creates/withdraws; Provider responds. |
| Care visit | proposed, awaiting customer confirmation, scheduled, started, completed, cancelled, no-show, reschedule required, unknown. | Provider updates permitted status; Operations/customer coordinate under policy. |
| Settlement | not applicable, pending, calculated, approved, paid, failed, refunded/adjusted, reconciled. Home-service 10/90 split applies; mechanics open. Rehabilitation has no platform commission. | Finance under approved contract |
| Consent | not requested, requested, granted (scope/version/provider/purpose/time recorded), withdrawn, expired/re-consent required. | Customer grants/withdraws; backend enforces disclosure gate. |
| Exception | open, acknowledged, action pending, escalated, resolved, closed. Each requires reason, severity, owner, SLA, evidence, next action, and audit linkage. | Assigned by exception type |
| Provider listing | draft, evidence pending, under review, verified/published, suspended, expired, rejected. | Admin/authorized compliance |
| Location freshness | current, stale, unavailable, permission denied, not shared. Must expose last update time and policy. | Driver location service/backend |

## 3. Mandatory gates

### Provider data sharing

A provider offer must not be issued or trigger provider notification until Operations verification is complete and recorded customer consent covers the intended recipient/pool and data purpose. Provider gets only minimum necessary fields. Consent withdrawal, provider change, or material request amendment must follow approved policy and may invalidate/restrict an offer.

### Home service

The provider and customer must see the confirmed service fee and applicable terms before commitment. The agreed economic split is 10% platform share and 90% provider share. The service cannot be marked paid, settled, or provider payout-complete without trusted backend/Finance confirmation. Collection timing, payout, tax, refunds, disputes, and invoicing remain open.

### Rehabilitation

No platform commission is calculated. Do not show platform checkout or payment-success state unless a later approved product decision adds that capability. Centre and customer commercial terms are outside the current platform-payment scope and require definition.

### Ambulance allocation

Only Operations can create, change, or reassign allocation. Driver app reads allocation and can perform only separately contracted response/execution operations. Quote decision, payment, resource selection, assignment, dispatch, trip start, arrival, and completion remain distinct facts.

### Completion

Arrival is not completion. Trip or care visit completion must use the applicable owner and evidence/summary contract; resource release and event creation must be atomic and occur once. Care clinical notes remain provider-side and are not completion evidence stored on the platform.

## 4. Cross-module handoff contracts

| From → To | Minimum contract |
|---|---|
| Customer → Operations | Canonical request ID, accurate intake source, minimum necessary request snapshot, acknowledgement only after server persistence, recorded customer consents. |
| Operations → Customer | Customer-safe status projection, immutable quote version, supported decision action, confirmed fee and terms, service/visit status, customer-visible summary only. |
| Operations → Provider | Only after contact/verification and recorded consent; minimum necessary request preview, purpose/scope, offer expiry from server time, no unnecessary clinical details. |
| Provider → Operations/Customer | Canonical provider response, proposed slot/fee when applicable, visit status, customer-visible summary; no platform clinical notes. |
| Operations → Driver | One canonical allocation addressed to the driver/vehicle, eligibility/conflict checks, minimum operational fields. Driver cannot mutate allocation. |
| Driver → Operations/Customer | Server-authorized assignment response/trip milestones/location freshness/exceptions; arrival is distinct from completion. |
| Admin → all roles | Provisioned role/scope/configuration only; changes auditable and effective according to trusted claims/policy. |
| Finance → Customer/Admin/Operations | Payment/refund/settlement confirmation from trusted records; amounts distinguish service fee, platform share, provider share, collected, outstanding, refunded, and reconciled. |

## 5. Common mutation envelope

Each high-impact operation should specify: contract version; authenticated actor and capability/scope; canonical target ID; current-state precondition; idempotency key; expected version/conflict token; validated payload; atomic state/event/audit outcome; notification side effect; stable result/error code; canonical reload/reconciliation behavior; retry semantics; and tests for duplicate, concurrent, timeout, and unauthorized cases.