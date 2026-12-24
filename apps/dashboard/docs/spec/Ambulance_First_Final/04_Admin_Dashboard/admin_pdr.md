# Ambulance First — Admin Module PRD

**Frontend:** React + JavaScript (JSX) + Vite (proposed; follow the target repository)  
**Backend:** Existing Supabase project (deployed schema and contracts unverified)  
**Audience:** Product, Operations, UI/UX, Frontend, Backend, QA, Security, Finance and Legal  
**Status:** Detailed product specification. Every proposed screen, route, table, RPC, report, permission and integration remains subject to deployed-contract verification before use.

## 1. Product overview

Ambulance First is a role-based ambulance booking and medical transportation platform. Customers submit requests and decide on quotations. **Operations/Operators is the consolidated operational role** responsible for request verification, customer coordination, quotation preparation, operational handover and ambulance allocation. Drivers execute assigned trips. Care Providers deliver eligible services through separate mobile applications: one for centre staff and one for independent clinicians. Doctors, nurses and therapists retain their clinical information within the provider's authorized systems. Admin provides platform-wide governance and provisioning for staff, fleet, configuration, provider listings and access, reporting, and audit.

The Admin module is a **governance, provisioning and oversight workspace**. It is not the Operations workspace and does not execute operational tasks, allocate or reassign ambulances, prepare or decide customer quotations, edit clinical records, or replace customer/provider workflows. All modules must use canonical records and independently authorized service boundaries. The technology stack of either provider mobile application is open; do not infer it from the Admin frontend stack.

## 2. Product objectives

- Provide a verified-data overview of bookings, trips, staff and fleet.
- Provision and manage authorized staff securely, including role and account lifecycle controls.
- Maintain ambulance records and supported operational status without taking over Operations allocation.
- Search and inspect canonical bookings without duplicating records or conflating lifecycle dimensions.
- Monitor quotations and financial information from verified sources only.
- Maintain approved pricing and platform configuration only through authorized, verified backend contracts.
- Govern provider organizations, independent clinicians and centre staff; review evidence, credentials, publication, scope and listings.
- Monitor provider status and fulfillment as a separate dimension when persisted sources support it.
- Produce accurate operational, provider and financial reports only when definitions and sources are verified.
- Provide auditable, permission-controlled administrative operations.

## 3. Admin responsibilities

### 3.1 Staff and access management
- Onboard Drivers, Doctors and Operations/Operators staff, associate authentication accounts with correct staff profiles, and update permitted details and account status.
- Manage role assignments only through trusted backend operations and verify role-specific fields.
- Prevent deactivation or role changes when they would leave active assignments or responsibilities unresolved.
- Review qualification information where stored and permitted; record privileged changes through the approved audit mechanism.
- Never expose passwords, authentication secrets or unnecessary personal information.

### 3.2 Fleet management
- Register ambulances and maintain approved vehicle information, supported capability and operational status.
- View fleet availability and existing driver relationships, and preserve historical booking/fleet relationships.
- Validate driver associations, active-trip constraints, uniqueness and supported status transitions through authorized backend operations.
- Admin fleet master-data maintenance does not authorize booking-specific ambulance allocation or reassignment. Operations/Operators owns that work; Drivers cannot allocate or reassign ambulances.

### 3.3 Booking and operational oversight
- Search and inspect canonical bookings and review booking progress, quotation state, assignment, trip status and provider status/fulfillment separately where relevant.
- Identify stalled or inconsistent workflows only when reliable persisted data supports detection; review lifecycle events and escalate to Operations/Operators or the responsible party.
- Admin is read-only by default for booking operations. No routine verification, customer contact, quotation preparation, allocation, reassignment, driver trip progression, cancellation, override or customer quote decision is performed through Admin. Any exceptional booking action requires explicit policy authorization and a verified backend contract; no UI-only bypass is allowed.

### 3.4 Care Provider administration
- Administer three distinct provider populations: **provider organizations** (including clinics and rehabilitation centres), **independent clinicians** (including doctors, nurses and therapists), and **centre staff** acting under an organization.
- Support onboarding, evidence submission/management, credential review and recorded verification decisions. Enable publication only after all required evidence and authorized checks are complete; support suspension through controlled, audited operations.
- Manage provider category, specialty, service area and customer-facing listing information using approved fields and controlled publication. Preserve organization-to-centre-staff relationships and distinguish independent clinician accounts from centre staff accounts.
- Apply least-privilege role and scope controls, including organization/centre boundaries and permitted service or data access. Do not infer clinical privileges from an Admin role or a listing category.
- Provider communication/notification is permitted **only after Operations has verified the request and customer consent is recorded**. A matching provider, published listing or provider availability alone is not authorization to notify or disclose request data.
- Platform clinical-data limit is strictly: **request, visit status and customer-visible summary only**. Clinical notes remain with the provider. Admin has no clinical-note access, must not store clinical notes, and must not provide clinical-record editing or note-search interfaces.

### 3.5 Provider commercial oversight (conditional)
- Home-service commercial allocation is specified as **10% platform share / 90% provider share**. This is a share ratio only; it does not define payout timing, taxes, fund flow, refunds, invoice treatment or payment processing.
- Rehabilitation has **no platform commission**. Do not assume platform-collected payment or platform settlement for rehabilitation.
- Any settlement, commission ledger, finance view, export, write, or provider-visible balance is conditional on an executed Finance/Legal-approved contract and verified payment/accounting source. Until then, show no inferred payout schedule, tax handling, gross/net revenue, due amount or fabricated revenue metric; disable unsupported finance actions.

### 3.6 Financial and quotation oversight
- Review quotations and versions where persisted; distinguish quotation amounts from invoices, collected payments and outstanding balances.
- View invoices, payments and financial reports only if authoritative persisted sources and approved access exist. Identify discrepancies without silently changing financial records.
- Maintain pricing configuration only through approved backend contracts and the same verified calculation logic as quotation generation.

### 3.7 Reports and audit
- Review booking, fleet, staff, provider-status/fulfillment and quotation performance from verified datasets with explicit metric definitions, time zone and generation time.
- View financial reports only from verified financial sources and approved metric definitions; do not infer platform revenue from quotation values or provider shares.
- Review persisted administrative audit events read-only, investigate exceptions and escalate to responsible owners.
- Export information only when authorized, with privacy controls and minimum necessary data.

## 4. Role ownership boundaries

| Role | Primary responsibility | Admin boundary |
|---|---|---|
| Customer | Submit a request and accept/reject a quotation; provide consent where applicable | Admin must not impersonate customer choices or infer consent |
| Operations/Operators | Verify requests, coordinate customer communication, prepare quotations, hand over work and allocate/reassign ambulances | Admin governs and oversees; does not execute these tasks. Drivers cannot allocate or reassign |
| Driver | Execute assigned trips and permitted trip progression | Admin does not rewrite trip history; Driver cannot allocate/reassign |
| Provider organization | Deliver and manage services through authorized organization workflows | Admin governs organization, access and listing; no clinical-note access |
| Independent clinician | Deliver authorized individual services through the separate clinician app | Admin manages onboarding/scope and provider listing; clinical notes remain with clinician/provider |
| Centre staff | Perform authorized centre/provider work within assigned organization and scope | Admin provisions and scopes accounts; no implied clinical access |
| Admin | Staff and provider governance/provisioning, fleet master data, approved configuration, reporting and audit | Privileged actions remain least-privilege, conditional and backend-enforced |

## 5. Booking and service lifecycle

Conceptual customer/ambulance workflow:

`Customer submits request → Operations/Operators verifies and coordinates → Operations/Operators prepares quotation → Customer accepts or rejects → Operations/Operators allocates eligible ambulance after the applicable acceptance gate → Driver executes trip → trip completes`

For provider services, any provider notification follows this additional gate: `Operations/Operators verifies request + recorded customer consent → only then may an authorized provider be notified`. Provider request/visit status and customer-visible summary are separate from the booking, quote, payment, ambulance assignment and trip dimensions. Exact states, relationships, consent evidence and transitions must be verified against deployed contracts; no new status enum is implied here.

### Critical rules
- One canonical booking/request must be shared across modules; do not create shadow booking records.
- Operations/Operators owns request verification, customer coordination, quotation preparation and ambulance allocation/reassignment.
- Driver executes assigned trips and cannot allocate or reassign ambulances.
- Customer owns quotation acceptance/rejection and consent choices.
- Allocation respects the applicable quotation acceptance gate and eligibility constraints.
- Provider notification requires both Operations verification and recorded customer consent.
- Provider status/fulfillment is its own dimension and must not be conflated with booking, quote, payment, ambulance assignment or trip status.
- Platform data is limited to request, visit status and customer-visible summary. Clinical notes remain with the provider and are inaccessible to Admin.
- Admin does not bypass these rules through a frontend-only control.

## 6. Functional requirements

Priority: P0 = release-blocking; P1 = important; P2 = later enhancement. Features with unverified contracts remain read-only, conditional or disabled.

### Authentication and authorization
- **ADM-AUTH-01:** Authenticate through shared Supabase Auth.
- **ADM-AUTH-02:** Resolve authoritative roles and permissions from a trusted profile/claims source.
- **ADM-AUTH-03:** Restrict Admin routes and data to authorized Admin users.
- **ADM-AUTH-04:** Handle session restoration, expiration and sign-out.
- **ADM-AUTH-05:** Deny access when role resolution fails or permission is absent.
- **ADM-AUTH-06:** Clear sensitive cached data on sign-out or role change.

### Dashboard
- **ADM-DASH-01:** Display KPIs only from persisted, authorized data with documented definitions.
- **ADM-DASH-02:** Support reporting-period filters and show time zone.
- **ADM-DASH-03:** Link KPIs to authorized underlying records.
- **ADM-DASH-04:** Distinguish zero results from failed/unavailable data.
- **ADM-DASH-05:** Display operational/provider alerts only when a reliable source exists; do not invent revenue metrics.

### Staff
- **ADM-STAFF-01:** Search/filter staff by permitted identifiers, role and status.
- **ADM-STAFF-02:** View staff details with minimum necessary personal data.
- **ADM-STAFF-03:** Create staff through a trusted provisioning endpoint.
- **ADM-STAFF-04:** Validate role-specific fields and permitted Operations/Operators role assignment.
- **ADM-STAFF-05:** Prevent duplicate accounts and resource profiles.
- **ADM-STAFF-06:** Update permitted profile and account fields.
- **ADM-STAFF-07:** Audit sensitive changes.
- **ADM-STAFF-08:** Never expose passwords or authentication secrets.

### Fleet
- **ADM-FLEET-01:** List and filter ambulances.
- **ADM-FLEET-02:** Register vehicles using verified schema fields.
- **ADM-FLEET-03:** View vehicle details and current driver relationship.
- **ADM-FLEET-04:** Change supported status through authorized backend operations.
- **ADM-FLEET-05:** Validate driver association and active-trip constraints.
- **ADM-FLEET-06:** Refresh canonical state after mutations.
- **ADM-FLEET-07:** Do not allocate or reassign an ambulance from Admin; Operations/Operators owns allocation and Driver has no allocation permission.

### Bookings and provider fulfillment
- **ADM-BOOK-01:** Search and paginate canonical bookings/requests.
- **ADM-BOOK-02:** View booking details and authorized related operational records.
- **ADM-BOOK-03:** Separate booking, quotation, payment/invoice, assignment, trip and provider status/fulfillment dimensions.
- **ADM-BOOK-04:** Display persisted lifecycle history when available.
- **ADM-BOOK-05:** Disable unsupported override, cancellation, allocation and reassignment actions.
- **ADM-BOOK-06:** Never accept/reject a quotation or supply customer consent on a customer's behalf.
- **ADM-BOOK-07:** Expose provider notification only after verified Operations status and recorded customer consent, enforced server-side.
- **ADM-BOOK-08:** Limit platform clinical data to request, visit status and customer-visible summary; no clinical-note access or editing for Admin.

### Care Provider administration
- **ADM-PROV-01:** Maintain distinct records and onboarding paths for provider organizations, independent clinicians and centre staff.
- **ADM-PROV-02:** Capture and review evidence/credentials using verified fields; record reviewer, decision and time only where an approved persisted audit source supports it.
- **ADM-PROV-03:** Permit verify, publish and suspend transitions only through authorized backend contracts and supported policy.
- **ADM-PROV-04:** Manage provider category, specialty, service area and listing content with controlled publication and verified taxonomy/fields.
- **ADM-PROV-05:** Provision role/scope controls for independent clinicians and centre staff, enforce organization/centre boundaries and least privilege.
- **ADM-PROV-06:** Keep provider app experiences separate: one mobile app for centre staff and one for individual clinicians. Their exact technology stacks are open decisions and outside this Admin spec.
- **ADM-PROV-07:** Provider notification requires verified Operations request and recorded customer consent; no premature disclosure or notification.
- **ADM-PROV-08:** Keep provider fulfillment/status independent of booking/quote/payment/trip statuses and display only persisted verified states.
- **ADM-PROV-09:** Any commission/settlement interface is conditional on Finance/Legal contract and verified ledger/source. Home services use 10% platform share / 90% provider share; rehabilitation has no platform commission. Do not infer payout timing, tax, fund flow, refunds, invoice rules or platform payment for rehabilitation.
- **ADM-PROV-10:** Admin cannot view or edit provider clinical notes. Platform retains only request, visit status and customer-visible summary.

### Quotations and finance
- **ADM-FIN-01:** Review quotations and versions where available.
- **ADM-FIN-02:** Distinguish quoted, accepted, invoiced, collected and outstanding amounts.
- **ADM-FIN-03:** Use verified financial sources and documented metric definitions.
- **ADM-FIN-04:** Restrict financial writes to explicit permissions.
- **ADM-FIN-05:** Do not treat accepted quotation value as money collected.
- **ADM-FIN-06:** Provider settlement/commission oversight is conditional on Finance/Legal-approved contract and verified accounting/payment data; no assumptions on payout timing, taxes, fund flow, refund/invoice handling or unsupported revenue metrics.

### Pricing and configuration
- **ADM-PRICE-01:** Read active pricing/configuration only from a verified source.
- **ADM-PRICE-02:** Edit drafts only when backend support and permission exist.
- **ADM-PRICE-03:** Validate rates, ranges, currency and effective dates.
- **ADM-PRICE-04:** Use the same calculation logic as quotation generation.
- **ADM-PRICE-05:** Preserve historical values where versioning exists.
- **ADM-PRICE-06:** Never claim approval/version history without persisted evidence.

### Reporting and audit
- **ADM-REPORT-01:** Filter reports by period, status and supported category, including provider status/fulfillment only when defined and persisted.
- **ADM-REPORT-02:** Include definitions, time zone and generation timestamp.
- **ADM-REPORT-03:** Apply permissions to exports and minimize personal/clinical data.
- **ADM-REPORT-04:** Do not produce unsupported provider revenue, commission, payout, tax or collections metrics.
- **ADM-AUDIT-01:** Read audit events from a verified source.
- **ADM-AUDIT-02:** Display actor, action, target and timestamp when available.
- **ADM-AUDIT-03:** Prevent audit event editing/deletion from the Admin UI.

## 7. Permissions model

Exact database roles, claims, scopes and policies must be confirmed against deployment. Permission labels below define intended behavior, not deployed grants.

| Capability | Default Admin access | Restriction |
|---|---|---|
| Operational dashboard | Allow where authorized | RLS and data policy apply; verified metrics only |
| View bookings/requests | Allow where authorized | Minimize personal data; no clinical notes |
| Staff provisioning | Controlled allow | Trusted endpoint validates caller and role |
| Change staff roles | Controlled | Audit, scope and active-assignment checks |
| Register/update fleet master data | Controlled | Verified schema and backend operation |
| Change fleet status | Controlled | Validate active assignments |
| Allocate/reassign ambulance | Deny | Operations/Operators owns; Driver cannot allocate/reassign |
| Create/edit quotations | Deny by default | Operations/Operators ownership |
| Accept/reject quotation or record consent | Deny | Customer ownership |
| Update trip status | Deny by default | Driver ownership |
| Provider onboarding, evidence review, verification, publishing/suspension | Controlled/conditional | Authorized Admin scope, verified contract, audit and policy |
| Manage provider listing/category/specialty/service area | Controlled/conditional | Verified taxonomy, backend contract and publish controls |
| Manage provider team roles/scopes | Controlled/conditional | Least privilege, organization boundary and audit |
| Notify provider | Deny until gates pass | Operations verification AND recorded customer consent; server-side enforcement |
| View provider status/fulfillment | Conditional read | Persisted non-clinical data only; separate dimension |
| View/edit clinical notes | Deny | Provider-retained; Admin has no clinical-note access |
| View financial/provider settlement data | Conditional | Approved access; Finance/Legal contract and verified source |
| Change pricing | Conditional | Approved permission and backend contract |
| Read audit records | Allow where authorized | Read-only and verified source |
| Delete audit history | Deny | No UI operation |
| Export sensitive data | Conditional | Explicit policy, access checks and minimization |

**Security rule:** React route guards and hidden buttons are not security boundaries. RLS, grants, RPC authorization and Edge Function authorization must enforce access and cross-organization scope.

## 8. Non-functional requirements

### Security and privacy
- Never expose Supabase service-role credentials in browser code; use only a public anon/publishable key in React.
- Apply RLS to protected data and validate privileged mutations server-side.
- Minimize patient data in lists, URLs, analytics, error monitoring and logs.
- Do not query, cache, export or expose clinical notes through Admin; do not store them in localStorage or platform Admin records.
- Enforce organization/centre and independent-clinician access boundaries on the server.
- Provider notification and request disclosure must be authorized only after Operations verification and recorded customer consent.
- Record privileged actions through a trusted audit writer where available.

### Reliability
- Handle network failure, stale sessions and concurrent updates.
- Do not retry non-idempotent writes blindly; use idempotency only where supported.
- Refetch canonical data after mutations and do not show success before backend confirmation.
- Represent missing/unavailable data as unavailable, not zero or inferred state.

### Accessibility and performance
- Use semantic HTML and keyboard-accessible controls, visible focus and readable status labels.
- Paginate/filter large tables on the server.
- Target WCAG 2.2 AA where practical.

## 9. Dependencies and open decisions

Before enabling production reads/writes or provider integrations, confirm:
1. Live tables, columns, constraints, foreign keys, status values and canonical relationships.
2. Admin role resolution, provider roles/scopes, RLS policies and cross-organization boundaries.
3. Staff provisioning endpoint, payload and suspension/role-change policy.
4. Fleet mutation RPCs, valid status values and Operations-owned allocation contract.
5. Audit event source, writer, fields and retention.
6. Pricing schema and shared quotation calculator.
7. Invoice/payment sources and accounting definitions.
8. Finance/Legal-approved provider contracts for home-service split and any settlement/commission UI; no payout, tax, fund-flow, refund or invoice treatment is specified here.
9. Provider organization/clinician/centre-staff onboarding, credential/evidence requirements, verification and publication criteria.
10. Provider category/specialty/service-area taxonomy, listing policy and supported provider status/fulfillment source.
11. Consent evidence, Operations verification source, notification authorization and minimal data payload.
12. Provider app identity, API boundaries, security model and exact technology stacks (open; do not assume).
13. Clinical-data boundaries and enforcement that notes remain provider-side and inaccessible to Admin.
14. Approved booking exception permissions, if any; export and retention policies.

## 10. Acceptance criteria

- Admin can authenticate; unauthorized users cannot access protected data.
- Records and KPIs come from persisted, authorized data and metric definitions.
- Staff provisioning uses trusted backend operations and safe recovery.
- Fleet operations respect valid statuses and assignment constraints; Admin does not allocate/reassign ambulances and Driver cannot do so.
- Booking lifecycle and customer decision/consent rules are not bypassed.
- Provider organizations, independent clinicians and centre staff have distinct onboarding, evidence, verification, publication, suspension and scope controls, subject to verified contracts.
- Provider notification is impossible until Operations verification and recorded customer consent both exist.
- Provider status/fulfillment is independently represented and never merged with booking, quote, payment, assignment or trip status.
- Admin cannot access or edit clinical notes; platform data is limited to request, visit status and customer-visible summary.
- Home-service share is expressed only as 10% platform / 90% provider; no unsupported payout, tax, fund-flow, refund or invoice rules appear. Rehabilitation has no platform commission and no assumed platform payment.
- Financial metrics have defined, verified sources; no unsupported revenue metrics are displayed.
- Audit claims reflect actual implementation.
- Loading, empty, error, stale, permission and conflict states are tested.
- No service-role key or unnecessary patient/clinical data is exposed.
- Unit, integration and end-to-end tests pass.

## 11. Implementation boundary

This PRD defines intended Admin governance and provisioning behavior; it does not assert that any proposed screen, table, route, status, RPC, report, notification, mobile app integration, permission or contract already exists. Proposed database tables, API/RPC names, routes and payloads remain **unverified placeholders until checked against the deployed schema and backend contract**. Verify repository and deployment before enabling each capability. Provider applications are separate mobile apps for centre staff and individual clinicians; their exact stacks are open. Admin is not an Operations task-execution console, a customer quote-decision surface, or a clinical record editor.
