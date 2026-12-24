# Ambulance First — Provider Mobile Apps: Decisions and Open Contracts

**Version:** 1.0 · **Date:** 2 November 2026  
**Status:** Product baseline from owner-confirmed decisions; implementation remains proposed pending contract verification.  
**Scope:** The two provider mobile apps: a centre/organization staff app and an individual clinician app (doctors, nurses, therapists).

## Evidence labels

- **Confirmed owner decision** — explicitly settled for this product set. It is not proof of a deployed implementation.
- **Proposed** — a recommended product or technical shape for review; not a commitment or deployed behavior.
- **Assumption** — used to make the documents coherent; requires confirmation before production reliance.
- **Open** — policy, commercial, privacy, or technical question has no approved answer. Do not imply it is settled.
- **Unverified contract** — route, API, schema, enum, notification, authorization, or status behavior not inspected against live backend, migrations, grants, RLS, and runtime behavior.

## 1. Confirmed owner decisions

| ID | Decision | Required product effect |
|---|---|---|
| D-01 | Provider-facing software consists of two mobile apps: one for care-centre/organization staff and one for individual clinicians. | Keep two distinct app shells and audiences. A shared capability model is acceptable; do not merge them into one undifferentiated provider app. Exact mobile technology and shared-code approach are open. |
| D-02 | Provider types include organizations (including clinics and rehabilitation centres) and independent doctors, nurses, and therapists. | Provider directory and assignment model must support organization records and independent clinician records. Do not require every provider to belong to a centre. |
| D-03 | A provider may receive a request only after Operations has completed contact/verification **and** explicit customer consent to share has been recorded. | Both gates are mandatory and server-enforced before notification or offer visibility. Consent must be auditable and recipient/purpose-scoped as the eventual contract defines. Submission alone must never alert a provider. |
| D-04 | Before accepting, a provider sees only the minimum necessary offer/request summary. Full address and phone are not exposed until permitted and accepted. | Pre-acceptance views and push payloads must be redacted. After acceptance, disclose contact/location only if the consent scope and authorization permit it and the server confirms assignment/access. No client-side unlock. |
| D-05 | For care visits, the platform stores only the request, provider/visit status, and a customer-visible summary. | Clinical notes, diagnosis, treatment plan, and the full clinical record remain in the provider's custody/off platform. Do not build an EHR, chart, clinical-note editor, or platform clinical record. Necessary identity, account, and verification data are separate platform concerns whose fields/retention still need approval. |
| D-06 | Home-service commercial split: 10% platform share and 90% provider share. | Show the provider the agreed net share before accepting/confirming a home-service offer. Percentage basis, collection, charge timing, payout, tax, refunds, disputes, and invoicing remain open. |
| D-07 | Rehabilitation is a coordination/connection flow with no platform commission. | No platform checkout or payment assertion. Unless later approved, commercial/payment terms are handled between customer and rehabilitation centre. Do not display an invented price, checkout, settlement, or invoice workflow. |
| D-08 | Home-service appointment and rehabilitation booking coordination are separate workflows. | Use distinct offer content, response, scheduling, status, and customer summary semantics. A generic “booking” shell may host both only if it preserves visibly distinct behavior. |
| D-09 | Providers can access only offers assigned to their organization/clinician and their own permitted work. Centre staff are scoped to their organization; individual clinicians see only work assigned to them. | Authorization is enforced by server-side identity, organization membership, assignment, consent and lifecycle gates, not by hidden tabs or client filters. No customer-global search. |
| D-10 | Provider apps do not perform ambulance allocation, driver operations, billing/payout administration, global customer search, or storage of clinical notes. | These are explicit non-goals and must not appear as provider permissions, workflows, or claims. |

## 2. Working product assumptions — confirm before relying on them

| ID | Assumption | Guardrail |
|---|---|---|
| A-01 | The two apps can use shared domain concepts (offers, schedules, visit states, summaries) while presenting role-specific navigation. | Shared concepts do not imply shared binaries, stack, database tables, or deployed API. Engineering chooses the stack later. |
| A-02 | Provider accounts are invited/provisioned after organizational or individual-provider onboarding rather than open self-registration. | Exact onboarding actor, identity proofing, credentials, and account recovery are unconfirmed. Onboarding must not imply a provider is verified merely because an account exists. |
| A-03 | Operations creates/coordinates offers after verification and consent; the provider responds through an offer workflow. | No exact handoff API, response SLA, expiry, reminder, escalation, or fallback is approved. |
| A-04 | Offers have a stable assigned recipient (organization or independent clinician) and optional internal assignment to a centre staff member/clinician. | Recipient resolution, membership roles, substitute access, and reassignment rules need backend and product approval. |
| A-05 | A provider can propose one or more visit slots and Operations/customer coordination confirms the selected time. | Availability is a proposal, not a booked slot until a server-confirmed state says otherwise. Time zone, slot holds, customer confirmation, and race behavior are open. |
| A-06 | `scheduled`, `started`, `completed`, `cancelled`, and `no-show` are candidate visit status labels. | They are owner-requested concepts, not verified enum values or permitted transitions. Final graph, actor, evidence, editability, and customer labels require approval. |
| A-07 | Provider-authored customer-visible summaries contain logistics/outcome information, not clinical record content. | Define a reviewed allow-list and validation guidance. A free-text field risks accidental clinical data; default to restricted prompts/short fields or do not enable until approved. |
| A-08 | Provider identity/verification metadata and minimal service capability data are stored outside the care-visit record. | Exact directory/profile fields, evidence, retention, correction, and publication permissions remain open. No verification badge should be shown without an approved source. |
| A-09 | “Provider share” means the agreed commercial share of the home-service price, but the denominator is not yet defined. | Do not calculate a currency amount or present it as payable/guaranteed until pricing basis, adjustments, tax and collection contract are approved. |

## 3. Open product, privacy, commercial, and operational questions

| ID | Open question | Suggested accountable owners |
|---|---|---|
| O-01 | Provider eligibility; credential/licence evidence, verification authority, refresh/expiry, suspension, and right to publish/list a provider. | Compliance, Legal, Product, Provider Operations |
| O-02 | Customer directory data, filters, ranking, customer selection, matching option, named-provider preference, and alternative-provider approval. | Product, Operations, Privacy |
| O-03 | Consent wording/version, data-field allow-list, recipient specificity, purpose, withdrawal, retention, and exact timing. | Privacy, Legal, Product, Backend |
| O-04 | Which contact/address fields can be shared after acceptance; whether customer re-consent or another release condition is needed; contact proxy/masking. | Privacy, Legal, Product, Backend |
| O-05 | Response window, expiry, reminders, availability, no-response handling, escalation target, and service-level definitions. | Provider Operations, Product |
| O-06 | Offer fan-out vs one named recipient, competing offers, atomic acceptance, race/duplicate handling, and cancellation after another recipient accepts. | Product, Operations, Backend |
| O-07 | Home-service price basis for 10%/90%, display wording, charge/collection party and timing, settlement, payout timing, tax, refunds, cancellations, disputes, invoice issuer, and reconciliation. | Finance, Legal, Product |
| O-08 | Rehabilitation fee disclosure and payment relationship; confirm any customer-centre direct transaction language before showing it. | Product, Finance, Legal, Provider Operations |
| O-09 | Customer/provider/Operations ownership of proposed slot confirmation, rescheduling, cancellation, late arrival, no-show, and visit completion. | Product, Provider Operations, Backend |
| O-10 | Customer-visible summary policy, field schema, authorship, approval/correction, prohibited content, and retention. | Product, Privacy, Provider Operations, Backend |
| O-11 | Canonical request/offer/booking/visit IDs, service-kind enum, lifecycle statuses, transition graph, concurrency/version token, and cancellation rules. | Backend, Product, Operations |
| O-12 | Auth method, identity assurance, MFA requirement, account invitations, organization membership administration, recovery, device/session policy. | Security, Provider Operations, Backend |
| O-13 | Provider role/capability matrix, support access, break-glass policy (if any), audit access/retention, exports, device revocation. | Security, Privacy, Provider Operations |
| O-14 | Supported service areas, time zone, localization, operating hours, accessibility requirements, offline behavior, and supported OS versions. | Product, Engineering, Provider Operations |
| O-15 | Notification channels/matrix, push delivery, message content, email/SMS fallbacks, user preferences, and notification audit. | Product, Privacy, Backend |
| O-16 | Data retention, deletion/correction, provider relationship termination, inactive account treatment, legal holds, and audit retention. | Privacy, Legal, Security |
| O-17 | Whether provider apps require in-app support, direct customer messaging, masked contact, or use Operations as the communication relay. | Product, Operations, Privacy |
| O-18 | App store names/branding and whether the two apps share release cadence/code. | Product, Engineering |

## 4. Backend/API and source-evidence status

No provider API contract was supplied or inspected for this documentation. The customer architecture is a proposed customer-module design and does not establish provider routes, tables, RPCs, event schemas, grants, RLS, or deployed behavior. The Operations decision register also states that exact backend names, signatures, permissions, RLS and runtime behavior must be verified. Therefore:

1. Every provider route, DTO, identifier, status, event and authorization rule in `architecture.md` is **conceptual/proposed**, not a deployed contract.
2. Do not reuse customer-module table/RPC names or legacy Customer Care/Team Lead names as if provider calls already exist.
3. Before implementation, inspect migrations/schema, grants, RLS policies, functions, notification/outbox behavior, audit events, live behavior, and provider identity/organization model. Record evidence and version it.
4. Keep interface adapters behind repositories; feature-flag or disable actions that depend on unresolved policy. An absent contract is a blocked capability, not permission to invent a permissive client fallback.

## 5. Change control

A change to owner-confirmed decisions D-01–D-10 requires explicit owner confirmation and a revision here and in the PRD, architecture, screen inventory, sitemap, and README. Changes to assumptions or open items must be labeled, assigned, and reviewed before the affected workflow is enabled. Keep screen IDs `P01–P27` stable unless all cross-references are updated together.
