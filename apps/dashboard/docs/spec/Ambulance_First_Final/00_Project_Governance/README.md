# Ambulance First — Finalized Module Documentation

**Revision date:** 2 November 2026  
**Status:** Consolidated product and technical documentation baseline; not proof that proposed backend contracts are deployed.

This package consolidates the source project into five coordinated modules:

1. **Customer App** — requester identity, ambulance transport, home-service and rehabilitation discovery/booking, customer decisions, payment experiences where approved, and customer-visible status.
2. **Operations Dashboard** — one React + TypeScript workspace combining the former Customer Care and Team Lead responsibilities, including intake, verification, quotation, ambulance allocation, and provider coordination.
3. **Ambulance Driver App** — driver assignment visibility and ambulance trip execution; Operations alone owns ambulance allocation and reassignment.
4. **Admin Dashboard** — staff, fleet, platform configuration, provider onboarding/governance, pricing configuration, and oversight.
5. **Care Provider Mobile Apps** — two mobile app experiences: one for centre/organization staff and one for independent clinicians. Their implementation stack remains open.

## Documentation authority

The decisions and cross-module contracts in this folder govern how module documents should be interpreted. Module-specific files add detailed requirements. Suggested routes, table names, RPCs, status values, or integrations are target proposals unless they are explicitly verified against the deployed environment.

Customer Care and Team Lead are no longer separate target modules; their responsibilities and documentation are consolidated in `02_Operations_Dashboard/`. The prior connected-architecture and correction-register PDFs were not carried forward as authoritative artifacts because they predate the decisions recorded here. Their shared architecture material is replaced by the Markdown documents in this folder.

## Confirmed product decisions

- Providers are notified only after Operations has completed contact/verification and the customer has given recorded consent to share minimum necessary request details.
- Home services use a 10% platform share and 90% provider share of the service fee. Exact collection, settlement, payout, tax, refund, dispute, and invoice mechanics remain open.
- Rehabilitation is a platform connection/booking-coordination service with no platform commission. Platform payment processing is not in scope unless separately approved; the commercial and payment process with the centre requires clarification.
- The provider ecosystem includes organizations/clinics/rehabilitation centres and independent doctors, nurses, and other approved clinicians, with customer-facing filters and provider choice.
- Operations owns ambulance allocation, assignment creation/reassignment, and dispatch readiness. The Driver app reads the allocation and cannot create or change it; driver response and trip execution are separate actions.
- Operations is a React + TypeScript web dashboard.
- The provider experience has two mobile apps, one for centre staff and one for independent clinicians. The mobile technology stack is not selected in this package.
- Ambulance First stores service requests, provider/visit status, and a customer-visible summary only. Clinical notes and records remain with the provider and must not be added to platform schemas or views.

## Suggested reading order

1. `00_Project_Governance/confirmed_decisions_and_open_items.md`
2. `00_Project_Governance/cross_module_architecture.md`
3. `00_Project_Governance/shared_workflow_and_status_contract.md`
4. Module README and PRD, followed by architecture, sitemap, and screen inventory.

## Package contents

The five numbered module folders contain their full Markdown documentation sets. The package is a documentation blueprint; implementers must first verify the live database schema, RLS policies, RPC/Edge Function signatures, grants, status transitions, payment/provider integrations, and release policies.