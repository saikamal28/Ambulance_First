# Ambulance First — Cross-Module Architecture

**Status:** Consolidated target architecture, 2 November 2026. Verify all live contracts before implementation.

## 1. Applications and authoritative backend

```mermaid
flowchart LR
  C[Customer App\nFlutter] --> API[Authorized API boundary\nRLS + RPC / Edge Functions]
  O[Operations Dashboard\nReact + TypeScript] --> API
  D[Ambulance Driver App\nFlutter] --> API
  A[Admin Dashboard\nReact] --> API
  P1[Provider Centre Staff App\nMobile stack TBD] --> API
  P2[Independent Clinician App\nMobile stack TBD] --> API
  API --> DB[(Supabase Auth + Postgres\ncanonical requests and state)]
  DB --> N[Notification outbox / delivery adapters]
  DB --> AUD[Append-only audit and event history]
  DB --> PAY[Payment / settlement adapters\nonly when approved]
```

Supabase/Postgres is the intended authority for identity, canonical request identity, permissions, workflow state, quote versions and decisions, payment confirmation, ambulance allocation and trip milestones, provider offers and visit status, customer-visible summaries, notifications, and audit history. Frontend state is a projection/cache, not a workflow authority. No client may ship a service-role secret.

## 2. Product boundaries and responsibilities

| Module | Owns | Does not own |
|---|---|---|
| Customer App | Account and consent, request submission, provider discovery and selection, quote decision, customer-side payment actions where applicable, customer-safe status and summary. | Operations verification, official provider availability, ambulance allocation, driver execution, provider clinical records. |
| Operations Dashboard | Merged intake/contact/verification, ready-for-quotation, quote lifecycle, ambulance allocation/reassignment, operational exception coordination, and provider coordination after verification and consent. | Customer's quote decision/payment action, driver trip execution/GPS, provider acceptance/clinical work/clinical notes, Admin provisioning. |
| Ambulance Driver App | Read assigned canonical ambulance allocation; separate driver response if approved; trip execution, approved location and milestones, operational exceptions. | Creating/changing/reassigning ambulance allocation, quoting, provider home/rehab visits, clinical decision-making. |
| Admin Dashboard | Staff and provider provisioning/governance, fleet and configuration, approved catalogue/pricing configuration, oversight, audit and policy-gated reports. | Routine Operations queues/allocation, customer decisions, driver trip-history edits, provider clinical-record access. |
| Care Provider Mobile Apps | Provider organization/member operations or individual clinician availability, offer responses, assigned appointment/visit status, and customer-visible summary. | Ambulance allocation, general Customer search, Operations verification, platform payout administration, clinical notes stored in Ambulance First. Provider clinical records remain with provider. |

## 3. Canonical identity and records

Every request has one canonical request/booking ID across Customer, Operations, Driver (transport only), Provider, and Admin projections. Distinguish account/user, customer, patient/request subject, provider organization, clinician, quote, payment attempt/payment, ambulance allocation/assignment, trip, provider offer, care visit, consent, notification, exception, and audit event IDs. Display references are not authorization tokens.

The platform data boundary for care services is intentionally narrow: request data required to coordinate the service, provider/visit status, and an approved customer-visible summary. Clinical notes, diagnoses, treatment plans, and full clinical records remain with the provider and are not copied into platform tables, logs, URLs, analytics, or notifications.

## 4. Provider sharing gate

Provider notification and request disclosure occur only after both conditions are satisfied:

1. Operations has completed the approved contact and service-category verification; and
2. the customer has given recorded, appropriately scoped consent to share minimum necessary request data with the provider or defined matching pool.

No provider notification is sent merely because a Customer submitted a request. Before acceptance, the offer should reveal only the minimum fields needed for the provider to assess fit. Release of direct contact/location details is subject to the approved consent, acceptance, and privacy policy. Changes to material request details must follow the approved amendment/re-verification and re-consent rules.

## 5. Service flows

### Ambulance transport

`Customer submits request → one canonical request persists → Operations contacts and verifies → Operations prepares/ issues a versioned quote → Customer accepts/declines exact quote version → service-specific payment gate is checked → Operations allocates and may reassign ambulance/driver → Driver reads the allocation and executes the trip → customer-safe status and closure.`

Quote acceptance is not payment. Payment is not allocation. Allocation is not dispatch. Driver cannot alter the allocation record. Driver execution and assignment response, if enabled, are separate from allocation ownership.

### Home services

`Customer browses/filters providers and requests service → Operations contacts/verifies → customer gives recorded consent → Operations offers minimum necessary request to selected/eligible provider → provider responds and a slot/fee is confirmed → customer receives an authorized home-service quote and decides → approved payment/fulfilment gate → visit status → customer-visible summary → Finance settlement under an approved contract.`

The agreed economics are 10% platform share and 90% provider share of the service fee. This percentage does not by itself authorize a particular payment rail, fund custody, payment timing, settlement schedule, refund rule, invoice issuer, tax treatment, or payout mechanism; those remain open decisions.

### Rehabilitation

`Customer browses/filters rehabilitation centres and requests a connection/booking → Operations contacts/verifies → customer gives recorded consent → Operations offers minimum necessary request to the selected centre → centre and customer coordinate availability and commercial terms → customer-visible booking/visit status and summary.`

The platform does not take a commission for rehabilitation. No platform payment or checkout is assumed; the centre's fee, contract, billing, and customer-payment process must be explicitly settled before such UI is built.

## 6. Security and reliability requirements

- Use server-enforced RLS and trusted RPC/Edge Function checks for every protected entity/action; UI guards are not security controls.
- Enforce least privilege and organization/team/region/resource scope; fail closed when role, scope, or contract cannot be resolved.
- Every high-impact mutation needs current-state validation, actor/action authorization, idempotency, concurrency handling, atomic audit/event behavior, and canonical-state reconciliation.
- On timeout, refetch before retry. If outcome remains unknown, show an uncertain state and prevent duplicate mutation.
- Unknown, stale, failed, pending, conflicted, unavailable, and not-applicable states remain distinct. Do not infer a state from a push notification, provider redirect, local cache, or client response alone.
- Minimize health, contact, and location data. Keep sensitive information out of URLs, logs, analytics, push previews, and unsupported local storage.
- Realtime is a freshness hint. Refetch after mutations, resume/reconnect, and when required by policy.
- Keep proposed schema/RPC/status names visibly marked as unverified until checked against deployed contracts.

## 7. Release dependencies

Before enabling production writes, approve the role/capability and separation-of-duties matrix; status dimensions and transition graph; service-category verification matrix; consent wording and withdrawal/amendment behavior; payment gates; home-service money flow and Finance/Legal terms; rehabilitation commercial/payment responsibility; provider credential/insurance and re-verification policy; provider response SLAs; privacy retention/deletion; notification recipients; location policy; live schema/RLS/RPC contracts; staging and backup/restore plan; and end-to-end isolation/concurrency tests.