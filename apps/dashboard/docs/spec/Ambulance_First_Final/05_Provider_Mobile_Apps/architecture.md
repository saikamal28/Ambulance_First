# Ambulance First — Provider Mobile Apps: Architecture

**Version:** 1.0 · **Date:** 2 November 2026  
**Status:** Proposed target architecture. The mobile stack and backend/API contracts are not selected or verified.  
**Scope:** Organization Staff mobile app and Individual Clinician mobile app; home-service appointment and rehabilitation booking coordination.

## 1. Architectural position and evidence

This is a stack-neutral target. Do not read app boundaries, logical entities, endpoint examples or suggested event names as deployed artifacts. The customer module architecture is adjacent context only; it defines no provider endpoint or provider authorization policy. The Operations decision register requires backend names, permissions, RLS, transitions and notification behavior to be verified against source and live behavior.

**Hard constraints:** two app shells; service recipient categories include organizations/centres and independent clinicians; offer visibility is gated by completed Operations contact/verification plus explicit recorded customer consent; pre-acceptance details are minimized; address/phone release is server-authorized after acceptance and permitted consent; clinical records remain provider-held/off platform; home-service split is 10% platform / 90% provider; rehabilitation has no platform commission and no platform checkout/payment assertion; no ambulance allocation, driver operations, billing/payout administration, customer global search, or clinical notes.

## 2. Context and system boundaries

```mermaid
flowchart LR
  C[Customer / requester] --> CM[Customer app and request services]
  OPS[Operations workspace] -->|contact + verification + consent gate + coordination| BE[Backend contracts - unverified]
  CM -->|request + explicit consent record| BE
  BE -->|eligible, minimum necessary offer| OA[Organization Staff app]
  BE -->|eligible, minimum necessary offer| IA[Individual Clinician app]
  OA -->|accept / decline / availability / permitted visit status| BE
  IA -->|accept / decline / availability / permitted visit status| BE
  BE -->|customer-visible status + summary only| CM
  OA -.->|clinical records remain outside platform| EHR[Provider-controlled record system]
  IA -.->|clinical records remain outside platform| EHR
  BE -->|generic notification, opaque link| N[Push / notification service]
```

Provider app clients are untrusted. The backend owns recipient resolution, gate evaluation, assignment, status transitions, permitted field disclosure, current share information, audit, and customer-visible publication. Mobile UI state is never authoritative.

## 3. Two application shells

| Concern | Organization Staff app | Individual Clinician app |
|---|---|---|
| Principal | Authenticated staff member with active membership in one or more explicitly authorized organizations; exact support open. | Authenticated independent doctor, nurse or therapist with an individual provider identity. |
| Work scope | Offers and visits addressed to a permitted organization; optional same-organization roster/assignment capability only if approved. | Only offers and visits assigned to the signed-in clinician. |
| Rehab baseline | Centre-led rehabilitation coordination workflow. | No rehabilitation-centre queue by default; future clinician-assigned rehab work needs separate approval. |
| Shared capability concepts | Authentication, offer review, availability, slot proposals, work status, exception reporting, customer summary, notifications, help. | Same conceptual capabilities, limited to individual assignment and profile. |
| Forbidden access | Other organizations, unassigned clinicians, global customers, clinical records, finance, dispatch. | Other clinicians' work, organization-wide queues, global customers, clinical records, finance, dispatch. |

The app boundary does not decide whether there are separate auth tenants, repositories, release trains, codebases or mobile frameworks. Those choices are open (D-01, O-12, O-18). UI role checks improve usability but do not replace server authorization.

## 4. Proposed client architecture (technology-neutral)

### 4.1 Layers

1. **Presentation:** two distinct navigation shells; accessible screens P01–P27; view-only server state; no direct persistence/API logic in components.
2. **Application:** use cases such as `loadEligibleOffers`, `respondToOffer`, `proposeAvailability`, `loadAssignedWork`, `submitVisitStatus`, `submitCustomerSummary`, and `reportCoordinationException`. Names are illustrative, not API contracts.
3. **Domain:** value objects for provider principal, organization membership, offer, approved share presentation, availability proposal, appointment/coordination item, visit status, customer-visible summary, and result/error types. Keep home service and rehabilitation distinct in rules.
4. **Data/integration:** repositories and adapters for authentication, provider scope, offers, availability, work, notifications and support. Each production adapter is written only after backend contracts are verified. Test doubles are clearly segregated from production.
5. **Platform services:** secure credential storage, push registration, network status, secure logging, app lifecycle, localization and assistive-technology services.

No client model includes clinical notes, diagnosis, treatment plan, patient chart, clinical attachments or a free-form clinical history field.

### 4.2 Client state rules

- Use server-returned snapshots with `updated_at`/version where available; do not infer status from navigation or push payload.
- Every asynchronous operation has idle/loading/confirmed-success/typed-error states. A timeout after mutation becomes **outcome unknown**, followed by authorized refresh—not speculative success/failure.
- Use idempotency and server-side concurrency/version checks for accept/decline, slot proposals, status actions, reschedule/cancellation, and summary submit where the verified API supports them.
- On app resume, network recovery, notification open, and after long background time: reauthenticate as needed and refetch before exposing details or enabling mutation.
- Keep drafts in memory by default; do not store patient/customer details in unencrypted preferences, logs, local files, analytics or crash reports.

## 5. Information model and data minimization

The following is a logical model for review only. Names and columns are **not** schema proposals ready to implement.

| Logical concept | Minimal purpose | Access/retention guardrail |
|---|---|---|
| Provider principal | Link authenticated person to provider identity and active provider type. | Server-controlled; not a source of verification truth by itself. |
| Organization membership | Resolve staff access to an organization and allowed capabilities. | Current membership required for every organization-scoped read/write; revoked membership invalidates access. |
| Provider profile/capabilities | Support directory eligibility and service types/coverage. | Exact fields, evidence, publication and retention open; no unsupported credential or quality claim. |
| Customer request | Necessary service and coordination facts supplied by customer. | Provider gets only allow-listed summary after both eligibility gates; no new clinical payload. |
| Consent/verification gate result | Prove Operations contact/verification and explicit share consent were recorded. | Backend checks both gates on every offer/detail/notification and protected-field disclosure. Consent wording, version, recipient, purpose and withdrawal rules are open. |
| Offer | Proposed request/recipient/service/scheduling summary and current actionable state. | Visible only to resolved organization/clinician recipient. Expiry, fan-out and response window open. |
| Availability/slot proposal | Provider's possible times and coordination outcome. | A proposal is not a reservation/confirmed booking; use server-confirmed state. |
| Assignment / work item | Confirmed responsible recipient and permitted work context. | Organization membership or direct clinician assignment enforced server-side. |
| Provider/visit status | Progress values and timestamps that may be customer-visible. | Proposed status set; state machine/actor/transition contract open. No clinical details. |
| Customer-visible summary | Small provider-supplied message/structured result visible to customer. | Allowed content and retention need approval; exclude clinical notes, diagnosis and treatment plan. Do not use as a clinical record. |
| Audit event | Actor, role, org/provider scope, action, target ID, time, result, version/correlation, gate decision reference. | Append-only where supported; no request body, contact values, consent text, or clinical content in audit payload. |
| Notification | Generic notification category plus opaque reference. | No PII, exact location, request content, health-related details or amount. Deep link never grants access. |

Account credentials and provider verification materials may exist as a separately governed identity/onboarding dataset, but are not care-visit records. The exact retention, storage, administrative access and legal basis are open; do not silently fold them into the care record or expose them in offer views.

## 6. Gate and authorization protocol

### 6.1 Before an offer exists for a provider

The server must verify all of the following atomically or through a documented, race-safe eligibility check:

1. Customer request exists and is in a state where provider coordination is allowed.
2. Operations contact/verification is complete as defined by the approved workflow.
3. Explicit customer consent is recorded, current and applicable to the recipient/purpose/data fields.
4. Provider/organization is eligible and active according to approved provider-verification policy.
5. Recipient assignment or matching choice complies with the customer's selection and Operations rules.

If any gate is absent, expired, withdrawn or ambiguous, no notification or offer is returned. Consent cannot be inferred from customer submission, a generic terms acceptance, a provider's past relationship, or Operations notes.

### 6.2 Reads and protected-field release

- Pre-acceptance offer endpoint/query returns a minimum allow-listed DTO. Full address/phone are omitted server-side, not masked only in the client.
- Accept endpoint rechecks eligibility, consent, recipient, offer state, share display validity for home service, and concurrency. It returns a server-confirmed result.
- Only after server-confirmed acceptance/assignment may an authorized detail read return contact/location, and then only fields permitted by the exact consent scope and privacy policy. If not permitted, reveal none and route coordination through the approved channel.
- Each detail refresh, deep link, notification open and organization roster action checks session, active membership/assignment, current request state and gate. Revocation takes effect server-side.
- Unauthorized and nonexistent resources use non-enumerating responses where appropriate. Rate limits and audit apply.

### 6.3 Notifications

Push content is generic and privacy-safe: alert category and opaque deep-link token/reference only. No customer's name, contact, exact address, condition, service narrative, provider share amount, or visit details. The app fetches the current offer after auth; stale/withdrawn/expired links resolve safely. Token registration/revocation and preferences are proposed interfaces requiring verification.

## 7. Service-specific flows

### 7.1 Home service

1. Eligible organization/clinician receives an offer after both gates.
2. Pre-acceptance summary includes the least information needed to decide; exact address/phone withheld.
3. Offer shows platform share 10%, provider share 90%, and the agreed provider net amount before acceptance/confirmation, only when approved price basis/calculation is available and consistent. Otherwise the app blocks the decision pending clarification. Do not state that funds are collected, held, transferred or paid by the platform.
4. Provider accepts/declines; server resolves duplicate/racing decisions and confirms response.
5. Provider proposes availability/slots; only authoritative response establishes confirmed scheduled time.
6. If accepted, server may release approved address/contact under consent and access rules; otherwise continue through approved Operations coordination.
7. Provider may perform an authorized status transition (candidate labels scheduled → started → completed; cancellation/no-show are exception paths). Exact state graph remains open.
8. Customer-visible summary may be submitted as a distinct, non-clinical object under an approved allow-list. Clinical record remains provider-held/off platform.

### 7.2 Rehabilitation

1. Eligible rehabilitation centre receives a coordination offer after both gates; exact customer directory/matching behavior remains open.
2. Centre responds, asks Operations for clarification if enabled, or proposes available times.
3. Customer-centre coordination determines a slot; the platform shows a booking as confirmed only on authoritative confirmation.
4. Platform commission is zero. No platform checkout, payment attempt, payout, invoice or fee-collection component is asserted. Commercial/payment terms are handled between customer and centre unless later approved; current UI must not infer details.
5. Further appointment/visit lifecycle or summary is activated only if approved as a contract; no clinical documentation enters the platform.

## 8. Proposed integration seams (not API definitions)

| Repository seam | Read/write intent | Server checks required |
|---|---|---|
| Session/provider context | Load current identity, app audience, allowed organization memberships or individual provider scope. | Auth, account active, membership current, capability source authoritative. |
| Offers | List/detail, accept/decline. | Verification + consent + provider eligibility + recipient scope + state + concurrency + home-service share validity. |
| Availability | Read own/authorized org availability; submit proposals. | Actor scope, policy, valid time zone, no false slot hold, concurrency. |
| Assigned work | List/detail and current status. | Assignment/membership on every access; redact protected fields unless disclosure allowed. |
| Visit/coordination action | Status intent, reschedule/cancel request, exception, allowed summary. | Transition graph, idempotency, actor authority, consent/disclosure, content validation, audit. |
| Notifications | Fetch inbox/read state/register or revoke device token. | Own token, safe payload, target reauthorization, preferences/retention. |
| Organization staffing | Read roster/invite/assign only if product and security approve. | Organization-scoped coordinator capability; same-org target; invitation and revocation checks. |
| Support | Route coordination issue to configured support. | Minimal context; no customer-global search or unapproved free-form data forwarding. |

Do not code these as named RPCs/routes until the owning backend team confirms exact signatures, grants, error contract, idempotency and live behavior.

## 9. Error, offline, staleness and concurrency behavior

| Condition | Required behavior |
|---|---|
| No network before action | Clearly show offline; disable mutations that require server authorization; allow refresh when connected. Do not queue an acceptance or status action silently. |
| Network lost after submit | Show outcome unknown, preserve non-sensitive action context, refetch when online; idempotent retry only under verified contract. Never assert action failed or succeeded without server truth. |
| Stale offer/visit | Show last-updated time and refresh; action is blocked until server checks current version/status. An expired/withdrawn offer is removed or displayed as inactive, never actionable. |
| Competing acceptance | Server returns conflict/closed state; client reloads authoritative item and explains it is no longer available. No local winner logic. |
| Session expires/revoked | Clear protected view from memory, reauthenticate, then re-fetch and reauthorize. Do not reveal cached PII on a lock screen or return to a previous account's view. |
| Permission denied/not found | Use safe non-enumerating presentation; do not reveal whether another provider owns the request. Audit protected denial as policy allows. |
| Backend unavailable/rate limited | Preserve safe context; show retry/support and any server retry guidance. No fabricated state or SLA. |
| Invalid provider net share | Prevent home-service acceptance until an authoritative agreed amount/basis is supplied; no local 90% calculation from a guessed base. |
| Consent withdrawn/release disallowed | Hide protected details, stop further provider disclosure/notification as defined by policy, and route unresolved coordination safely. Exact withdrawal handling is open. |

Cached snapshots are read-only, scoped to current signed-in account and time-bounded by a policy to be set. Default: do not persist address/phone. Clear in-memory and permitted caches on logout, account switch, revocation and app security event.

## 10. Security, privacy and audit controls

- **Authentication:** use approved identity provider/session policy; secure platform key store; no embedded secrets. MFA, device binding and timeout are open until security owner decides.
- **Authorization:** server-side deny-by-default policies. Provider cannot select arbitrary customer/request IDs to access; organization membership and clinician assignment predicates apply to all reads, mutations, subscriptions, downloads and deep links.
- **Data exposure:** DTO field allow-lists per lifecycle phase; separate pre-acceptance and accepted detail shapes; no hidden fields delivered then hidden in UI. Test request logs, analytics, push provider, crash reports and OS previews for leakage.
- **Audit:** record access and sensitive actions without copying payloads. Audit consent eligibility decision reference and actor/scope. Exact retention and export policy open.
- **Session safety:** invalidate on logout/revocation; re-check after app resume; protect app-switcher previews per approved platform policy. Screenshot blocking is not a substitute for backend access control.
- **Data minimization:** no clinical note editor, images/files, diagnosis, treatment plan, full medical history, or clinical search. No sensitive data in URL, notification text, app analytics, support subject, or error logs.
- **Supply chain:** signed builds, dependency review, secrets management, minimal permissions, update policy, and security testing are release requirements; implementation standard/hosting stack open.

## 11. Accessibility, localization and observability

Follow the PRD and screen inventory: semantic headings/labels, screen-reader announcements for async state, focus restoration, platform text scaling, status text beyond color, large touch targets, accessible calendar/list views, reduced motion, validation association, and explicit time-zone wording. Locales and launch accessibility target require product sign-off; design toward WCAG 2.2 AA without claiming certification.

Operational telemetry should be allow-listed and aggregate: app/version, anonymized error class, timing, screen ID, and correlation token. No name, phone, address, free text, consent copy, clinical information, access token, or raw payload. A correlation ID must not become a lookup credential. Use test/production environments with separated credentials and data.

## 12. Verification and testing plan

### Contract discovery before build

1. Identify provider principals, organizations, memberships, customer request/booking entities, consent ledger, Operations verification result, offers, assignments, visit status, summaries and notification outbox in the actual backend.
2. Inspect migrations/schema, views/functions, grants, RLS, storage policies, event/notification consumers, audit writes, idempotency/version semantics and production-safe error mapping.
3. Confirm live behavior for both-gate eligibility; pre-acceptance redaction; after-acceptance field release; org vs clinician assignment; 10/90 amount; rehab non-commission flow; status transitions; and withdrawal/revocation.
4. Document source paths, migration versions, test evidence and contract owner. Only then replace conceptual names with verified interfaces.

### Required automated and manual tests

- Gate matrix: neither/only verification/only consent/both; wrong recipient, stale or withdrawn consent, provider inactive, request closed; ensure no offer or notification until all eligible.
- Payload privacy: pre-acceptance API response, push, lock-screen preview, deep-link, logs, crash traces and analytics do not reveal identity/address/phone or excess content.
- Authorization: org A vs org B; member vs non-member; coordinator vs standard staff; clinician A vs clinician B; revoked membership/session; guessed IDs; offline cache after account switch.
- Lifecycle: accept/decline races, duplicate taps, retry after timeout, expired offer, proposal vs confirmed slot, reschedule/cancellation/no-show/visit-status conflicts, stale version.
- Money display: 10%/90% consistent; missing, changed, rounded, tax-ambiguous or stale basis blocks acceptance; no payment/payout assumptions in copy.
- Rehab: no platform commission/checkout; no home-service share bleed-through; centre scoping; proposal is not confirmed booking.
- Data boundary: schema/form/API/log/analytics contains no clinical notes, diagnosis, treatment plan, clinical attachment or unsupported summary content.
- Accessibility and resilience: assistive technology, large text, contrast, keyboard/switch access as applicable, low bandwidth, offline, process death, app resume, notification denied, server outage, rate limits.

No test passing in mocks establishes a live backend contract or production security posture.

## 13. Unresolved architecture decisions

Exact mobile stack and code sharing; auth tenant and MFA; identity/onboarding/credential evidence; provider directory schema and match/selection semantics; consent model and data allow-list; organization membership and assignment model; response expiry and slot holds; home-service pricing denominator and commercial flows; rehabilitation commercial disclosures; status/event contract; summary fields/retention; notification matrix; offline/cache policy; support and privacy retention; and every deployed API/RLS/grant are open. Track them in `00_provider_decisions.md` and block dependent features until resolved.
