# Confirmed Decisions and Open Items

**Revision date:** 2 November 2026  
**Authority:** Product-owner decisions supplied with the Operations package. Decisions below are treated as settled; unresolved implementation details remain explicitly open.

## 1. Confirmed decisions

| ID | Decision | Required consequence |
|---|---|---|
| D-01 | Customer Care and Team Lead responsibilities combine into one Operations/Operators dashboard. | No separate target Care or Team Lead workspace; preserve distinct capabilities and separation-of-duties controls inside Operations. |
| D-02 | A provider is notified only after Operations verification and recorded customer consent. | No provider notification on customer submit. Do not disclose health/request details before contact checks, verification, and consent. |
| D-03 | Home-service economics are 10% platform share and 90% provider share of the service fee. | Show customer the service total; explain provider net before commitment when applicable; do not conflate this split with an approved funds-flow or payout mechanism. |
| D-04 | Rehabilitation is a platform connection between customer and centre, with no platform commission. | No platform commission calculation for rehabilitation. Platform payment processing is not assumed. |
| D-05 | The provider ecosystem includes organizations/clinics/rehabilitation centres and independent clinicians, including doctors and nurses. | Customer-facing filters support provider type and relevant service attributes; the customer chooses a provider or uses an explicitly supported matching option. |
| D-06 | Operations owns ambulance allocation. | Operations creates, changes, and reassigns ambulance allocations; Driver reads the canonical allocation but cannot allocate or reassign. |
| D-07 | Operations uses React + TypeScript. | Type-safe contracts are preferred for workflow state and payloads; backend authority remains mandatory. |
| D-08 | There are two provider mobile apps: one for care-centre/organization staff and one for individual clinicians. | Treat these as separate user-facing app experiences; exact mobile stack is undecided. |
| D-09 | Platform clinical data is limited to the request, provider/visit status, and customer-visible summary. | Clinical notes, diagnosis, treatment plans, and full clinical records remain with the provider and are not stored in Ambulance First. |

## 2. Open decisions — do not silently assume

| ID | Open question / implementation dependency | Suggested owner |
|---|---|---|
| O-01 | Exact payment gate for each ambulance transport/service type: before reservation, assignment, dispatch, trip start, after completion, or not applicable. | Product, Operations, Finance |
| O-02 | Home-service collection flow, payment provider, fund custody, settlement timing, payout schedule, reconciliation, refunds, cancellations, disputes, invoice issuer, GST/TDS/tax treatment. The 10%/90% split is fixed; mechanics are not. | Finance, Legal, Platform |
| O-03 | Rehabilitation centre pricing, fee display, invoicing, and customer-to-centre payment/contract process. No platform commission is fixed. | Product, Operations, Finance, Legal |
| O-04 | Whether customers can request a specific provider, select “match me,” or use both, and what consent changes when an alternative is offered. | Product, Operations, Privacy |
| O-05 | Provider response window, reminder cadence, expiry rules, cancellation/reschedule policy, and escalation SLA. | Operations |
| O-06 | Provider verification criteria for organizations and independent clinicians, required evidence, renewals, suspension, and audit process. | Admin, Compliance, Legal |
| O-07 | Provider app technology stack, supported OS versions, authentication, MFA, and centre-member invitation lifecycle. | Platform, Security |
| O-08 | Provider legal status, clinical licensing, background checks, liability, insurance, and responsibility for provider-maintained clinical records. | Legal, Compliance |
| O-09 | Exact consent text, provider-recipient specificity, retention, withdrawal, and re-consent after request amendments. | Privacy, Legal, Product |
| O-10 | Operations role/capability IDs, organization/team/region scope, separation of duties, second approval thresholds, and whether verifier and quote issuer must differ. | Security, Operations |
| O-11 | Verification matrix by service category, contact outcomes, priority rules, and amendment/re-verification rules. | Operations, Product |
| O-12 | Deployed schema, canonical request identity, exact status dimensions/transitions, RPC/Edge Function contracts, idempotency keys, RLS/grants, and event names. | Backend, Platform |
| O-13 | Provider listing fields and filter facets (specialty, service area, languages, home visits, availability, verification label) and what information is public. | Product, Operations, Privacy |
| O-14 | Whether independent clinicians can also be ambulance crew and how that identity is separated. | Product, Admin |
| O-15 | Retention, deletion, legal hold, export, audit, location and notification policies across all modules. | Legal, Privacy, Security |

## 3. Safe default until open items close

If a relevant policy or backend contract is not approved, keep the feature hidden, read-only, or clearly marked unavailable. Do not infer consent, provider availability, assignment, payment success, payout, quote acceptance, visit completion, or clinical outcomes from a client response or local state. Show unknown and stale states explicitly.