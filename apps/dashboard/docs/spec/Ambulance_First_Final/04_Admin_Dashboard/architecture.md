# Ambulance First — Admin Module Architecture

**Status:** Proposed architecture. Supabase schema, routes, tables, RPCs, permissions and integration contracts described below are not verified until checked against deployment.

## 1. Technology stack

- **Admin frontend:** React + JavaScript (JSX), Vite, React Router.
- **Backend client:** `@supabase/supabase-js`, reusing repository conventions and existing clients.
- **Server state:** TanStack Query (proposed).
- **Forms/validation:** React Hook Form + Zod (proposed).
- **Testing:** Vitest, React Testing Library and Playwright (proposed).
- **Quality:** ESLint + Prettier (proposed).
- **Backend:** Existing Supabase project; deployed schema and contracts are unverified.
- **Provider clients:** Two separate mobile applications are required—one for centre staff and another for independent clinicians. Their exact frameworks, languages and technology stacks are open decisions. They are not part of the Admin web frontend and must not be assumed to share its stack.

Follow the target repository's established conventions. Avoid introducing multiple UI libraries without a clear need.

## 2. Architecture principles

1. Supabase remains the source of truth only for records actually present in the deployed model.
2. RLS, grants and server-side authorization enforce every permission and scope.
3. React route guards are not a security boundary.
4. UI state is not proof of persistence; high-impact operations require backend confirmation.
5. Use canonical records and stable IDs; do not create shadow booking or provider records.
6. Minimize patient and clinical data. Platform/Admin clinical-data limit: request, visit status and customer-visible summary only.
7. Clinical notes remain with the provider; Admin has no clinical-note access, query, cache, export or editing path.
8. Never expose service-role keys in the browser.
9. Do not optimistically change high-impact workflow statuses.
10. Do not invent schema columns, status enums, RPC signatures, route contracts or ledger semantics.
11. Disable writes and conditional finance until backend, product and (where required) Finance/Legal contracts are verified.
12. Operations/Operators owns request verification, customer coordination, quotations and ambulance allocation/reassignment. Admin oversees; Driver cannot allocate/reassign.
13. Provider notification is gated by both Operations verification and recorded customer consent.
14. Provider status/fulfillment remains a separate dimension from booking, quotation, payment/invoice, ambulance assignment and trip.

## 3. System architecture

```mermaid
flowchart TB
  ADMIN[Admin governance web / React]
  AUTH[Supabase Auth and trusted role resolution]
  ROUTES[Protected Admin routes and feature pages]
  QUERY[TanStack Query]
  API[Admin API / repository]
  DB[(Supabase PostgreSQL — deployed contract to verify)]
  RLS[RLS, grants, constraints and scope checks]
  RPC[Authorized RPC functions — proposed only]
  EDGE[Trusted Edge Functions — proposed only]
  OPS[Operations / Operators]
  DRIVER[Driver]
  CUSTOMER[Customer]
  ORGAPP[Separate provider-centre-staff mobile app]
  CLINAPP[Separate independent-clinician mobile app]
  PROVIDER[Provider-controlled clinical records / notes]
  CONSENT[Recorded customer consent + Operations verification gate]

  ADMIN --> AUTH
  ADMIN --> ROUTES
  ROUTES --> QUERY
  QUERY --> API
  API --> DB
  API --> RPC
  API --> EDGE
  DB --> RLS
  RPC --> DB
  EDGE --> DB
  OPS --> DB
  DRIVER --> DB
  CUSTOMER --> DB
  ORGAPP --> DB
  CLINAPP --> DB
  ORGAPP --> PROVIDER
  CLINAPP --> PROVIDER
  OPS --> CONSENT
  CUSTOMER --> CONSENT
  CONSENT -->|both conditions verified| EDGE
  EDGE -->|minimum authorized request data only| ORGAPP
  EDGE -->|minimum authorized request data only| CLINAPP
```

The diagram is conceptual; it does not assert deployed tables, direct mobile-to-database access, APIs or notification transport. Provider clinical records remain provider-controlled. Platform persistence and Admin access are limited to request, visit status and customer-visible summary. Provider notifications/data disclosure must be blocked server-side until Operations verification and recorded consent are both confirmed.

## 4. Domain ownership

| Domain | Owner | Admin boundary |
|---|---|---|
| Customer request/profile and quote decision | Customer | Authorized oversight; no impersonation or inferred consent |
| Request verification and customer coordination | Operations/Operators | Admin may inspect verified persisted state; does not execute routine work |
| Quotation preparation | Operations/Operators | Admin oversight only by default |
| Ambulance allocation/reassignment | Operations/Operators | No Admin execution by default; Driver cannot allocate/reassign |
| Trip status/location | Driver | Monitor authorized state; no history rewriting |
| Provider organization/clinician/centre-staff onboarding and access | Admin governance plus provider operational ownership | Controlled provisioning, evidence/credential review, verification, publish/suspend and scope controls; verified APIs only |
| Provider listing taxonomy/content | Admin governance | Manage approved category, specialty, service-area and listing data only through verified contracts |
| Provider service delivery and clinical notes | Provider organization or independent clinician | Notes remain provider-side; Admin has no clinical-note access |
| Provider request/visit status/customer-visible summary | Provider workflow with narrowly scoped platform data | Separate provider fulfillment dimension; no clinical notes |
| Provider notification | Operations verification + recorded customer consent; server-side notification contract | No Admin-triggered notification before both gates; minimum necessary data only |
| Staff provisioning | Admin | Trusted backend operation, auditable, least privilege |
| Fleet master data | Admin | Approved vehicle registration/maintenance; no booking-specific allocation |
| Pricing/configuration | Approved Admin/Finance policy | Contract-bound writes and shared quotation logic |
| Provider settlement/commission | Conditional; Finance/Legal and verified accounting source | Home-service split only: 10% platform / 90% provider; rehab no platform commission; no invented payout or payment rules |
| Audit/reports | Admin/authorized oversight | Read trusted records, no unsupported metrics |

## 5. Suggested project structure

Proposed structure only; adapt to the repository and actual backend contract.

```text
admin-web/
  index.html
  package.json
  vite.config.js
  .env.example
  src/
    main.jsx
    app/
      App.jsx
      router.jsx
      providers.jsx
      auth/
        AuthProvider.jsx
        RequireAuth.jsx
        RequireRole.jsx
        PermissionGate.jsx
    components/
      layout/
        AdminLayout.jsx
        Sidebar.jsx
        Topbar.jsx
        Breadcrumbs.jsx
      feedback/
        LoadingState.jsx
        EmptyState.jsx
        ErrorState.jsx
        PermissionDenied.jsx
        StaleDataBanner.jsx
        ConfirmDialog.jsx
      data-display/
        DataTable.jsx
        Pagination.jsx
        FilterBar.jsx
        StatusBadge.jsx
    features/
      dashboard/{api,hooks,pages}/
      bookings/{api,hooks,pages}/
      staff/{api,domain,hooks,pages}/
      fleet/{api,domain,hooks,pages}/
      providers/
        api/providersApi.js       # proposed contract only
        domain/providerSchemas.js # fields/taxonomy require verification
        hooks/useProviders.js
        pages/ProviderDirectoryPage.jsx
        pages/ProviderOnboardingPage.jsx
        pages/ProviderDetailPage.jsx
        pages/ProviderEvidencePage.jsx
        pages/ProviderListingPage.jsx
        pages/ProviderTeamPage.jsx
        pages/ProviderFulfillmentPage.jsx
        pages/ProviderSettlementsPage.jsx # conditional; Finance/Legal gate
      quotations/{api,hooks,pages}/
      finance/{api,pages}/
      pricing/{api,pages}/
      reports/{api,pages}/
      audit/{api,pages}/
      notifications/{api,pages}/
      settings/{pages}/
    lib/
      supabaseClient.js
      errors.js
      safeLogger.js
      dateTime.js
    styles/
      tokens.css
      global.css
    test/
      setup.js
```

`providersApi`, pages, route names and files above are suggested placeholders, not evidence that such routes, tables, methods or contracts exist. Provider mobile applications are separate products and are deliberately not included in this Admin project structure.

## 6. Environment configuration

Example `.env.example` (public values only):

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

All `VITE_` variables are browser-visible. Never put `SUPABASE_SERVICE_ROLE_KEY` in frontend variables or bundles. Keep secrets server-side and out of source control.

## 7. Authentication and role resolution

1. Initialize the shared Supabase client.
2. Restore the Auth session; show login if absent.
3. Resolve trusted profile, authoritative role and scoped permissions.
4. Render Admin routes only for authorized Admin users.
5. Show access denied for other roles and a recoverable error if resolution fails.
6. Clear sensitive query cache on logout or role/scope change.
7. Enforce provider organization/centre boundaries server-side; never derive them solely from client route parameters.

The browser must not be able to grant itself Admin or provider scope by changing local storage or request parameters. Current operational work is owned by the single Operations/Operators role; Admin role labels must not recreate separate current workspaces.

## 8. Repository/API boundary

Use explicit feature APIs instead of spreading raw database calls across page components. The following interface is **illustrative and unverified**; map it to deployed contracts. Do not create similarly named tables, routes, RPCs or API endpoints without schema/contract review.

```js
export const adminApi = {
  dashboard: { getOverview: async (filters) => {} },
  staff: {
    list: async (filters) => {}, getById: async (staffId) => {},
    provision: async (payload) => {}, updateProfile: async (staffId, payload) => {},
    setAccountStatus: async (payload) => {},
  },
  fleet: {
    list: async (filters) => {}, getById: async (ambulanceId) => {},
    create: async (payload) => {}, update: async (payload) => {},
    setStatus: async (payload) => {}, associateDriver: async (payload) => {},
    // No booking allocation/reassignment operation belongs in Admin API.
  },
  bookings: {
    list: async (filters) => {}, getById: async (bookingId) => {},
    getTimeline: async (bookingId) => {},
  },
  providers: {
    list: async (filters) => {}, getById: async (providerId) => {},
    onboard: async (payload) => {}, reviewEvidence: async (payload) => {},
    setVerification: async (payload) => {}, setPublication: async (payload) => {},
    setSuspension: async (payload) => {}, updateListing: async (payload) => {},
    manageTeamScopes: async (payload) => {}, getFulfillment: async (filters) => {},
    getSettlementOverview: async (filters) => {}, // conditional Finance/Legal contract
  },
  quotations: { list: async (filters) => {}, getById: async (quotationId) => {} },
  finance: { getOverview: async (filters) => {}, getCollections: async (filters) => {} },
  pricing: {
    getActive: async () => {}, saveDraft: async (payload) => {},
    preview: async (payload) => {}, activate: async (versionId) => {},
  },
  reports: { getReport: async (reportType, filters) => {} },
  audit: { list: async (filters) => {}, getById: async (eventId) => {} },
};
```

All empty method bodies and names above are placeholders, not implementations. Provider settlement methods must not be implemented until Finance/Legal terms and data contracts are approved. A settlement screen must not imply payout timing, tax treatment, fund flow, refund or invoice rules. For home services, the specified allocation is 10% platform share and 90% provider share; rehabilitation has no platform commission and no assumed platform payment. Unsupported methods remain disabled or are removed. Never return fake success.

Normalize errors into safe categories such as `AUTH_REQUIRED`, `FORBIDDEN`, `NOT_FOUND_OR_INACCESSIBLE`, `VALIDATION_ERROR`, `CONFLICT_OR_STALE`, `NETWORK_ERROR`, `BACKEND_UNAVAILABLE` and `UNKNOWN_ERROR`. Do not expose raw SQL, secrets, tokens, full patient payloads or clinical notes.

## 9. Data and status handling

Keep booking, request verification, quotation, payment/invoice, ambulance assignment, trip, provider status/fulfillment, provider account/publication, fleet and staff statuses separate. Map labels only after verifying actual backend values. Do not propose a canonical provider status enum without contract review. Unknown states receive a neutral label and no inferred actions. Provider fulfillment must not be folded into booking or trip status. Provider records may include only request, visit status and customer-visible summary for platform purposes; Admin never reads clinical notes.

Use server-side pagination and filtering for large tables. Prefer server-side aggregations for reports. Dashboard/report values must name source, time zone and definition; missing data is unavailable rather than zero. No unsupported provider revenue or settlement metrics.

## 10. Query and mutation lifecycle

Suggested query keys (names are implementation suggestions, not deployed contracts):
- `['admin', 'dashboard', filters]`
- `['admin', 'bookings', filters]`, `['admin', 'booking', bookingId]`
- `['admin', 'staff', filters]`, `['admin', 'fleet', filters]`
- `['admin', 'providers', filters]`, `['admin', 'provider', providerId]`
- `['admin', 'provider-fulfillment', filters]`
- `['admin', 'provider-settlement', filters]` (conditional; Finance/Legal contract)
- `['admin', 'quotations', filters]`, `['admin', 'pricing-active']`
- `['admin', 'reports', reportType, filters]`, `['admin', 'audit', filters]`

Mutation process:
1. Validate input and trusted caller permissions/scope.
2. Confirm high-impact changes.
3. Submit through a verified backend operation.
4. Prevent duplicate submissions and use idempotency only if supported.
5. Wait for backend confirmation.
6. Invalidate/refetch affected canonical records.
7. On conflict, refresh and request review.
8. On failure, preserve safe form values.
9. Never display success before persistence.

Avoid optimistic changes to booking state, quotations, allocations, staff/provider provisioning, provider publication/suspension, financial records or vehicle availability. Server-side provider notification must validate both Operations verification and recorded consent at send time, then disclose only minimum necessary request data.

## 11. Security requirements

- Apply RLS and grants to protected records.
- RPCs validate caller role/scope, record state and permitted transition.
- Edge Functions authenticate and authorize the caller before privileged work.
- Do not trust client-supplied role, status, consent, verification or organization identifiers.
- Keep service-role keys server-side.
- Keep sensitive patient details out of URLs and logs; never retrieve clinical notes in Admin.
- Do not persist clinical notes in Admin cache, analytics, monitoring or localStorage.
- Enforce provider organization and centre scopes server-side.
- Block provider notifications until both Operations verification and recorded customer consent are validated.
- Prevent audit edits/deletes from Admin UI and protect exports containing personal information.
- Clear cached protected data on sign-out and scope changes.

## 12. Failure and concurrency handling

| Scenario | Required behavior |
|---|---|
| Network failure | Safe error, preserve form values, offer retry |
| Session expiry | Clear sensitive cache and reauthenticate |
| Permission denied | Explain access issue; do not retry blindly |
| Duplicate click | Disable while pending; use idempotency where supported |
| Concurrent update | Refresh canonical record and explain conflict |
| Schema mismatch | Safe error and redacted diagnostic; do not guess fallback fields |
| Empty data | Display empty state, not fabricated rows |
| Query failure | Display error, not zero |
| Partial dashboard/report failure | Mark unavailable metrics explicitly |
| Unknown status | Neutral label and no inferred action |
| Missing consent or Operations verification | Do not notify provider or disclose request data |
| Clinical note encountered in upstream payload | Do not request or expose it; fail closed and report safely |
| Unapproved settlement/payment contract | Hide/disable settlement action and metrics |

## 13. Accessibility

Use semantic headings, labels and table headers; keyboard navigation and visible focus; accessible confirmation dialogs; status cues that do not rely on color alone; responsive tables/cards; and field-associated validation. Target WCAG 2.2 AA where practical.

## 14. Testing strategy

### Unit tests
- Status mapping and unknown-state behavior, keeping provider fulfillment distinct.
- Staff/fleet/provider-scope/pricing validation.
- KPI calculations and financial definitions, including unavailable-data behavior.
- Permission-gated actions and provider notification consent/verification gates.
- Clinical-note exclusion and error normalization.

### Component/integration tests
- Login, role/scope resolution and cache clearing.
- Table filtering, pagination and empty/error states.
- Form validation, evidence review, confirmation dialogs and safe provisioning responses.
- Fleet RPC handling and absence of Admin booking-allocation actions.
- Provider verification/publish/suspend, category/listing and team-scope behavior against verified contracts.
- Pricing preview and persistence contracts.
- Reporting date filters, time zone and separate provider status/fulfillment dimension.
- Conditional settlement controls hidden until Finance/Legal and backend source gates are met.

### Playwright end-to-end tests
- Admin login and non-Admin access denial.
- Staff onboarding and duplicate-submission handling.
- Fleet registration/status update without Admin booking allocation.
- Booking search/detail with independent booking, quote, payment, assignment, trip and provider status dimensions.
- Provider onboarding, evidence review, verification/publication/suspension and scope restrictions where deployed.
- Provider cannot be notified without Operations verification and recorded consent.
- Clinical notes are never requested/rendered in Admin.
- Pricing preview where supported; report/audit empty and unavailable states.
- Session expiry, deep-link access, concurrent update conflict and absence of service-role secrets in built assets.

## 15. Deployment

Configure public environment variables securely; enforce HTTPS and correct redirect configuration; configure supported security headers; redact error monitoring and avoid clinical payload capture; verify RLS with multiple roles and provider scopes; confirm Edge Function deployment and server-side secrets; and review migrations before controlled deployment. Contract checks must explicitly confirm provider consent/verification gates and clinical-data boundaries. Do not deploy presumed route/table/RPC contracts from this proposal.

## 16. Implementation phases

1. Verify schema, RLS, trusted roles/scopes, canonical lifecycle records, RPCs and Edge Functions.
2. Build the Admin React/Vite foundation, routing, auth and shell.
3. Implement read-only dashboard, bookings, staff, fleet and quotations with dimension separation.
4. Enable staff and fleet master-data writes only after backend verification; allocation remains Operations-owned.
5. Implement provider organization/clinician/centre-staff governance after credential, scope, consent and lifecycle contracts are verified.
6. Define separate centre-staff and individual-clinician mobile apps; decide their exact stacks independently.
7. Implement pricing, reports and audit after sources, definitions and permissions are approved.
8. Add settlement/commission oversight only after Finance/Legal approval and verified accounting/payment source; otherwise keep it disabled.
9. Complete security, accessibility, privacy and end-to-end testing.

## 17. Architecture decision

Use the repository-aligned React Admin frontend with one shared Supabase client, role/scope-aware authorization, server-state management, validated forms and feature-oriented organization. Supabase remains authoritative where deployed contracts establish it. Provider centre-staff and individual-clinician mobile apps are separate and their stacks remain open. Admin is a governance/provisioning surface—not Operations task execution, booking allocation, customer quote decision-making or clinical record editing. Proposed routes, data structures, API methods and RPCs remain unverified placeholders until checked against the deployed contract; all unverified writes and conditional finance capabilities remain disabled.
