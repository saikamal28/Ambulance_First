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

## Home Care provider workflow update
Providers receive bookings directly. A selected doctor receives bookings for doctor-provided categories; relevant staff receive bookings for all other categories. Providers view and accept bookings. Only doctors may cancel. Operations is not involved in routine Home Care; its only role is replacement coordination after a doctor cancels within the two-hour window.

# Ambulance First — Provider Mobile Apps

**Documentation set:** v1.0 · **Date:** 2 November 2026  
**Status:** Product and architecture proposal grounded in owner-confirmed decisions; implementation contracts remain unverified.  
**Scope:** Two provider-facing mobile apps: one for care-centre/organization staff and one for individual clinicians (doctors, nurses, therapists). The apps support home-service appointment coordination and rehabilitation booking coordination; they are not clinical-record systems.

## Start here

1. [Provider decisions and change register](00_provider_decisions.md) — authority for confirmed decisions, assumptions, open questions, and contract-evidence rules.
2. [Provider PRD](provider%20prd.md) — goals, users, requirements, workflows, exclusions, and acceptance criteria.
3. [Architecture](architecture.md) — proposed boundaries, access model, information handling, integration seams, failures, and verification plan.
4. [Screen inventory](include%20screens.md) — exactly **27 numbered surfaces, P01–P27**, including shared and app-specific availability.
5. [Sitemap](sitemap.md) — routes, navigation, gates, and flows mapped to those same 27 screen IDs.

## Product baseline

- **Two apps, two audiences.** Centre staff use an organization-scoped app. Independent clinicians use an individual-work app. They share a conceptual offer/visit model, not a claim of shared code or a selected mobile framework.
- **Consent and verification gate.** No provider notification or offer visibility before Operations has completed contact/verification and the customer's explicit recorded consent to share. The gate must be enforced by the backend.
- **Minimum necessary before acceptance.** An offer may show a concise service summary and scheduling/compensation information needed for a decision; it must not reveal full address or phone before the applicable consent/permission and acceptance gates have both been verified server-side.
- **Care data boundary.** Platform scope is the request, provider/visit status, and customer-visible summary. Clinical notes, diagnosis, treatment plan, and full clinical record stay with the provider/off platform. The provider apps must not become an EHR.
- **Distinct service economics.** Home service uses the confirmed 10% platform / 90% provider share; the provider must see the agreed net share before accepting/confirming. The calculation basis and all payment/settlement mechanics remain open. Rehabilitation has no platform commission; it is coordination, with no platform checkout or assumed payment flow.
- **No unrelated operations.** These apps do not allocate ambulances, manage drivers, administer billing/payouts, search all customers, or store clinical notes.

## Status and implementation honesty

Names of screens, routes, domain objects, API methods, roles/capabilities, status labels, state transitions, and test seams in this pack are **proposed** unless explicitly called out as an owner-confirmed product decision. None should be represented as deployed. The supplied customer `architecture.md` provides adjacent module context; it does not verify provider backend contracts. Before production, compare the proposed interfaces with actual migrations, schemas, functions, grants, row-level security, notification delivery and live behavior.

The exact mobile stack is **open**. These docs intentionally do not claim Flutter, React Native, native iOS/Android, or any other selected stack.

## Cross-document invariants

- Inventory and sitemap use the identical screen set `P01–P27`; P22 is organization-staff-only, while all other role scope is noted where relevant.
- Every provider action is recipient/organization-scoped and server-authorized. UI visibility is not authorization.
- Offer view → accept/decline, availability/slot proposal, appointment status, rescheduling, cancellation, no-response/exception coordination, and customer-visible summary are described as server-confirmed workflows with unresolved transitions marked.
- Loading, offline, stale, error, concurrency, and session-expiry conditions are specified alongside normal screens.
- Notifications reveal no customer-identifying details before the permitted disclosure gate.
- Screens may show service/logistics details but never a clinical note, diagnosis, or treatment plan.

## Related source context

This pack was prepared against the owner decision register in `02_Operations_Dashboard/00_Decisions_and_Change_Register.md` and the adjacent customer module source `source/Customer_premium/architecture.md`. If later source revisions change a confirmed decision, update `00_provider_decisions.md` first and reconcile all six provider documents before treating this set as current.
