# Ambulance First — Operations Decisions and Change Register

**Date:** 2 November 2026  
**Applies to:** The six documents in this Operations dashboard pack. This register consolidates the supplied Operations pack with the original Customer Care and Team Lead documentation.  
**Evidence rule:** A settled owner decision is distinct from an implementation assumption. A proposed state, route, field, RPC name, role/capability, or transition is not a deployed backend contract until verified against migrations, schema, grants, RLS, and live behavior.

## 1. Confirmed owner decisions

| ID | Confirmed decision | Required effect throughout this pack |
|---|---|---|
| D-01 | One staff-facing Operations dashboard combines the former Customer Care and Team Lead responsibilities. Frontend target is one React + TypeScript web application. | Intake, contact, verification, quote work, ambulance allocation, and provider coordination are stages/capabilities in one app. Do not describe a Customer Care-to-Team Lead cross-app handoff. |
| D-02 | Operations owns ambulance allocation. | Operations may create/change/reassign ambulance allocation only through an authorized, server-validated Operations workflow. The Driver app reads its allocation and cannot create, change, or reassign it. Drivers own trip execution and driver-side trip status. |
| D-03 | Provider-facing software consists of two mobile apps: one for centre staff and one for individual clinicians. | Document two app shells with a shared conceptual capability set. The exact mobile framework/technology stack is not selected. Do not assume Flutter. |
| D-04 | Provider categories include organizations (including clinics and rehabilitation centres) and independent doctors, nurses, and therapists. | Customer-facing discovery must support appropriate provider-type filters and customer choice. Do not collapse all provider types to a single clinic category. |
| D-05 | A provider is notified only after Operations contact/verification is complete **and** the customer's explicit consent to share is recorded. | Enforce both gates server-side before any provider notification/offer; consent must be auditable and bound to the permitted recipient/purpose as the contract defines. Send only minimum necessary information. No provider notification on submission alone. |
| D-06 | Home-service economics are 10% platform share and 90% provider share. | Keep the shares explicit and consistent. Do not infer who collects the gross amount, whether funds are held, payout mechanics/timing, tax basis, or settlement responsibility. Do not claim Operations collects the full amount, holds funds, processes payout, or sets timing. |
| D-07 | Rehabilitation is a connection/booking flow with no platform commission. | Operations may coordinate the connection/booking. Billing, fee collection, invoices, payment steps, and any provider-platform payment arrangement require agreement; do not invent a payment flow. |
| D-08 | The platform stores the request, visit status, and customer-visible summary only for care visits. | Clinical records/notes remain under provider control; do not introduce clinical-note fields, platform access, or note editing into Operations or platform schemas. |
| D-09 | Operations work is non-clinical intake and routing. No diagnosing. | Replace “clinical triage” with “non-clinical Operations intake/routing” or equivalent. Operations may gather customer-reported information, verify logistics, route, coordinate, and quote home services; it does not diagnose or make clinical judgments. |
| D-10 | Customers choose/accept quotes; providers control their own clinical records. | Operations can prepare/issue an authorized quote but cannot accept it for the customer. A provider controls its clinical records; the platform retains only the approved minimal care data in D-08. |
| D-11 | Operations may prepare quotes for home services and coordinate rehabilitation booking/connection. | Home-service quote work is within Operations capability, subject to the approved price/contract. Rehab coordination does not imply platform commission or settled billing/payment mechanics. |

## 2. Implementation assumptions (not owner-confirmed policy)

These are working design assumptions only. Confirm before relying on them for production behavior.

| ID | Assumption | Guardrail / confirmation needed |
|---|---|---|
| A-01 | A single capability-based `ops_operator` role claim can serve the merged workspace. | Role/capability names and migration from legacy roles require backend/security approval. UI presets are not authorization. |
| A-02 | An independent clinician may be represented in the provider directory through a provider profile distinct from organizational centres. | Exact provider/org/person schema, account ownership, identity, and access model remain technical contracts. Do not require every provider to be an organization. |
| A-03 | Customer discovery can let the customer filter providers and select a provider or indicate a matching preference. | Exact UX, selection semantics, alternatives, and customer-consent wording need product/legal confirmation. Operations must not silently override a named customer choice. |
| A-04 | The 10%/90% home-service split is calculated against a defined “service fee.” | The owner confirmed percentages, not the tax base, gross/net definitions, adjustments, refunds, or accounting formula. Finance/legal must define the calculation basis. |
| A-05 | Consent can be recorded against a specific provider or appropriately scoped recipient class before notification. | The actual consent record schema, wording/version, withdrawal handling, retention, and recipient granularity require privacy/legal/backend sign-off. |
| A-06 | A single canonical request/booking and append-only lifecycle/audit record can represent transport, home service, and rehabilitation work. | Verify deployed models and whether new service/visit entities are needed. Do not create a parallel booking source of truth. |

## 3. Open policy and technical contracts

“Open” means the UX must be read-only, conditional, or blocked until the responsible owner approves policy and the backend verifies the contract. Do not fill these gaps with invented policy.

| ID | Open contract / decision | Owner(s) to resolve |
|---|---|---|
| O-01 | Provider response window, offer expiry, reminders, and escalation timing. No provider response SLA is approved here. | Operations / Product |
| O-02 | Provider eligibility, credential/licence checks, verification evidence, renewal, suspension, and who may publish a provider. | Compliance / Legal / Admin |
| O-03 | Home-service collection/payment flow; who invoices/collects; whether funds ever pass through the platform; settlement and payout process/timing; cancellation, refunds, disputes, invoice issuer, tax treatment. Percent split D-06 does not resolve these. | Finance / Legal / Product |
| O-04 | Rehabilitation provider billing/fee disclosure/payment mechanics, including whether provider and customer transact directly and what the platform may display. No platform commission is confirmed; other mechanics are not. | Product / Finance / Legal / Provider Ops |
| O-05 | Customer consent wording, data field allow-list, recipient, purposes, consent versioning/withdrawal, and exact disclosure timing. | Privacy / Legal / Product / Backend |
| O-06 | Exact provider directory fields, filters, ranking, customer selection/matching behavior, alternative-provider approval, language/specialty/area taxonomies. | Product / Operations / Admin |
| O-07 | Separation of duties for verification, quote issuance, quote revisions/overrides, allocation, reassignment, and supervisor approval. | Operations / Security |
| O-08 | Ambulance allocation prerequisites, payment gates by service, resource eligibility, reassignment/driver-decline path, reservation semantics, and dispatch boundary. | Operations / Dispatch / Backend |
| O-09 | Quote pricing source, allowed line items, fee schedule publication, validity/expiry, taxes/fees/discounts/rounding, revision thresholds, delivery states, and required approvals. | Product / Finance / Operations / Backend |
| O-10 | Canonical status enums, state dimensions, transition graph, concurrency/version fields, and customer-safe status labels. | Backend / Product |
| O-11 | Deployed table/view/RPC names and signatures, grants, RLS, idempotency semantics, audit/event payloads, notification delivery, and realtime subscriptions. | Backend / Security |
| O-12 | Staff roles/capabilities, assigned-team/region scopes, permitted personal/health data fields, audit retention, exports, and access review. | Security / Privacy / Operations |
| O-13 | Exact verification matrix by service category and the meaning/authority for each optional transport support check. | Operations / Product / Clinical governance as applicable |
| O-14 | Cancellation, no-answer, worsening-condition escalation, exception ownership/targets, and any service-level definitions. | Operations / Product / Legal as applicable |
| O-15 | Provider mobile stack and shared-code strategy for the two provider app shells. | Engineering / Product |
| O-16 | Visit lifecycle fields/allowed statuses and customer-visible summary validation/ownership; platform data retention for request/status/summary. | Provider Ops / Privacy / Backend |
| O-17 | Telephone-originated intake and abandoned-draft follow-up, including atomic duplicate detection. | Operations / Backend |
| O-18 | Any Operations visibility into live driver telemetry, notification matrix, reporting, and settlements. | Operations / Dispatch / Finance / Privacy |

## 4. Contract/evidence labels used in the documents

- **Confirmed owner decision:** Settled by the owner as listed in §1; still subject to lawful and secure implementation.
- **Implementation assumption:** A useful target shape, not a product commitment; listed in §2.
- **Proposed — pending backend verification:** A conceptual status, route, RPC, data field, schema, role, or transition to validate before use. Proposed names are not proof that a deployed API exists.
- **Open policy/technical contract:** Listed in §3; do not enable an action whose correctness depends on it until resolved.
- **Source reference:** A name or behavior found in the original Customer Care/Team Lead material. It is evidence of documentation, not proof of a current deployed signature or permission.

## 5. Required corrections applied across this pack

1. Merge Customer Care and Team Lead into one Operations web workspace; treat “verified → ready for quotation” as an internal stage transition, not a cross-app handoff.
2. Preserve queue, contact/call logging, verification, quote versions and customer decisions, ambulance allocation, exceptions, audit, security, idempotency, concurrency, and failure recovery from both source sets.
3. Make screen inventory and sitemap agree: **52 numbered surfaces (OPS-S01–OPS-S52)**; every screen is routed, hosted as a dialog/panel, or explicitly conditional/optional. The count is of surfaces, not 52 independent URL paths.
4. Provider communication requires both verified Operations contact/details and explicit recorded customer consent; data shared is minimum necessary.
5. Replace “clinical triage” and diagnosis language with non-clinical Operations intake/routing. Clinical notes are not platform data.
6. Keep 10% platform / 90% provider home-service economics and no rehabilitation platform commission, without claiming collection, custody, disbursement, tax, invoice, or payment mechanics that remain open.
7. Keep all internal enum/status/API names **proposed pending backend verification**, including legacy `cc_*` and Team Lead references; do not present renaming/wrapping as already deployed.
