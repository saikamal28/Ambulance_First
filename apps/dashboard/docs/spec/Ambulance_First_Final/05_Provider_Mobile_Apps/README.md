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
