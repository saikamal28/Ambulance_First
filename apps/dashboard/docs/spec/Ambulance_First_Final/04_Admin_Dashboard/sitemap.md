# Ambulance First — Admin Module Sitemap

**Frontend:** React + Vite + React Router (proposed)  
**Status:** Proposed route map only. Routes, screens, tables, RPCs and permissions remain unverified until checked against the deployed contract. Hide or disable features whose backend contracts are not verified. The separate provider mobile apps are outside this Admin route tree.

## 1. Route hierarchy

Routes below are relative to `/admin`. Dynamic IDs are stable, non-sensitive identifiers. Child routes may render as tabs or views rather than separate page loads.

```text
/admin
├── /login
├── /access-denied
├── /dashboard
│   ├── /alerts
│   └── /kpi/:metric
├── /search
├── /bookings
│   ├── /:bookingId
│   ├── /:bookingId/timeline
│   └── /:bookingId/exception
├── /staff
│   ├── /new
│   ├── /:staffId
│   ├── /:staffId/edit
│   ├── /:staffId/access
│   └── /provisioning-result
├── /fleet
│   ├── /new
│   ├── /:ambulanceId
│   ├── /:ambulanceId/edit
│   └── /:ambulanceId/driver
├── /providers
│   ├── /new
│   ├── /:providerId
│   ├── /:providerId/evidence
│   ├── /:providerId/listing
│   ├── /:providerId/team
│   ├── /fulfillment
│   └── /settlements                 # conditional: Finance/Legal + source contract
├── /quotations
│   ├── /:quotationId
│   └── /:quotationId/versions
├── /finance
│   ├── /overview
│   ├── /collections
│   └── /reconciliation
├── /pricing
│   ├── /rate-card
│   ├── /rate-card/preview
│   └── /rate-card/history
├── /reports
│   ├── /bookings
│   ├── /fleet
│   ├── /staff
│   ├── /quotations
│   └── /financial
├── /audit
│   ├── /:eventId
│   └── /exceptions
├── /notifications
├── /settings
│   ├── /profile
│   ├── /preferences
│   └── /system-status
└── * → /not-found
```

The provider `/settlements` route is not available by default: keep it absent or disabled unless an executed Finance/Legal contract, approved access policy, and verified accounting/payment source support it. No route implies payout timing, tax treatment, fund flow, refund or invoice rules.

## 2. Route-to-screen reconciliation

The accompanying screen inventory contains **48 planned screen-level views**. Routes can host several views (for example, quote detail and versions) and views can be tabs/dialogs; counts are not counts of unique URL strings.

| Screen IDs | Route(s) | Screen/view group |
|---|---|---|
| ADM-S01–S04 | `/login`, `/access-denied`, shell at `/dashboard`, `/search` | Access, shell and global search (4) |
| ADM-S05–S07 | `/dashboard`, `/dashboard/alerts`, `/dashboard/kpi/:metric` | Dashboard (3) |
| ADM-S08–S11 | `/bookings`, `/bookings/:bookingId`, `/:bookingId/timeline`, `/:bookingId/exception` | Booking oversight (4) |
| ADM-S12–S16 | `/staff`, `/staff/new`, `/staff/:staffId`, `/staff/:staffId/edit` and `/staff/provisioning-result` | Staff/access (5; access scope is detail/edit view) |
| ADM-S17–S21 | `/fleet`, `/fleet/new`, `/fleet/:ambulanceId`, `/fleet/:ambulanceId/edit`, `/fleet/:ambulanceId/driver` | Fleet master data (5; driver association is not booking allocation) |
| ADM-S22–S25 | `/quotations`, `/quotations/:quotationId`, `/:quotationId/versions`, `/finance/overview`, `/finance/collections` | Quotations and finance (4 screen groups; quote detail/version and finance/collections may be combined views) |
| ADM-S26–S29 | `/pricing/rate-card`, `/preview`, `/history` | Pricing/configuration (4 views; draft editor is a view of the rate card) |
| ADM-S30–S34 | `/reports`, `/reports/bookings`, `/fleet`, `/staff`, `/quotations`, `/financial` | Reports (5 screen groups; overview is selector and reports may share route layouts) |
| ADM-S35–S38 | `/audit`, `/audit/:eventId`, `/audit/exceptions`, `/notifications` | Audit, exceptions and notifications (4) |
| ADM-S39–S40 | `/settings/profile`, `/preferences`, `/system-status` | Settings/system (2 screen groups; profile and preferences may share a view) |
| ADM-S41–S48 | `/providers`, `/providers/new`, `/providers/:providerId`, `/providers/:providerId/evidence`, `/providers/:providerId/listing`, `/providers/:providerId/team`, `/providers/fulfillment`, `/providers/settlements` | Provider governance and conditional commercial oversight (8) |
| **Total** | — | **48 planned screen-level views** |

The route-to-screen table is a conceptual mapping, not a claim that route handlers exist. Check route parameter nesting and static-versus-dynamic route precedence when implementing. In particular, `/providers/fulfillment` and `/providers/settlements` must resolve as collection views, not provider IDs.

## 3. Primary navigation

1. Dashboard
2. Bookings
3. Staff
4. Fleet
5. Care Providers
6. Quotations
7. Finance
8. Pricing & Configuration
9. Reports
10. Audit & Exceptions
11. Notifications
12. Settings

The Admin navigation does **not** present separate current Customer Care or Team Lead workspaces. Their operational responsibilities are consolidated under Operations/Operators, which is not an Admin navigation item. Admin may inspect authorized persisted outcomes but does not perform Operations task execution or ambulance allocation. Provider centre-staff and independent-clinician mobile applications are separate products and are not embedded Admin workspaces.

Top bar: page title/breadcrumbs, optional global search, persisted notifications if available, data freshness/refresh indicator, Admin profile and sign-out. Avoid patient or clinical details in search and notifications.

### Navigation behavior
- Responsive collapsible sidebar and accessible mobile drawer.
- Highlight current route and support browser back/forward and direct deep links.
- Resolve session, Admin role and scope before protected content or provider data is rendered.
- Avoid patient names, clinical notes, consent contents and unnecessary personal data in URLs.
- Route guards are UX controls; backend authorization remains mandatory.
- Unverified routes/actions remain hidden or disabled and must not produce fake data.

## 4. Route access matrix

| Route | Access | Default posture |
|---|---|---|
| `/login` | Public | Authentication only |
| `/access-denied` | Authenticated users | Informational; no Admin queries |
| `/dashboard` and KPI/alerts | Admin, subject to policy | Read from verified sources |
| `/search` | Admin, subject to RLS | Read; approved secure search required |
| `/bookings` | Admin, subject to RLS | Read-only oversight; no allocation or customer decision |
| `/staff` | Admin | Read and controlled writes via trusted provisioning |
| `/fleet` | Admin | Controlled fleet master-data writes; no booking allocation/reassignment |
| `/providers` | Approved Admin/provider-governance permission | Controlled onboarding, evidence review, verify/publish/suspend and scopes |
| `/providers/fulfillment` | Approved Admin, subject to source and data policy | Read only; distinct provider dimension |
| `/providers/settlements` | Finance/Legal-approved role only | Conditional read; disabled absent approved contract and verified source |
| `/quotations` | Admin, subject to policy | Read/oversight; Operations/Operators prepares, customer decides |
| `/finance` | Approved financial access | Read by default; verified sources only |
| `/pricing` | Approved pricing access | Read/draft/activation only per contract |
| `/reports` | Admin | Read/export by policy; no unsupported revenue metrics |
| `/audit` | Approved audit access | Read-only, verified source |
| `/notifications` | Admin | Read/mark-read if supported; provider notification not triggered here |
| `/settings` | Admin | Limited preference/settings writes |

All provider-team requests must enforce organization/centre scopes server-side. Admin cannot access clinical notes. Provider notification is not available from Admin until the backend independently validates Operations verification and recorded customer consent.

Every query and mutation must be protected by RLS/grants/RPC authorization, not only React route guards.

## 5. Core user journeys

### 5.1 Admin login

```text
Open Admin URL
  → Restore/create Supabase session
  → Resolve trusted profile, role and permission scope
  → Authorized Admin?
      ├── No → Access denied
      └── Yes → Admin shell → Dashboard
```

If role/scope resolution fails, show retry/error state; never assume Admin or provider access.

### 5.2 Staff onboarding

```text
Staff directory → Add staff → Choose an approved staff category/role
 → Enter permitted identity/contact and role-specific fields
 → Validate → Trusted provisioning endpoint
 → Backend validates caller, payload, duplicate and assignment constraints
 → Create identity/profile/resource records according to verified contract
 → Refresh canonical directory → Staff detail/provisioning result
```

Operations/Operators is the consolidated current operational role. Provisioning must be safely recoverable and avoid duplicate records. Never display reusable passwords or claim success after partial failure.

### 5.3 Fleet registration and driver relationship

```text
Fleet → Add ambulance → Enter approved fields
 → Validate → Authorized repository/RPC
 → Backend checks permission, uniqueness, status and constraints
 → Refresh canonical record → Fleet detail
```

Fleet driver association is a master-data relationship and is not booking-specific ambulance allocation. Use only deployed schema fields and supported status values. Booking allocation/reassignment belongs to Operations/Operators; Driver cannot allocate/reassign.

### 5.4 Booking and provider-service oversight

```text
Bookings → Search/filter → Booking detail
 → Review booking, quote, payment, ambulance assignment, trip and provider status/fulfillment separately
 → Review persisted timeline and authorized customer-visible summary only
 → Operations-owned task or unresolved issue? Escalate to Operations/Operators/responsible provider
 → No Admin allocation, reassignment, quote decision, consent substitution or clinical-note access
```

Provider notification path is independently gated:

```text
Operations verification recorded AND customer consent recorded
  → backend validates both gates and provider scope
  → notify authorized provider with minimum necessary request data
```

A missing gate blocks notification. Do not expose clinical notes in the Admin view or provider payload. Admin must not decide a customer's quotation response or bypass the allocation gate.

### 5.5 Provider onboarding and governance

```text
Care Providers → Add provider → Select organization / independent clinician / centre staff
 → Submit approved identity, organization relationship and required evidence
 → Authorized reviewer checks credential/evidence record
 → Backend records supported verification outcome and audit evidence
 → Publish only after required checks; maintain category/specialty/service-area/listing
 → Assign least-privilege roles/scopes; suspend through verified controlled operation
```

Provider organizations include clinics and rehabilitation centres. Independent clinician accounts include doctors, nurses and therapists. Centre staff act within a provider organization. Admin scope controls do not grant access to provider clinical notes. Evidence types, mandatory credentials, statuses, taxonomy and transitions require product/legal and deployed-contract confirmation.

### 5.6 Provider settlement/commission review (conditional)

```text
Provider settlements route enabled only after Finance/Legal approval + verified data contract
 → display source and definitions; restrict access and export
```

Home-service commercial allocation: 10% platform share / 90% provider share. Rehabilitation: no platform commission; do not assume platform payment. No payout timing, tax, fund-flow, refund or invoice rules are defined. If a contract/source is absent, hide or disable the route and show no inferred balance or revenue metric.

### 5.7 Pricing change

```text
Pricing → Active rate card → Draft/edit if supported
 → Preview → Validate → Confirm/request approval if contract requires
 → Backend persists/activates → Show confirmed result
```

Do not imply version history or approval unless implemented. Preview must use the same verified calculation logic as quotation generation.

### 5.8 Reporting

```text
Reports → Select report/period → Validate period/timezone
 → Authorized server-side aggregation → Show definitions/freshness and separate dimensions
 → Optional authorized export
```

Missing data must be shown as unavailable, not zero. Provider status/fulfillment may be reported separately only from verified persisted sources. Do not produce unsupported revenue metrics.

### 5.9 Audit investigation

```text
Audit → Filter actor/action/entity/date → Event detail
 → Review persisted event → Escalate through approved process
```

If audit source is unavailable, show that limitation; never fabricate audit events.

## 6. Route and record rules

- Use stable IDs, not display names, in routes; validate route parameters.
- Do not put clinical details, notes, consent contents, tokens or unnecessary personal data in query strings.
- If a record is inaccessible, show a neutral page without leaking sensitive record existence.
- Never accept role, permission, organization, consent or verification claims from client-controlled route parameters.
- Keep booking, quotation, payment/invoice, ambulance assignment, trip, provider fulfillment, provider account/publication, fleet and staff statuses separate.
- Provider fulfillment status is its own dimension; do not fold it into booking, payment, ambulance assignment or trip state.
- Map only verified backend status values; unknown statuses receive a neutral label and no inferred actions.
- Platform/Admin provider data is limited to request, visit status and customer-visible summary. Clinical notes remain provider-side and inaccessible to Admin.
- Refresh canonical state after concurrent updates.

## 7. Global states

Every server-backed route must handle loading, empty results, query failure, session expiry, permission denied, missing/inaccessible record, stale/concurrent update, validation failure, mutation failure, network unavailable and unsupported backend capability. Provider flows additionally handle missing evidence, pending/failed verification, suspended/unpublished status and out-of-scope access only if those states are supported by the deployed contract. Provider notification remains blocked unless both required gates are persisted and validated. Conditional finance routes must remain unavailable when their contract/source gate is unmet.

## 8. Sitemap completion checklist

- Every navigation item maps to a protected route and screen view.
- Route/view count reconciles to 48 planned screens in `total_screens.md` (not 48 unique URL strings).
- Every protected route checks trusted session, role and scope.
- Every write action has a verified backend contract; every proposed table, RPC, route and payload is explicitly unverified until deployment check.
- Route identifiers are stable and non-sensitive; static provider routes precede dynamic IDs where necessary.
- Unsupported features are conditional or disabled; finance routes remain gated by Finance/Legal and source contracts.
- Operations/Operators owns operational verification, quotation preparation and ambulance allocation/reassignment; Admin does not execute these workflows and Driver cannot allocate/reassign.
- Provider notification is gated by Operations verification and recorded customer consent.
- Provider status/fulfillment remains separate from booking, quotation, payment, assignment and trip.
- Admin has no clinical-note access; provider applications remain separate and their exact stacks are open.
- Home-service share is 10% platform / 90% provider; rehabilitation has no platform commission and platform payment is not assumed. No payout/tax/fund-flow/refund/invoice rule or unsupported revenue metric is fabricated.
- High-impact actions require confirmation; unknown statuses never expose guessed transitions.
