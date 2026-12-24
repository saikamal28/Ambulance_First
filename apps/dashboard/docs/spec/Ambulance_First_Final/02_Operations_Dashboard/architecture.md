# Ambulance First — Operations Module: React Architecture

**Target frontend:** One React + TypeScript web application; Vite is recommended  
**Backend target:** Existing shared Supabase/Postgres platform and canonical request/booking records  
**Status:** Target architecture, not a completed conversion or verified deployed contract  
**Contract rule:** Every new route, role/capability, table/field, enum, RPC and transition below is proposed until verified against migrations, live schema, grants, RLS and deployed behavior. Names copied from original Customer Care/Team Lead documents are references, not proof of existence/signature.

## 1. Architecture summary and invariants

The Operations app unifies intake/contact/verification (former Customer Care) with review/quoting/readiness work (former Team Lead), and adds owner-confirmed Operations ambulance allocation and care-provider coordination. Queue changes and “ready for quotation” are internal stages in the same app; there is no Customer Care-to-Team Lead cross-app handoff.

Core invariants:

1. **Canonical server state.** React is a view/cache, not the authority for request, verification, quote, customer decision, payment, allocation, trip, provider offer, visit, consent, or audit status.
2. **One request identity.** Customer, Operations, Driver, Provider and Admin surfaces reference canonical records; do not create duplicate bookings on stage changes.
3. **Backend-enforced access.** Route/capability gates improve UX only. RLS and server-side operation checks authorize reads and writes.
4. **Explicit transitions.** No client-side status writes or inferred transitions; server validates current state, actor, capability and prerequisites.
5. **Idempotency and concurrency.** Critical writes carry idempotency/correlation and expected-version data where supported; unknown outcomes are reconciled before retry.
6. **No invented facts.** Never fabricate prices, provider eligibility/response, availability, timing/SLA, consent, payment, allocation, dispatch, visit status or summary.
7. **Separate state dimensions.** Request workflow, verification, quote version/decision, payment (if contracted), allocation, trip, provider offer, visit, consent, exception and settlement do not collapse into one status.
8. **Provider disclosure gate.** No provider notification before both completed Operations contact/verification and explicit recorded customer consent; disclose minimum necessary information only.
9. **Non-clinical Operations.** Operations may gather customer-reported/logistical details and route a request; no diagnosis/clinical triage. Provider owns clinical records.
10. **Bounded care data.** Platform stores only care request, visit status and customer-visible summary, not clinical notes.
11. **Owner decisions are distinct from unresolved mechanics.** Home service is 10% platform share / 90% provider share; money collection, custody, invoice, payout, tax, refund and timing are not implied. Rehabilitation has no platform commission; billing/payment details need agreement.
12. **Freshness recovery.** Realtime is a hint; refetch on focus, reconnect, manual refresh and after mutations.

## 2. System context and boundaries

```mermaid
flowchart LR
  Customer[Customer web/mobile] -->|request, provider choice, explicit consent, quote decision| DB[(Canonical request / booking and approved care records)]
  Ops[Operations React + TypeScript web] -->|contact, verification, internal ready stage, quote, ambulance allocation, consent-gated coordination| API[Authorized server API / RPC + RLS]
  Driver[Driver app] -->|read confirmed allocation; driver trip updates only| API
  Centre[Provider mobile app: centre staff] -->|provider response / permitted visit status and customer summary| API
  Clinician[Provider mobile app: individual clinician] -->|permitted assigned work/status; clinical records stay provider-controlled| API
  Admin[Admin] -->|staff/provider/configuration policy workflows| API
  Finance[Finance/payment systems] -->|only approved financial contracts| API
  API --> DB
  DB --> Audit[Append-only event/audit records]
  DB --> Outbox[Role-scoped notifications]
  DB --> RT[Authorized realtime/invalidation]
  RT --> Ops
```

Two provider mobile apps are confirmed: one for centre staff, one for individual clinicians. This architecture does not choose Flutter, React Native, or another mobile stack. Mobile applications are separate from the one Operations web application; shared code/tooling is a later engineering decision.

| Capability/data domain | Owner | Operations interaction |
|---|---|---|
| Request creation and customer data | Customer (plus approved telephone intake) | Read permitted fields; telephone create only through verified atomic contract. |
| Contact, verification, internal ready-for-quotation stage | Operations | Write by authorized backend transitions. |
| Quote preparation/issue | Operations and approved pricing authority | Write versioned quote by authorized mutation. |
| Quote acceptance/rejection | Customer | Operations read-only monitoring. |
| Customer payment action/payment execution | Customer/payment provider/Finance under its contract | Read only if explicitly authorized; do not infer a gate. |
| Ambulance allocation | Operations | Create/change/reassign only through authorized atomic server workflow. |
| Allocation consumption and trip execution | Driver | Driver reads allocation; cannot create/change/reassign. Driver owns trip status. |
| Provider choice/explicit sharing consent | Customer | Operations sees only needed consent proof/scope; consent gate enforced before notification. |
| Provider response and provider-controlled clinical record | Provider | Operations sees permitted response, visit status and customer-visible summary only. No clinical notes. |
| Home-service share/rehab commission | Owner-confirmed economics | 10%/90% for home service; no rehab platform commission. Flow/accounting is open. |
| Staff/provider verification, fleet/pricing configuration | Admin/compliance as agreed | No implied authority. |
| Invoice, refund, settlement and payout | Finance/payment terms, not yet agreed | No collect/hold/process/timing claim; optional read view only under contract. |

## 3. Frontend stack and structure

Recommended web stack: React + TypeScript, Vite, React Router, `@supabase/supabase-js` with public anon/publishable key only, TanStack Query for server state, React Hook Form + Zod for ergonomic validation, one established accessible design system/styling approach, Vitest + React Testing Library, and Playwright. Follow existing repository standards if a React app already exists; this is a recommendation, not a claim of implementation.

```text
operations-web/
  src/
    app/ { App.tsx, router.tsx, providers.tsx,
           auth/{AuthProvider, RequireAuth, RequireRole, CapabilityGate}.tsx }
    components/
      layout/{OpsLayout, Sidebar, Topbar}.tsx
      feedback/{LoadingState, EmptyState, ErrorState, StaleDataBanner,
                PermissionDenied}.tsx
      booking/{BookingSummary, StatusBadge, PriorityBadge, BookingTable,
               LifecycleTimeline}.tsx
      quote/{QuoteSummary, QuoteVersionComparison}.tsx
      care/{ProviderFilters, ProviderCard, OfferStatus}.tsx
    features/
      operations/
        api/{opsApi.ts, queries.ts, queryKeys.ts}
        domain/{types.ts, statusMapping.ts, capabilities.ts,
                verificationMatrix.ts, quoteValidation.ts,
                providerConsent.ts, exceptionTypes.ts}
        hooks/{useDashboard, useQueues, useBooking, useCallLogs,
               useVerification, useReadyForQuote, useQuotes,
               useAllocation, useCareRequests, useProviderOffers,
               useVisits, useExceptions, useNotifications}.ts
        pages/{Dashboard, Intake, ContactPending, VerificationPending,
               ReadyForQuote, QuoteQueues, Allocation, ActiveTrips,
               CareRequests, CareOffers, CareScheduled, Exceptions,
               Bookings, BookingDetail, Notifications, NotFound}.tsx
    lib/{supabaseClient.ts, errors.ts, safeLogger.ts}
    styles/{tokens.css, global.css}
    test/{setup.ts, fixtures}
```

The structure is illustrative. Reuse equivalent files; do not build a second API layer or booking model. UI validation improves usability; it is never security, consent, pricing, or state authority.

## 4. Application layering

```mermaid
flowchart TB
  Routes[Route pages and dialogs] --> Components[Typed components]
  Routes --> Features[Feature hooks / use cases]
  Features --> Query[Query and mutation layer]
  Query --> Repo[Central Operations repository]
  Repo --> Client[Supabase browser client]
  Client --> Server[Verified RPC / authorized API / RLS]
  Server --> DB[(Canonical records + audit/outbox)]
  Domain[Types, status mapping, validation, capability helpers] --> Features
  Domain --> Repo
```

- **Pages** compose views, read route params, coordinate actions and render loading/empty/stale/permission/error states; no raw database assumptions spread through JSX.
- **Components** are typed, reusable and do not mutate canonical state directly.
- **Feature hooks/use cases** coordinate read/mutation lifecycle; never substitute for backend authorization.
- **Repository/API** centralizes verified function names, arguments, response mapping, normalization, idempotency metadata and cache invalidation.
- **Domain layer** keeps internal state separate from customer-safe labels; preserves unknown/null; unknown values disable mutations.

## 5. Supabase browser security

Example public settings only:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Create one browser client. Fail safely if required public configuration is missing. Never include service-role credentials or secrets in browser code or `VITE_*`. Use HTTPS and reviewed auth redirects/origins. Treat IDs, filter values, role hints, prices, status values, resource selections and consent claims from the browser as untrusted. Enforce RLS on every protected data path and actor/capability/state validation in each write endpoint. Do not log sensitive fields or put them in URL, analytics, unreviewed browser storage or error telemetry.

## 6. Backend contract: proposed design pending verification

No Operations `ops_*` API should be assumed to exist from this blueprint. Names below are **proposed**, with a role in the architecture only; confirm exact deployed function/table/view names, argument/return shape, grants, RLS, transaction semantics and error codes. The old source Customer Care names are preserved as migration/reference evidence and must not be renamed in place without a compatibility plan.

### 6.1 Role and capability model

A single `ops_operator` role claim with scoped capabilities is a target design assumption, not yet a granted role. Potential capability strings (`ops.intake`, `ops.verify`, `ops.quote`, `ops.allocate`, `ops.provider_coord`, `ops.supervise`) are proposed. Capability source, actor/team/region scoping, token refresh, legacy role migration and separation-of-duties require Security/Backend approval. UI presets are not security controls.

### 6.2 Repository/API responsibilities

| Proposed responsibility / example name | Purpose | Required backend behavior / caveat |
|---|---|---|
| `get_ops_dashboard` | Scoped metrics | Aggregates from canonical records; name/shape unverified. |
| `get_ops_bookings` | Queue/search | Scoped fields, supported filters, stable pagination, canonical status. |
| `get_ops_booking_details` | 360/detail | Authoritative status and permitted fields; original source warns details response may omit canonical status. |
| `get_ops_booking_history` | Timeline | Persisted, ordered events and safe access scope. |
| `ops_save_call_log` | Contact logging | Actor/time/outcome/eligibility; idempotent where supported; no implicit workflow transition. Legacy reference: `save_customer_care_call_log`. |
| `ops_verify_booking` | Verification | Validate exact category matrix, actor/capability/current state, persist verifier/time and audit. Legacy reference: `verify_customer_care_booking`. |
| `ops_mark_ready_for_quote` | Internal stage transition | Server-validated, retry-safe/audited. Replaces UX-level handover, but deployed compatibility needs migration decision. Legacy reference: `send_customer_care_to_team_lead`; not proof this wrapper exists. |
| `ops_return_to_verification` | Optional clarification path | Proposed; reason/owner/notification/audit and draft retention need policy and backend contract. |
| `ops_quote_eligibility` | Quote gating | Authoritative eligibility and missing requirements. |
| `ops_calculate_quote` | Quote calculation | Approved backend price authority. Home-service base/split and rehab billing details must be defined. |
| `ops_save_quote_draft` | Draft persistence | Only claim durable save if server confirms. |
| `ops_issue_quote` / `ops_revise_quote` | Quote issue/versioning | Immutable versions, customer delivery state separate, permission, current-state/version checks and idempotency. |
| `ops_allocation_options` | Resource availability | Authoritative source, freshness and capability/compatibility constraints. |
| `ops_allocate` / `ops_reassign_allocation` | Operations-owned allocation | Proposed names; atomic authorization, eligibility, conflict and audit; Driver access denied for write. |
| `ops_care_eligibility` | Provider-coordination queue | Enforce completed contact/verification and persisted explicit consent before notification eligibility. |
| `ops_provider_directory` | Filtered provider discovery | Organization/clinic/rehab-centre and independent professional types; customer-choice semantics and vetting are open. |
| `ops_offer_to_provider` | Provider notification/offer | Minimum-necessary payload only; hard server gate for verification AND consent; idempotency, recipient/purpose proof, no invented SLA. |
| `ops_withdraw_offer` / `ops_reoffer` | Offer changes | Proposed; reason, prior-choice/consent validity and exception policy required. |
| `ops_confirm_care_booking` | Confirm coordinated booking | Proposed; provider/customer confirmation, slot rules, request/visit record and audited state. No invented payment. |
| `get_ops_visits` | Visit status/summary | Request, status and customer-visible summary only; no clinical notes. |
| `ops_create_exception` / `ops_resolve_exception` | Exception lifecycle | Proposed; owner, status, permitted actor, reason and audit. |
| `get_ops_notifications` / `mark_ops_notification_read` | Operations notifications | Scoped, deduplicated/read-safe. Original Customer Care name references are unverified. |
| `get_ops_allocations_for_driver` or equivalent | Driver allocation read | Separate Driver-authorized read; never grant Driver allocation write. Name/shape unverified. |

Customer-owned quote-decision and customer payment operations, provider-owned offer response and clinical-record operations, Driver-owned trip execution, and Finance-owned invoice/settlement/payout operations must reject unauthorized Operations mutations. Exact APIs remain unverified.

### 6.3 Data boundaries and entities

The table names below are illustrative schema concepts only; do not add them to production without backend review.

| Concept | Minimum target content | Write boundary / unresolved point |
|---|---|---|
| Canonical request/booking | Request fields and one lifecycle identity | Existing schema must be inspected; service modes may require migration. |
| Contact log / verification | Actor, trusted timestamp, supported outcome/checklist and limited notes | Operations via server mutation; exact columns/enums and retention open. |
| Quote/version/decision | Approved customer-facing terms/version/delivery and customer decision by version | Operations quote endpoint; customer owns decision. Price/tax/expiry policy open. |
| Allocation | Canonical ambulance resource/allocation state and actor/time | Operations only; Driver read only. Exact relation and mutation contract open. |
| Consent ledger | Explicit customer choice, purpose/recipient scope, wording/version, time/actor as agreed | Customer-originated proof or authorized capture workflow; details need Privacy/Legal/backend contract. Never substitute a UI flag. |
| Provider directory | Provider type including org/clinic/rehab centre and independent doctor/nurse/therapist; approved discovery data | Exact person/org representation, credentials, status and filters open; verification policy not invented. |
| Provider offer | Request/provider reference, offer status/actor/time and minimum necessary preview | Operations creates only after both gates; provider-owned response; expiry/SLA open. |
| Care visit record | Request link, visit status, customer-visible summary | Provider status source / Operations scheduling as agreed; **no clinical-note or clinical-record field**. |
| Home-service economics | 10% platform share, 90% provider share against agreed service-fee definition | Owner confirmed percentages; base, collection, custody, invoice, tax, refund, settlement/payout mechanics open. |
| Rehabilitation connection | Request/provider/booking status where approved | No platform commission; fee/payment relationship requires agreement. |
| Audit/exception/notification | Actor, server time, safe event/reference and operational state | Append-only/protected; retention, access, delivery and recipient matrix open. |

Platform care schema/UI/API must not include provider clinical notes. Provider is responsible for its own clinical-record system/control. Do not infer regulator/controller classification in this technical blueprint.

### 6.4 Proposed status dimensions

These names are **proposed, pending backend verification**, not a production enum or migration instruction:

- Request/workflow: `NEW`, `CC_CONTACT_PENDING` (legacy example), `VERIFICATION_PENDING`, `VERIFIED`, `READY_FOR_QUOTE`, `QUOTE_PREPARING`.
- Quote: `QUOTE_ISSUED`, `QUOTE_ACCEPTED`, `QUOTE_DECLINED`, `QUOTE_EXPIRED` and other states only if the canonical contract confirms them.
- Payment: separate canonical dimension only if a verified contract exists; do not infer payment from acceptance.
- Allocation: proposed/reserved/assigned/dispatched only if deployed state supports each meaning.
- Trip: Driver-owned execution states, separate from Operations allocation.
- Provider offer: offered/viewed/accepted/declined/expired/withdrawn are concepts from the supplied pack; exact enum, expiry and no-response policy open.
- Visit: scheduled/started/completed/cancelled/no-show only if supported; platform stores status and customer-visible summary only.
- Consent, exception, audit and settlement are separate records/dimensions; none is inferred from a UI badge.

The previous `SENT_TO_TEAM_LEAD` label and Customer Care RPC names are source references. The proposed replacement `READY_FOR_QUOTE` or customer-safe equivalent requires explicit mapping/migration design. Never hardcode status writes in the client.

### 6.5 Event and notification concepts

Potential internal event labels such as `ready_for_quote`, `returned_to_verification`, `provider_offered`, `provider_accepted`, `provider_declined`, `provider_no_response`, `visit_scheduled`, or `visit_completed` are **proposed event concepts**, not verified event codes. Actual privacy-safe payload, recipients, actor, visibility, deduplication, delivery guarantees, consent version, and retention must be agreed. Customer-facing and staff/provider streams are separate. Never notify a provider with sensitive detail absent the consent/verification gate.

## 7. Queries, mutations and failure handling

Example query keys (implementation suggestions): `['ops','dashboard']`, `['ops','queue',stage,filters]`, `['ops','booking',id]`, `['ops','calls',id]`, `['ops','history',id]`, `['ops','quotes',filters]`, `['ops','allocation',id]`, `['ops','care','requests',filters]`, `['ops','care','offers',filters]`, `['ops','visits',filters]`, `['ops','exceptions',filters]`, `['ops','notifications']`. Include actor/scope in cache keys as required; clear protected cache on sign-out.

Mutation recipe:

1. Load fresh canonical record, permission and eligibility.
2. Validate locally only for usable feedback; revalidate on server.
3. Show a confirmation summary for high-impact actions (quote issue/revision, allocation, provider offer where approved).
4. Lock duplicate submit and submit expected version/idempotency/correlation data where backend supports it.
5. Let backend atomically enforce permissions, current status, verification, consent, approved prerequisites, state/event/audit changes.
6. Refetch canonical state and affected detail, queues, metrics, timeline and notifications.
7. Show success only if expected persisted state is confirmed.
8. If timeout leaves outcome unknown, refetch before retry. If status/permission changed, show conflict and disable stale action.

| Failure scenario | Required client behavior |
|---|---|
| Network fails before request | Recoverable error; preserve safe form input. |
| Timeout after mutation | Treat outcome as unknown; refetch canonical state before retry. |
| Concurrent booking/quote/allocation change | Refresh; explain conflict; no silent overwrite. |
| Pricing service unavailable | Do not issue browser-calculated official quote. |
| Consent or verification missing | Block provider notification server-side and explain safe next step. |
| Provider response absent | Do not infer a deadline; use configured backend state/policy or remain unresolved. |
| Resource stale/claimed | Disable selection or refresh; show conflict, never fabricated availability. |
| Session expiry/permission denial | Block writes, clear protected cache as needed, safe recovery. |
| Unknown status | Neutral fallback, read-only behavior, redacted telemetry. |
| Realtime lost | Stale indication where relevant and manual/focus/reconnect refetch. |

Normalize errors into safe categories such as `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED`, `INVALID_STATE_TRANSITION`, `CONFLICT`, `DUPLICATE_REQUEST`, `NOT_FOUND`, `NETWORK_ERROR`, `SERVER_ERROR`, `UNKNOWN`; these are client categories, not assumed backend codes. Never show SQL, stack traces, secrets, sensitive payloads, or unfiltered error bodies.

## 8. Migration and compatibility from the two source modules

Migration is a planning concern, not permission to change a live contract:

1. **Inventory read-only:** inspect existing Customer Care/Team Lead roles, RPCs, grants, RLS, event names, status mappings, realtime publications, and consumers. Confirm the original Customer Care documentation’s status/detail mismatch.
2. **Design unified capability access:** obtain approval for roles/capabilities, scopes, separation-of-duties, and legacy authorization overlap.
3. **Add compatibility only by reviewed migration:** if new `ops_*` wrappers or internal ready-for-quotation states are selected, preserve current RPCs/statuses during a defined transition; do not rename a deployed function in place.
4. **Dual access/feature flag:** only if Security/Backend explicitly supports it; test that old/new grants neither leak data nor bypass capabilities.
5. **Backfill and cutover:** role/data mapping, audit history and customer-safe status mapping need a tested migration/rollback plan.
6. **Retire legacy module paths/contracts only after consumers and contract tests pass.** Do not mark old modules read-only or remove them without a deployment decision.
7. **Provider extension:** add provider/app/offer/visit/consent contracts only after privacy, provider governance, and payment/billing agreements are established.

## 9. Security, privacy, and audit controls

- Resolve staff session and trusted capability/team scope before sensitive fields load; verify permissions for every mutation.
- Enforce RLS and server authorization. No role escalation from editable profile fields.
- Apply field allow-lists and minimum-necessary access by function. Mask contact data until necessary and authorized.
- Provider share request payload must be purpose-limited and minimum necessary. Enforce completed contact/verification AND persisted explicit consent in backend, not solely UI. Consent evidence and field-level payload need a reviewed policy.
- Do not expose phone, address, patient details, consent tokens or clinical notes in URLs, browser logs, analytics, telemetry, or unreviewed local storage.
- Store no clinical notes in the platform care schema. Provider controls clinical records; Operations receives only permitted customer-visible summary and visit status.
- Keep staff, customer and provider notification streams separate and privacy-safe.
- Never place service-role credentials in client bundle. Clear protected cache on sign-out/expiry.
- Audit critical contact/verification, internal stage, quote, allocation, provider disclosure/offer, exception, and permitted visit coordination events with actor/server time/result/correlation and before/after state where supported. Normal Operations users cannot edit audit history.
- Collection, custody, invoicing, payout, tax, refund and settlement are governed by unresolved Finance/Legal contracts; the Operations app must not imply authority over them.

## 10. Accessibility, performance and tests

### Accessibility/performance

Use semantic landmarks/headings/labels, keyboard-operable tables/cards/forms/dialogs, visible focus, focus trap/return, accessible live-region mutation feedback, non-color status cues, adequate contrast and reduced-motion support. Support desktop/tablet and narrow layouts. Paginate queues, debounce search, avoid unnecessary sensitive fields, cancel stale requests when booking changes, and subscribe only to approved minimal realtime events.

### Test plan

- **Unit:** known/unknown status mappings; capability helpers; verification matrix and unknown-vs-false; quote versions and decision separation; explicit consent gate and minimum-field projection; 10%/90% arithmetic only once service-fee basis is defined; error normalization and query keys.
- **Component:** queue loading/empty/error/denied/stale; filters/pagination; call outcomes; verification unresolved items; ready stage confirmation; quote preview/version state; allocation freshness/conflict; provider category/filter/choice; no-notify without both gates; visit summary only; accessibly managed dialogs.
- **Integration:** exact repository argument/response mappings; RLS/RPC authorization; actor/team scope; audit; idempotency; expected-version conflict; query invalidation; no clinical-note field leakage; no collection/payout inference.
- **End-to-end:** authorized staff runs contact → verify → internal ready stage; double-submit verification/quote does not duplicate; customer accepts in Customer app and Operations reads canonical versioned decision; Operations allocation persists and Driver only reads it; Driver write attempt is denied; provider notification denied before verification or consent and permitted only after both with minimum fields; rehab flow does not assert payment/commission; home-service shares represented 10/90 without payment claims; provider decline/non-response handles only approved policy; timeout recovery, unauthorized deep links and session expiry work.
- Use a controlled test project/fixtures; never destructive-test production records.

## 11. Deployment/observability

Use existing Vite build/deploy pipeline, SPA fallback for deep links, HTTPS, public Supabase config, reviewed auth redirects/origins, and approved feature flags. Suggested flags are not contracts: e.g. unified Operations UI, telephone intake, provider coordination, allocation, settlement read view. Monitor safe aggregates for queue latency, errors, duplicate/conflict retries, access denials and audit gaps; redact customer/provider sensitive data. Track schema/RPC changes with reviewed migrations/contract tests and a rollback plan.

## 12. Implementation checklist

### Phase A — Verify policy and backend
- [ ] Inspect canonical schema, status enums, migrations, RPCs, grants, RLS, audit/events and realtime publications.
- [ ] Confirm role/capability scope and separation of duties.
- [ ] Confirm verification matrix and caller/customer consent capture/ledger.
- [ ] Approve provider field allow-list and data lifecycle; ensure clinical notes excluded.
- [ ] Agree quote pricing/version/decision contracts; home-service service-fee basis and 10/90 representation.
- [ ] Agree rehab billing/payment mechanics; no commission remains explicit.
- [ ] Agree allocation and service-specific payment gates; Driver read-only allocation contract.
- [ ] Define provider eligibility, offer/response, exceptions, customer choice, and visit summary contract.
- [ ] Resolve collection, custody, invoice, payout, tax, refund, settlement and timing responsibilities before any related claim/action.

### Phase B — Unified React foundation
- [ ] React + TypeScript shell, auth/capability UX, routes, repository, query keys, error handling.
- [ ] Responsive/accessibility baseline and shared loading/empty/error/denied/stale states.
- [ ] Canonical typed models and safe status mapping after verification.

### Phase C — Core operations vertical slices
- [ ] Dashboard, queues, booking 360, search and call/contact history.
- [ ] Verification matrix and idempotent internal ready-for-quotation transition.
- [ ] Quote preparation/version/decision monitoring.
- [ ] Operations-only ambulance allocation; Driver read-only integration contract.
- [ ] Consent-gated, minimum-data provider coordination and request/status/summary view.
- [ ] Exceptions, notifications and audit visibility as contracts allow.

### Phase D — QA/release
- [ ] Role/RLS/security and consent-gate review.
- [ ] Retry, idempotency, conflict, stale-data and negative-permission tests.
- [ ] Provider data-minimization / no-clinical-notes test.
- [ ] Financial-policy boundary review; no unresolved collection/payout or rehab billing claims.
- [ ] Accessible responsive QA, E2E and deployment smoke tests.
- [ ] Cross-check all 52 surfaces and route hosts in the screen inventory/sitemap.

## 13. Final architecture decision

Build **one React + TypeScript Operations web workspace** against the existing canonical backend, capability-aware in the UI but server-authorized, preserving contact, verification, quote, decision, allocation, exception, audit and retry protections from both source modules. “Ready for quotation” is an internal Operations stage, not a cross-app handoff. Operations owns ambulance allocation; Driver reads allocation only and owns trip execution. Provider notifications require verified Operations contact plus explicit recorded customer consent and minimum-necessary disclosure. Home service uses the confirmed 10% platform / 90% provider share; no money-flow mechanics are assumed. Rehabilitation has no platform commission and needs a separate billing/payment agreement. Operations does not diagnose; providers control clinical records, while the platform care record is limited to request, visit status and customer-visible summary. All unverified schema, statuses, APIs, role grants, mobile stack, financial and provider-policy details remain proposed/open until their owners and backend contracts confirm them.
