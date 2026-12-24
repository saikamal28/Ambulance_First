# AUTHORITATIVE PROVIDER APP UPDATE — 4 November 2026

> This decision supersedes any earlier references in this documentation set to separate Organization Staff and Individual Clinician apps, separate app shells, or different primary navigation structures.

## One shared Provider mobile app

Ambulance First will have **one shared Provider mobile app** for every Home Care provider type and Rehabilitation service providers/centres. All provider types use the same app shell, common screen structures, shared components, and the same three primary navigation destinations:

1. **Home** — provider dashboard, incoming booking/connection requests, accepted upcoming work, alerts, and relevant action prompts.
2. **Appointments** — incoming and accepted Home Care bookings plus Rehabilitation requests/appointments, with role-appropriate filters and details.
3. **Profile** — individual or centre profile, provider type, services/specialties, credentials and verification, approved availability/coverage settings, notification preferences, security, help, legal/privacy, and sign-out.

There are exactly these three primary navigation icons/tabs: **Home, Appointments, Profile**. Authentication, onboarding, booking detail, accept/cancel confirmation, notifications, settings, and help are secondary screens or flows reached from these tabs; they are not additional primary tabs.

The shared shell does not mean every provider sees every record or action. The backend scopes records to the signed-in provider, centre, membership, service category, and assignment/recipient. The app uses role- and service-aware content, fields, filters, and actions within common screen templates. Doctors, nurses, lab/sample staff, attendants/caregivers, dietitians, equipment/medicine staff, and rehabilitation providers/centres share the same app structure.

## Provider types shown in the Customer Home Care catalogue

The six Home Care provider-type groups and catalogue counts shown in the supplied reference image are:

| Provider type | Catalogue description | Services |
|---|---|---:|
| Doctor | Consultations and doctor-led procedures | 2 |
| Nurse | Nursing, injections, ICU support, and maternal care | 8 |
| Lab & Samples | Home sample collection and health checks | 2 |
| Attendant & Caregiver | Daily living and patient support | 3 |
| Dietitian | Nutrition and diet consultations | 1 |
| Equipment & Medicines | Equipment setup and prescribed medicine delivery | 2 |

These groups total 18 Home Care services. The service-to-provider mapping and eligibility remain category-configured backend data. The reference image's old “Operations assigns verified clinician” captions are **not** the current workflow; the latest owner decision below governs routing.

## Current Home Care booking and provider action policy

- For doctor-provided Home Care categories, the customer selects an eligible doctor; the booking is routed directly to that selected doctor.
- For every other Home Care category, the customer books the service category without selecting an individual staff member; the booking is routed directly to the eligible relevant provider/staff recipient or pool, and the relevant staff member accepts it.
- **No routine Operations involvement** in any Home Care booking, verification, consent coordination, assignment, acceptance, scheduling, or follow-up.
- Providers primarily view bookings and accept them. Acceptance is only successful when confirmed by canonical backend state.
- Only doctors may cancel Home Care appointments. Non-doctor Home Care providers have no cancellation action.
- Operations is involved only when a doctor cancels within the two-hour-before-appointment window, to coordinate a replacement doctor. A replacement is not confirmed until the backend records it.
- Customer-side authorization/data-sharing, where required, is handled in the Customer App/backend and enforced by backend policy, not by Operations.
- The exact inclusive/exclusive rule at precisely T−2:00 remains open and must be decided before production.

## Rehabilitation within the same Provider app

Rehabilitation services and centre/provider requests are accessible in the same shared app and use the same Home, Appointments, and Profile shell. Rehabilitation remains a distinct service workflow: the centre/provider handles suitability, assessment, scheduling, fees/payment terms, and clinical records. The platform stores only the minimum connection/request status and approved customer-visible non-clinical summary. Centre confirmation is required before the customer-facing connection/appointment is labelled confirmed. Do not apply Home Care provider cancellation rules to Rehabilitation unless separately approved; the centre-led response/cancellation contract remains a separate open/verified policy.

## Common screen model

Use common templates for Home dashboard, booking/request inbox, appointment/request detail, accept confirmation, appointment status/timeline, notifications, profile, credentials/verification, service capabilities, availability/coverage (only where approved), account/security, help, privacy/legal, and sign-out. Render or hide actions according to server-authorized capabilities and service workflow. Avoid separate apps or separate tab bars by provider type.


---

## Earlier material retained for traceability

The material below contains earlier proposals and inventories. Where it describes two separate provider apps, separate organization/individual shells, additional primary navigation destinations, Operations assignment/verification for Home Care, or Rehabilitation outside the shared Provider app, it is superseded by the authoritative update above. Reuse compatible screen-level details only within the single shared app and the three-tab navigation model.

---

> **AUTHORITATIVE POLICY UPDATE — 4 November 2026 (supersedes earlier Home Care routing text in this document)**
>
> **Home Care is provider-direct; Operations has no routine role.** For a Home Care category configured as doctor-provided, the customer selects an eligible listed doctor and the booking is routed directly to that doctor. For every other Home Care category, the customer books the service category without choosing an individual staff member; the booking is routed directly to the eligible staff pool/member responsible for that category, and the relevant staff member accepts it. Provider acceptance is the provider-side response; it must be reflected from canonical backend state.
>
> **Cancellation:** only a doctor may cancel a Home Care appointment. Nurses, attendants, technicians, dietitians, delivery staff, and other non-doctor Home Care providers have no cancellation action. Operations is not involved in ordinary booking, verification, consent coordination, assignment, acceptance, scheduling, or follow-up. Operations becomes involved only when a doctor cancels within the two-hour-before-appointment window, to coordinate a replacement doctor. A replacement is not confirmed until the backend records the replacement. The exact inclusive/exclusive treatment of precisely T−2:00 remains an open policy decision.
>
> Customer-side authorization and data-sharing choices, where required, are captured in the Customer App/backend and enforced by the backend; they are not an Operations gate. Provider pre-acceptance disclosure remains limited to the minimum fields permitted by the approved privacy policy. Clinical records remain provider-side.
>
> This change applies to **Home Care only**. Ambulance transport and Rehabilitation workflows retain their separate ownership and rules. Rehabilitation is not converted into this Home Care provider-acceptance flow.

---

## Current Home Care provider decisions
- Provider app receives direct Home Care bookings from the backend; it is not downstream of an Operations-created offer.
- Doctor-provided categories: the customer-selected doctor receives the booking. All other Home Care categories: eligible staff receive the service booking without customer selection of an individual staff member.
- The provider's principal Home Care actions are view booking and accept booking. Provider acceptance is persisted by the backend; opening a notification or tapping a local button is not proof of acceptance.
- Only doctors have a cancellation action. Non-doctor Home Care staff cannot cancel; provide a non-cancellation issue-report path only if separately approved.
- Doctor cancellation within two hours before appointment triggers the Operations replacement exception. Provider app must show the canonical cancellation/replacement status and must not imply Operations handles routine bookings.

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
