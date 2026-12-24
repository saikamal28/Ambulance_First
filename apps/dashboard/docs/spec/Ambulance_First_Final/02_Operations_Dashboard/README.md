# Ambulance First — Operations Module (React + TypeScript)

**Documentation set:** Product requirements, screen inventory, sitemap, architecture, and decision/change register  
**Frontend target:** One responsive React + TypeScript web application for Operations; Vite is the recommended build tool  
**Backend target:** Existing Supabase project and canonical Ambulance First request/booking records  
**Status:** Implementation blueprint. Validate live schema, status enums, RPC signatures, grants, RLS, and deployed behavior before release.

## What this module is

Operations is one staff workspace combining the former Customer Care and Team Lead responsibilities. It covers intake and contact, verification, the internal transition to ready for quotation, quoting and customer-decision monitoring, Operations-owned ambulance allocation, and non-clinical coordination of home-service and rehabilitation requests. “Verified” to “ready for quotation” is an internal workflow stage transition in this app—not a handoff between two Operations apps or teams by definition.

Operations can prepare and issue authorized quotes, including for home services, but the customer chooses whether to accept. Operations does not accept a quote or enter payment for the customer. Operations allocates ambulances through an authorized backend workflow. The Driver app reads its allocation; it cannot create, change, or reassign allocations. Drivers control trip execution and driver-side progress.

Care coordination is not clinical triage. Operations performs non-clinical intake/routing and coordination, does not diagnose, and sends no provider notification until Operations contact/verification is complete and explicit customer consent to share is recorded. Provider communication must contain only minimum necessary information. The platform stores the care request, visit status, and customer-visible summary; provider-controlled clinical records and notes remain outside the platform.

## Documents

1. [`ops prd.md`](ops%20prd.md) — unified scope, roles/capabilities, workflow and functional requirements, exceptions, acceptance criteria, and open decisions.
2. [`include screens.md`](include%20screens.md) — **52 numbered surfaces**, OPS-S01 through OPS-S52, with types, routes/hosts, capabilities, and conditional states.
3. [`sitemap.md`](sitemap.md) — consolidated route tree, navigation/access rules, and contact, verification, quotation, allocation, and care-coordination flows.
4. [`architecture.md`](architecture.md) — React + TypeScript layers, proposed backend contracts, state/security/idempotency model, migration considerations, testing, and deployment.
5. [`00_Decisions_and_Change_Register.md`](00_Decisions_and_Change_Register.md) — confirmed owner decisions separated from implementation assumptions and open policy/technical contracts.

## Confirmed boundaries

- One canonical request/booking identity; Supabase/Postgres is authoritative and the React client is a view/cache.
- One React + TypeScript Operations dashboard replaces the former Customer Care and Team Lead web workspaces.
- Operations owns ambulance allocation. The Driver app reads allocation and cannot create, change, or reassign it.
- Provider types include organizations (including clinics and rehabilitation centres) and independent doctors, nurses, and therapists; customer discovery supports filters and choice.
- Provider notification requires completed Operations contact/verification **and** explicit recorded customer consent; share only minimum necessary data.
- Home-service economics are a 10% platform share and 90% provider share. Collection, custody, settlement, payout timing, invoice, tax, refund, and dispute mechanics are unresolved; this pack does not claim Operations collects/holds/disburses funds.
- Rehabilitation is a connection/booking flow with no platform commission. Billing/payment mechanics require agreement.
- The platform stores the care request, visit status, and customer-visible summary only; clinical notes remain under provider control.
- Operations does not diagnose. Customers decide whether to accept quotes; Operations may quote home services and coordinate rehabilitation.

## Evidence and implementation order

Proposed statuses, route names, data models, capability names, and API/RPC names are design targets pending backend verification. Legacy RPC names cited from source documents are reference evidence only. Do not rename a live contract or expose a mutation based solely on this documentation.

1. Verify canonical booking/quote/allocation/provider/visit schema, status dimensions, and exact backend functions.
2. Approve role/capability and data-access scope; verify RLS, grants, consent ledger, audit, idempotency, and concurrency behavior.
3. Resolve open quote, allocation, provider, rehabilitation billing, privacy, and operations-policy contracts in the change register.
4. Build auth, the unified shell, repositories, and queue/detail states; preserve relevant source flows.
5. Implement gated mutations with server-confirmed outcomes and safe timeout recovery.
6. Test permissions, queue/filter behavior, verification, quote decision/versioning, allocation ownership, provider-consent gates, privacy, audit, retries, and exceptions end-to-end.
