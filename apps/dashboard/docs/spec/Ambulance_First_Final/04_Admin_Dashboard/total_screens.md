# Ambulance First — Admin Module Total Screens

**Frontend:** React + Vite (proposed; follow repository conventions)  
**Purpose:** Screen-level requirements for UI/UX, implementation and QA.  
**Scope:** **48 planned screen-level views**: the 40-view source baseline retained plus eight Care Provider administration views. A view may be a tab, dialog or route; the number is not the number of unique URLs. Conditional features require verified backend support and product sign-off. Proposed routes, schemas, APIs, RPCs and status values remain unverified until deployed-contract review.

## 1. Screen inventory

| Group | Screen IDs | Count |
|---|---|---:|
| Access and shell | ADM-S01–S04 | 4 |
| Dashboard | ADM-S05–S07 | 3 |
| Bookings | ADM-S08–S11 | 4 |
| Staff and access | ADM-S12–S16 | 5 |
| Fleet | ADM-S17–S21 | 5 |
| Quotations and finance | ADM-S22–S25 | 4 |
| Pricing and configuration | ADM-S26–S29 | 4 |
| Reports | ADM-S30–S34 | 5 |
| Audit, exceptions and notifications | ADM-S35–S38 | 4 |
| Settings/system | ADM-S39–S40 | 2 |
| Care Provider governance and conditional commercial oversight | ADM-S41–S48 | 8 |
| **Total** | **ADM-S01–S48** | **48** |

All 40 source views remain represented. Eight provider views are added. Booking, quotation, payment/invoice, ambulance assignment, trip, provider status/fulfillment, provider account/publication, fleet and staff are distinct dimensions. Do not infer statuses from these screen descriptions.

## 2. Access and shell

### ADM-S01 — Admin sign-in
**Purpose:** Authenticate using shared Supabase Auth.

**Fields:** Approved login identifier, password, submit button, recovery action only if supported.

**Actions:** Sign in, retry, recover account through supported flow.

**Validation:** Required fields, basic format, prevent duplicate submission.

**States:** Loading, invalid credentials, network failure, session restoration, role-resolution failure.

**Acceptance:** Only an authorized Admin enters the workspace.

### ADM-S02 — Access denied
**Purpose:** Inform authenticated users they lack Admin access.

**Content:** Neutral message and return/sign-out action.

**Rules:** No Admin-only queries; do not disclose protected record existence.

**Acceptance:** Direct URL navigation cannot expose Admin data.

### ADM-S03 — Admin application shell
**Purpose:** Shared application layout.

**Content:** Sidebar, top bar, breadcrumbs, page title, profile menu, sign-out and supported notification indicator.

**Actions:** Navigate, collapse sidebar, open profile menu, sign out.

**Acceptance:** Responsive, keyboard accessible and compatible with direct links. Navigation includes a consolidated Care Providers area but does not show separate current Customer Care or Team Lead workspaces. Operations/Operators is the single current operational role grouping; Admin is not its task-execution console.

### ADM-S04 — Global search
**Purpose:** Search permitted bookings, staff, fleet and quotations; provider records only if explicitly approved for search.

**Controls:** Search query, category filter, optional status filter and pagination.

**Validation:** Limit query length and apply server-side permission and scope filters; avoid clinical notes, consent contents and unnecessary personal data.

**States:** Loading, results, no results, query failure, permission denied.

**Conditional:** Requires an approved secure search strategy and verified provider search contract.

## 3. Dashboard

### ADM-S05 — Operations dashboard
**Purpose:** Show a high-level operational summary for governance and oversight, not task execution.

**Content:** Booking pipeline, active/completed trips, cancellations, fleet availability, staff counts, quotation/collection metrics only where verified, reporting period and last refresh. Provider status/fulfillment may appear as a separate sourced metric. No unsupported revenue metrics.

**Actions:** Change period, refresh, open KPI details.

**Validation:** Valid date range and explicit time zone.

**States:** Loading, no records, partial data, error and stale data.

**Acceptance:** A failed query is never represented as zero; separate status dimensions and metric definitions are clear.

### ADM-S06 — Alerts and exceptions summary
**Purpose:** Highlight verified unresolved issues.

**Content:** Issue category, severity where defined, related reference, created time and responsible role.

**Actions:** Open record or escalate if supported; operational work is escalated to Operations/Operators or the responsible owner.

**Conditional:** Requires a real alert/exception source; do not fabricate provider notifications or issue states.

### ADM-S07 — KPI drill-down
**Purpose:** Show records behind a dashboard metric.

**Content:** Metric definition, period, filters and paginated results.

**Actions:** Change filters, open record, return to dashboard.

**Acceptance:** Drill-down and KPI use matching filter/time-zone rules; unavailable data is not zero.

## 4. Booking oversight

### ADM-S08 — Booking registry
**Purpose:** Search canonical bookings/requests.

**Filters:** Booking reference, date range, known booking status and supported service category.

**Table:** Booking reference, permitted customer summary, requested date, booking status, quotation status and assignment/trip summary where available. Provider status/fulfillment, when relevant and persisted, is a separate field/dimension.

**Actions:** Search, sort, filter, paginate and open detail.

**Rules:** Do not merge status dimensions or show clinical notes; minimize patient data. Admin cannot allocate/reassign ambulances. Operations/Operators owns allocation; Driver cannot allocate/reassign.

### ADM-S09 — Booking detail / operational 360
**Purpose:** Inspect a booking across authorized lifecycle dimensions.

**Sections:** Request details; Operations verification/handover where persisted; quotation summary; payment/invoice only from approved source; ambulance assignment; trip details; provider status/fulfillment and customer-visible summary only where relevant; related events.

**Actions:** Open quotation, open resource/provider detail and review timeline. Escalate Operations-owned tasks rather than executing them.

**Rules:** Read-only by default; no customer-decision impersonation, unsupported override, allocation/reassignment, clinical note access or unsupported provider notification.

### ADM-S10 — Booking timeline
**Purpose:** Display persisted lifecycle events.

**Content:** Event/status, timestamp, actor where stored, previous/next state when available; preserve distinct booking, quotation, payment, assignment, trip and provider events.

**States:** Timeline available, no history recorded, data unavailable.

**Acceptance:** Missing events are not invented.

### ADM-S11 — Booking exception review
**Purpose:** Review an issue and determine escalation.

**Content:** Issue description, current canonical state, related records, responsible role and permitted next steps.

**Actions:** Open related record, escalate, execute exceptional action only if explicitly approved and supported by backend authorization.

**Validation:** Confirm current record state before any approved mutation. No Admin allocation, reassignment or customer quote decision by default.

## 5. Staff and access management

### ADM-S12 — Staff directory
**Purpose:** Browse staff records.

**Filters:** Search, staff category, role and account status.

**Table:** Staff name, category/role, account status, approved identifiers and relevant operational summary.

**Actions:** Search, filter, paginate, view and add staff.

**Role language:** Use Operations/Operators as the consolidated current operational role; do not present Customer Care or Team Lead as separate current roles/workspaces.

### ADM-S13 — Staff onboarding
**Purpose:** Create an authorized staff account and resource profile.

**Fields:** Staff category, name, approved contact details, required role-specific fields and qualifications if policy requires them.

**Actions:** Validate, submit and cancel.

**Validation:** Required fields, valid contact formats, role-specific requirements, duplicate detection and backend constraints.

**Rules:** Use trusted server-side provisioning; never expose reusable passwords. Do not assume multi-record creation is atomic unless guaranteed by backend.

### ADM-S14 — Staff detail
**Purpose:** Review one staff record.

**Content:** Profile, role, account status, qualification completeness where supported and relevant history according to policy.

**Actions:** Edit permitted details and review access status.

### ADM-S15 — Staff edit and status
**Purpose:** Update allowed staff fields or account state.

**Fields:** Editable profile fields, role selector only for authorized changes, account status and reason if required.

**Actions:** Save, cancel, suspend/reactivate if supported.

**Validation:** Permission checks, required fields, valid roles and active-assignment conflict checks.

**States:** Saving, success after persistence, validation failure, permission denied and concurrent conflict.

### ADM-S16 — Staff provisioning result
**Purpose:** Display onboarding outcome and recovery guidance.

**Content:** Success/failure, created record summary and safe error message.

**Rules:** Never claim success after partial failure; retries must avoid duplicates.

## 6. Fleet management

### ADM-S17 — Fleet registry
**Purpose:** View ambulance inventory.

**Filters:** Vehicle identifier, type, supported capability and status.

**Table:** Identifier/registration, type, capability, status and current driver.

**Actions:** Search, filter, add ambulance and open detail.

### ADM-S18 — Ambulance registration
**Purpose:** Register a fleet resource.

**Fields:** Approved vehicle identifier, registration details if required, vehicle category, capability/equipment and schema-approved metadata.

**Actions:** Validate, submit and cancel.

**Validation:** Required fields, supported values, uniqueness and backend constraints.

**Rules:** Do not invent database fields.

### ADM-S19 — Ambulance detail
**Purpose:** Inspect a fleet record.

**Content:** Vehicle identity, type/capability, current status, current driver and supported history.

**Actions:** Edit permitted metadata, open driver detail and related assignments if supported.

### ADM-S20 — Fleet edit/status
**Purpose:** Update permitted vehicle metadata or status.

**Fields:** Approved editable fields, current status, supported target status and reason if required.

**Actions:** Save, confirm and cancel.

**Validation:** Allowed transition, active-assignment constraints and backend authorization.

**States:** Pending, persisted success, conflict, permission denied and network error.

### ADM-S21 — Driver association/reassignment
**Purpose:** Maintain a vehicle-to-driver master-data relationship where the deployed contract supports it.

**Content:** Current driver, eligible drivers, relevant availability and impact warning.

**Actions:** Select driver, confirm association and cancel.

**Validation:** Stable IDs, driver eligibility, active-trip constraints and server-side validation.

**Rules:** Use verified canonical relationship, not display names. This is not booking-specific ambulance allocation. Operations/Operators owns booking allocation/reassignment; Drivers cannot allocate or reassign.

## 7. Quotations and finance

### ADM-S22 — Quotations registry
**Purpose:** Monitor quotations.

**Filters:** Booking reference, date range, supported quotation state and amount range if useful.

**Table:** Quotation reference/version, booking reference, amount/currency, state, validity and customer decision if persisted.

**Actions:** Filter, paginate and open detail.

**Rules:** Operations/Operators prepares quotations; Customer owns the decision. Admin does not prepare or accept/reject a quote.

### ADM-S23 — Quotation detail/version history
**Purpose:** Review quote contents and versions.

**Content:** Line items, total/currency, terms, validity, state and version history if persisted.

**States:** Available, no version history, data unavailable.

**Conditional:** Requires a real quotation/version schema. Do not infer downstream payment or provider settlement from quote values.

### ADM-S24 — Finance overview
**Purpose:** View verified commercial metrics only.

**Content:** Quoted value, accepted quotation value, invoiced amount, collected amount, outstanding amount and reporting period, each only when its source and definition exist. Provider commercial data appears only under approved Finance/Legal contract and verified accounting source.

**Validation:** Define each metric and source independently; distinguish quote, invoice, collection, provider share and platform share.

**Acceptance:** Accepted quotation value is never labelled as collected money. Do not invent revenue or provider settlement metrics.

### ADM-S25 — Collections/reconciliation
**Purpose:** Review payment discrepancies.

**Content:** Invoice/payment reference, recorded amount, payment state, outstanding balance and discrepancy details only where actual records support them.

**Actions:** Filter, open underlying record and escalate.

**Conditional:** Requires actual invoice/payment records and approved finance policy. No payout schedule, tax treatment, fund flow, refund or invoice rules are inferred for provider shares.

## 8. Pricing and configuration

### ADM-S26 — Active rate card
**Purpose:** View active pricing configuration.

**Content:** Supported service rates, components, currency, effective date and active state.

**Acceptance:** Values match verified backend pricing logic used by quotations.

### ADM-S27 — Pricing draft editor
**Purpose:** Prepare a pricing change.

**Fields:** Approved rate fields, effective date, change reason and schema-supported fields.

**Actions:** Validate, save draft and cancel.

**Validation:** Numeric bounds, currency, effective-date rules and required components.

**Conditional:** Enable only when draft persistence and authorization are supported.

### ADM-S28 — Pricing calculator/preview
**Purpose:** Preview representative costs.

**Inputs:** Service type, distance/approved pricing factors, equipment/crew components and surcharges/tax if applicable.

**Output:** Itemized estimate, total, currency and pricing source/version where persisted.

**Rules:** Use the same calculation logic as quotation generation and label estimates clearly; do not assume taxes or provider payout behavior.

### ADM-S29 — Pricing activation/history
**Purpose:** Confirm activation and inspect previous versions.

**Content:** Change summary, effective time, actor, version and approval if persisted.

**Actions:** Confirm activation and view history.

**Conditional:** Requires versioning, approval and authorization contracts.

## 9. Reports

### ADM-S30 — Reports overview
**Purpose:** Select report and period.

**Controls:** Report category, date range, time zone and supported filters.

**Content:** Metric definitions and freshness. Provider status/fulfillment may be an independent report dimension where supported.

### ADM-S31 — Booking performance report
**Purpose:** Analyze demand and booking outcomes.

**Content:** Booking counts, progression/completion, cancellations, trends and drill-downs.

**Validation:** Use canonical records and documented status definitions; do not merge provider fulfillment into booking outcomes.

### ADM-S32 — Fleet utilization report
**Purpose:** Review fleet availability and utilization.

**Content:** Fleet status counts and utilization duration only if reliable history exists.

### ADM-S33 — Staff/resource report
**Purpose:** Review operational capacity.

**Content:** Resource counts, assignments and workload summaries where supported.

**Privacy:** Avoid context-free employee rankings and unnecessary personal data.

### ADM-S34 — Quotation/financial report
**Purpose:** Review quotation funnel and approved financial measures.

**Content:** Quotation counts by supported state and separately defined financial metrics from confirmed sources. Provider settlement/revenue figures are excluded unless Finance/Legal approval and verified data contract exist; no unsupported revenue metric.

## 10. Audit, exceptions and notifications

### ADM-S35 — Audit registry
**Purpose:** Search persisted administrative events.

**Filters:** Actor, action, entity type, date range and outcome if stored.

**Table:** Timestamp, actor, action, target reference and outcome.

**Rules:** Read-only; requires a verified audit source.

### ADM-S36 — Audit detail
**Purpose:** Inspect one event.

**Content:** Actor/timestamp, action/target, safe before/after summary and correlation ID if available.

**Privacy:** Never expose secrets, clinical notes or full clinical payloads.

### ADM-S37 — Exceptions queue
**Purpose:** Review unresolved operational/system issues.

**Content:** Category, severity where defined, target record, creation time, owner and resolution state if persisted.

**Actions:** Open, filter and escalate if supported; operational work is routed to Operations/Operators or the responsible provider.

**Conditional:** Requires an approved exception model.

### ADM-S38 — Notifications
**Purpose:** Review Admin notifications.

**Content:** Category, timestamp, read/unread state and authorized target reference.

**Actions:** Open target and mark read if supported.

**Rules:** Requires a persisted source. This view does not authorize provider notification. Provider notification may occur only after Operations verification and recorded customer consent, enforced by backend; disclose minimum necessary request data.

## 11. Settings and system status

### ADM-S39 — Admin profile/preferences
**Purpose:** View permitted profile and interface preferences.

**Content:** Name/role, supported UI preferences and session controls.

**Rules:** No self-escalation or arbitrary role editing.

### ADM-S40 — System status
**Purpose:** Display non-sensitive system health.

**Content:** Backend connectivity, last refresh, build/version and integration health from an approved endpoint.

**Rules:** Never expose secrets, internal network details or raw stack traces. Without a health endpoint, show client connectivity only and label it accurately. Provider apps may be separate integrations; do not imply health telemetry exists unless sourced.

## 12. Care Provider governance and conditional commercial oversight

Provider populations are distinct: provider organizations (including clinics and rehabilitation centres), independent clinicians (including doctors, nurses and therapists), and centre staff within a provider organization. Centre staff and individual clinicians use separate provider mobile apps; their exact technology stacks remain open and are outside the Admin screen count. Admin supports governance/provisioning only, not provider clinical work.

### ADM-S41 — Provider directory
**Purpose:** Find and oversee provider records.

**Filters:** Provider type (organization, independent clinician, centre staff where appropriate), permitted identifier, verified category/specialty, service area and supported account/publication status.

**Table:** Provider name/organization, provider type, approved public listing summary, service area, supported status and last updated/reviewed time where persisted.

**Actions:** Search, filter, paginate, view detail and start onboarding.

**Privacy:** Do not expose clinical notes, unnecessary identity/credential material or unauthorized organization data. Organization boundaries must be enforced server-side.

**Conditional:** Directory fields and filters require deployed schema and taxonomy verification.

### ADM-S42 — Provider onboarding
**Purpose:** Initiate controlled onboarding for a provider organization, an independent clinician, or centre staff linked to an organization.

**Fields:** Provider type; approved identity/organization/contact fields; clinic or rehabilitation-centre information where applicable; centre relationship for staff; required evidence/credentials according to approved policy; category/specialty/service-area inputs only where taxonomy exists.

**Actions:** Save/submit via trusted provisioning flow, cancel and show safe result.

**Validation:** Role-specific requirements, duplicate detection, organization linkage, scope and backend constraints. Never expose reusable passwords or assume multi-record creation is atomic.

**Rules:** Submission does not equal verification or publication. Staff and clinician accounts must receive only their approved scopes.

### ADM-S43 — Provider profile, verification and publication status
**Purpose:** Review the governed provider profile and execute supported verify, publish or suspend decisions.

**Content:** Provider type, organization relationship, approved public profile, supported verification/publication/suspension status, decision reason and persisted audit/history if available.

**Actions:** Approve/record verification, publish, suspend or return for information only through authorized backend operations; confirm high-impact changes.

**Validation:** Current state, evidence prerequisites, actor permission, organization scope and applicable policy. Do not invent statuses or transitions.

**Rules:** Listing publication is distinct from request verification, visit fulfillment and clinical credentials; verifying a listing does not imply clinical-note access. No success without persistence.

### ADM-S44 — Evidence and credential review
**Purpose:** Inspect submitted provider/clinician/centre evidence and record a controlled review outcome.

**Content:** Permitted evidence metadata, type, status, expiry/review fields only where defined, reviewer and decision record if an approved audit source exists. Restrict access to sensitive documents.

**Actions:** Review, accept/reject/request correction through verified contract; record reason if required.

**Validation:** Reviewer authorization, evidence-to-provider association, minimum access, secure storage and audit controls.

**Conditional:** Credential requirements, evidence classes, legal review, expiry logic and storage contract require product/legal and deployed-contract confirmation. Do not imply credential verification absent documented review.

### ADM-S45 — Provider categories, specialties, service areas and listing
**Purpose:** Govern the provider's customer-facing discovery listing.

**Content:** Approved provider category, specialty, service area, service description and listing fields supported by the platform.

**Actions:** Edit permitted fields, preview, submit for publication or remove/unpublish if supported.

**Validation:** Approved taxonomy, field constraints, provider type eligibility, service-area validity and publication permissions.

**Rules:** Do not invent category/specialty enums or promise service availability from listing data. Listing publication is not the same as booking, payment or fulfillment status.

### ADM-S46 — Provider team and role/scope controls
**Purpose:** Provision and govern centre staff and clinician account access.

**Content:** Organization/centre association, account, assigned role, allowed service/data scope and status only as supported by contract.

**Actions:** Invite/provision, edit permitted scope, suspend/reactivate and review access history.

**Validation:** Least privilege, organization/centre boundary, no scope escalation, valid role and active assignment checks; backend authorization required.

**Rules:** Centre staff use the separate centre-staff mobile app; independent clinicians use a separate clinician app. Their technical stacks remain open. Admin role/scope controls do not grant clinical-note access; notes stay with provider.

### ADM-S47 — Provider status and fulfillment oversight
**Purpose:** Review provider request/visit status and fulfillment as a distinct operational dimension.

**Content:** Authorized request reference, provider assignment/reference where allowed, visit status, customer-visible summary, timestamps and source/freshness where persisted. Only request, visit status and customer-visible summary are within the platform clinical-data boundary.

**Actions:** Filter, inspect permitted status/summary, escalate to Operations/Operators or provider owner.

**Rules:** This is not a booking, quotation, payment, ambulance assignment or trip status. Do not combine, infer transitions or expose clinical notes. Admin does not perform provider service delivery or Operations task execution.

**Notification gate:** Provider notification is allowed only after Operations verification and recorded customer consent. Both are required and must be enforced server-side before any request data is disclosed; this screen cannot override missing gates.

**Conditional:** Requires verified provider-status source, authorization and consent/verification contracts.

### ADM-S48 — Provider settlement/commission oversight (conditional)
**Purpose:** Provide limited governance/oversight of provider commercial settlement only if an executed Finance/Legal contract and verified accounting/payment source authorize the view.

**Content:** At most contract-defined, source-backed commission/share and settlement data with explicit definitions. The stated home-service split is **10% platform share / 90% provider share**. Rehabilitation has **no platform commission**; do not assume platform payment for rehabilitation.

**Actions:** Read/filter/export only if explicitly authorized and supported; all write or payout controls remain absent unless a separately approved contract authorizes them.

**Rules:** Do not fabricate payout timing, tax treatment, fund flow, refund rules, invoice rules, collection state, balances, revenue or payment processing. A share ratio alone does not establish a payable, transaction, payout schedule or platform-held funds. No unsupported provider revenue metric may appear.

**Conditional/disabled by default:** Requires Finance/Legal-approved contract, role permissions, verified source/metric definitions, audit and privacy review. Without all gates, hide/disable this view and present no inferred figures.

## 13. Shared dialogs and reusable views

- Confirm sign-out.
- Confirm staff suspension/reactivation and role change.
- Confirm ambulance status change and fleet driver association (not booking allocation).
- Confirm pricing activation where supported.
- Confirm provider verification, publication, suspension, evidence decision and scope change where supported.
- Confirm settlement export only if approved; never expose an unapproved payout action.
- Unsaved changes warning; validation error summary; duplicate record warning.
- Mutation success/failure feedback only after backend result; conflict resolution.
- Date-range picker; narrow-screen filter drawer; export/privacy confirmation.
- Notification detail drawer; loading skeleton; empty state; error/retry state; stale-data banner; permission-denied state; session-expired prompt; record-not-found/inaccessible state.

## 14. Required states for every server-backed screen

| State | Expected behavior |
|---|---|
| Loading | Show progress; prevent duplicate actions |
| Empty | Explain that no matching records exist |
| Error | Show safe error and retry where appropriate |
| Permission denied | Do not leak protected data or provider organization membership |
| Stale data | Show last refresh and refresh action |
| Conflict | Refetch canonical record and request review |
| Validation error | Associate errors with fields |
| Network failure | Preserve safe input and allow retry |
| Partial data | Label unavailable values; do not substitute zero |
| Unknown status | Neutral label and no inferred action |
| Missing Operations verification or recorded customer consent | Block provider notification and data disclosure |
| Clinical-note content | Do not retrieve/render; fail closed if an upstream contract unexpectedly includes notes |
| Missing Finance/Legal settlement contract or data source | Keep commercial view/action disabled and show no inferred metrics |

## 15. Definition of done

Each screen is complete only when:
1. Authentication and route protection work on direct navigation and refresh.
2. Responsive layout and keyboard accessibility are tested.
3. Queries use verified schemas and appropriate pagination.
4. Loading, empty, error, permission and stale states are handled.
5. Sensitive data is minimized and excluded from URLs/logs; no Admin clinical-note access exists.
6. Mutations use verified backend contracts and authorization, including scope checks.
7. Success is shown only after persistence is confirmed.
8. Duplicate submissions and concurrent updates are tested.
9. Provider notification tests prove both Operations verification and recorded consent are required.
10. Provider status/fulfillment remains distinct from booking, quotation, payment, assignment and trip.
11. Conditional finance tests ensure Finance/Legal and data-source gates; no unsupported revenue or payment assumptions appear.
12. Relevant unit/component tests pass.
13. Relevant Playwright flows pass.
14. Conditional features have explicit backend/product sign-off and Finance/Legal sign-off where applicable.

## 16. Recommended implementation order

1. ADM-S01–S03: authentication, access control and shell.
2. ADM-S05, ADM-S08–S10, ADM-S12, ADM-S17, ADM-S22: read-only oversight with independent lifecycle dimensions.
3. ADM-S13–S16: staff management after provisioning verification.
4. ADM-S18–S21: fleet master-data writes after RLS/RPC verification; no Admin booking allocation.
5. ADM-S41–S46: provider onboarding, evidence review, role/scope and listings only after policy, consent, schema and authorization verification.
6. ADM-S47: provider status/fulfillment oversight after a verified source and data boundary; enforce notification gate.
7. ADM-S26–S29: pricing after quotation calculation alignment.
8. ADM-S30–S34: reports after source and metric definitions are approved.
9. ADM-S35–S38: audit, exceptions and notifications after persistence is verified.
10. ADM-S24–S25 and ADM-S40: finance/system status when source contracts exist.
11. ADM-S48: settlement/commission oversight only after Finance/Legal contract and accounting/payment source verification; otherwise leave disabled.
12. Finish security, privacy, accessibility and end-to-end testing.

## 17. Count and contract reconciliation

The 48-screen total is the 40 source baseline plus ADM-S41–S48 (eight provider views); no existing source screen was removed. Sitemap routes are proposed and may map multiple screen views to one URL. Verify every route, parameter, table, column, RPC, status, report source and permission against the deployed contract. Provider apps are two separate mobile applications—centre staff and independent clinicians—with exact technology stacks open. Admin remains governance/provisioning and oversight, not Operations task execution, ambulance allocation, customer quotation decisions, provider clinical delivery or clinical record editing.
