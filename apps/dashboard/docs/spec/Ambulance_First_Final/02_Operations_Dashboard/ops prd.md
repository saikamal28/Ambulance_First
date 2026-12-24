# Ambulance First — Operations Module: Product Requirements Document

**Version:** 2.0 (consolidates the Customer Care and Team Lead documentation and corrects the Operations pack against owner decisions)  
**Status:** Product/implementation blueprint; verify all backend contracts and resolve open policy items before production  
**Client:** One responsive React + TypeScript Operations web application  
**Backend target:** Existing shared Supabase/Postgres platform and canonical request/booking records  
**Related documents:** `README.md`, `include screens.md` (52 surfaces), `sitemap.md`, `architecture.md`, `00_Decisions_and_Change_Register.md`

## 1. Summary and workflow boundary

Operations is one staff workspace for work previously split across Customer Care and Team Lead. It manages operational intake, contact attempts, non-clinical verification, the internal verified/ready-for-quotation stage transition, authorized quote preparation and issue, customer-decision monitoring, Operations-owned ambulance allocation, and non-clinical coordination of home-service and rehabilitation requests.

It works against the same canonical request/booking identity as Customer, Driver, Provider, and Admin workflows. It must not create a second booking because work moves between queues, capabilities, or stages. There is **no Customer Care-to-Team Lead cross-app handoff**. If the backend represents verification and ready-for-quotation as separate states/events, that remains an internal Operations transition; exact statuses are proposed pending backend verification.

### Conceptual request lifecycles

- **Transport:** `Request → Operations contact → Verify reported/logistical details → Ready for quotation (internal Operations stage) → Operations prepares/issues quote → Customer decision → service-specific prerequisite(s) → Operations ambulance allocation → Driver reads allocation and executes trip → completion/cancellation`.
- **Home service:** `Request/provider filters and customer choice → Operations contact/verification + explicit recorded consent → non-clinical Operations intake/routing → minimum-necessary provider notification → home-service quote/customer decision → agreed booking/visit → visit status and customer-visible summary`.
- **Rehabilitation:** `Request/provider filters and customer choice → Operations contact/verification + explicit recorded consent → non-clinical Operations connection/booking coordination → agreed provider/customer booking → visit status and customer-visible summary`.

The home-service platform/provider shares are 10%/90%, respectively. The collection, custody, invoicing, payout, settlement, tax basis, refund, and timing mechanics are not settled. Rehabilitation has no platform commission; provider billing, fees, invoices, and customer payment mechanics require agreement. Operations does not claim to collect the whole amount, hold funds, process payout, or set payout timing.

### Provider and clinical boundary

Provider types include organizations (including clinics and rehabilitation centres) and independent doctors, nurses, and therapists. Customer-facing provider discovery supports filters and choice; Operations must respect the customer’s recorded selection under approved policy. Provider software comprises two mobile apps: one for centre staff and one for individual clinicians. Their exact mobile framework/stack is unselected and is outside this web-app stack decision.

An external provider may be notified only after (1) Operations contact/verification is complete and (2) the customer’s explicit consent to share is recorded. Both are server-enforced gates. Disclose minimum necessary data, not a full record by default. Operations performs non-clinical intake and routing; it does not diagnose or perform clinical triage. Providers control their own clinical records. The platform care record is limited to the request, visit status, and customer-visible summary; it does not store clinical notes.

## 2. Goals

1. Provide one prioritized and reliable Operations view across intake, verification, quotes, ambulance allocation, care coordination, active work, and exceptions.
2. Preserve the complete contact, call-outcome, verification, audit, quote-version, customer-decision, allocation, exception, and retry behavior of the original source modules.
3. Make verification and ready-for-quotation one internal Operations flow, without an app-to-app handoff.
4. Issue only authorized, versioned quotes using the backend pricing authority; keep customer decisions customer-owned.
5. Enforce Operations ownership of ambulance allocation while keeping Driver allocation read-only and Driver trip execution separate.
6. Route care requests to customer-chosen/filtered eligible providers only after verified contact and explicit consent, with minimum necessary data.
7. Respect the 10%/90% home-service economics and no-platform-commission rehabilitation decision without inventing transaction mechanics.
8. Keep platform care data limited to request, visit status, and customer-visible summary; preserve provider control of clinical records.
9. Provide auditable, idempotent and concurrency-safe operations with clear loading, empty, denied, stale, error and recovery states.

## 3. Non-goals and ownership

| Outside Operations authority | Owner / boundary |
|---|---|
| Accept/reject a quote for the customer or submit a customer payment action | Customer and customer/payment workflow. Operations may prepare/issue the quote and monitor canonical decisions. |
| Drive the trip, publish driver GPS, or author trip milestones | Driver app/driver-side workflow. Driver may read its allocation but cannot create/change/reassign it. |
| Create, change, or reassign an ambulance allocation outside the Operations authorization | Operations owns allocation; backend enforces it. No client-only or Driver-side mutation. |
| Accept a provider offer, perform a provider visit, or author provider clinical records | Provider apps/provider. Provider clinical notes are not stored in the platform. |
| Diagnose, make clinical judgments, or do clinical triage | Not an Operations function. Operations gathers reported/operational facts and routes. |
| Staff/provider provisioning, provider credential policy, pricing configuration, fleet master data | Admin/compliance workflows under their approved contracts. |
| Refunds, invoices, settlement ledger writes, fund custody/payout processing | Finance/payment contracts; unresolved mechanics are not presumed by Operations. |
| Rehabilitation platform commission | None. Billing/payment mechanics are subject to agreement. |
| Direct database edits or bypass of RLS/RPC | Prohibited. |

## 4. Users, access and accountability

### 4.1 Operations staff and capabilities

A single capability-based staff workspace is the target. Example capability identifiers below are **proposed, pending backend verification**, not live grants:

| Proposed capability | Intended UI scope |
|---|---|
| `ops.intake` | Scoped queues, contact logging, and telephone-originated intake only if approved/implemented. |
| `ops.verify` | Save/submit category-based verification and internal verified/ready stage actions. |
| `ops.quote` | Review eligibility, prepare/revise/issue quotes, read customer decision. |
| `ops.allocate` | View fresh resources and create/change/reassign ambulance allocation through server-authorized mutation. |
| `ops.provider_coord` | Non-clinical care intake/routing, consent-gated provider coordination, and booking status. |
| `ops.supervise` | Elevated actions only after separation-of-duties and approval policy is agreed. |

Role presets (intake agent, quotation lead, care coordinator, supervisor) are optional UX conveniences, not permissions. The actual role claim, grants, team/region scope, separation-of-duties, and legacy-role migration are open backend/security contracts.

### 4.2 Authentication/security requirements

- Staff authentication and authorization are distinct from public customer/provider registration.
- Resolve authenticated session and trusted role/capability before protected data; deny by default when unresolved.
- Route guards are UX only. RLS and server-side RPC/function authorization enforce every read/write.
- Staff roles/capabilities cannot be self-assigned in browser-editable profile data.
- Revalidate permission and current canonical state at mutation time. On session expiry/role loss, block writes, clear protected cached data, and safely reauthenticate.
- Use public browser Supabase key only; never expose service-role keys or backend secrets.

## 5. Canonical records and lifecycle evidence

### 5.1 Canonical request/booking

One canonical identity persists throughout the lifecycle, including queues and internal Operations stage changes. Distinguish customer-submitted, telephone-originated, and other supported intake channels. A reference is display text, not authorization. Drafts/abandoned submissions do not become submitted/dispatchable merely because a row exists.

### 5.2 Contact/call event

A call/contact log should preserve booking ID, authenticated staff actor, trusted/server event time (and start/end/duration only when reliable), supported outcome, priority/escalation where applicable, minimum-necessary operational notes, creation time and idempotency/correlation identifier where supported. Saving a log does not verify, quote, or change booking state by itself.

Target outcomes from the original Customer Care source are reached, no answer, busy/unavailable, wrong number, customer requests cancellation, details changed, escalation required, and reached-but-unverified, subject to the deployed enum. Do not present an unsupported enum as an existing contract.

### 5.3 Verification and internal ready stage

A verification record should preserve category-specific results, verifier actor/time, server result, and relevant limited operational notes. Use explicit states such as confirmed, pending, not applicable, and unable to confirm only if the backend contract supports them; unknown is never success.

Source materials identify four business confirmations and a six-item operational handover checklist. Preserve these concepts, validate exact labels/conditionality with Operations and backend, and do not construe them as clinical diagnosis or guaranteed provider/hospital acceptance:

**Four business confirmations (labels to validate):**
1. Patient condition **as reported** was reviewed/confirmed with the requester (not a diagnosis).
2. Relevant transport/support requirements were reviewed.
3. Pickup and destination/service location were confirmed.
4. Requested date/time and immediate-versus-scheduled intent were confirmed.

**Six checklist concepts from the source model (conditionality/authority to validate):** patient condition as reported; oxygen therapy; ventilator readiness; doctor designation/requirement; receiving bed secured where applicable; route priority cleared where applicable. Do not mark a checklist item complete unless the underlying fact has actually been confirmed by an allowed source/action. A receiving-bed or route-priority label does not prove acceptance/clearance by an external party.

The existing Customer Care source names `VERIFIED` and `send_customer_care_to_team_lead`; the unified design proposes an internal ready-for-quotation stage/event instead. These are source/API references, not proof of deployed behavior. Exact transition and customer-safe label are open contracts.

### 5.4 Quote, allocation, provider, visit, exception, audit

- **Quote:** linked to canonical request; issued terms/version and customer decision remain traceable and must not be silently overwritten.
- **Allocation:** Operations-owned ambulance/resource assignment record. Proposed/reserved/assigned/dispatched are distinct only if the backend models them. Driver reads allocation and owns trip execution, not allocation mutation.
- **Provider:** directory may represent organizations (including clinics/rehab centres) and independent professionals; exact identity/org schema is open.
- **Consent:** explicit customer consent to share with provider must be recorded and auditable before a provider is notified. Consent UI alone is insufficient proof. Exact wording, version, recipient/purpose scope, withdrawal and retention are open.
- **Care visit:** platform fields are limited to request, visit status and customer-visible summary. Clinical notes/records remain with provider and must not enter platform schema, Operations UI, logs, or analytics.
- **Exception:** distinguishes operational blocker, customer cancellation, provider decline/non-response, and system error; reason/severity/owner/next action/audit fields depend on backend/policy.
- **Audit/history:** server-recorded actor, time, entity, prior/new state, result, reason and correlation/idempotency data where supported; protected from normal user edits.

## 6. Functional requirements

Priorities: **P0** release blocker; **P1** important; **P2** later. Each requirement depends on a verified backend contract where it writes canonical state.

### 6.1 Access and shell

- **OPS-AUTH-01 (P0):** Only authenticated, authorized Operations staff can access protected data/actions.
- **OPS-AUTH-02 (P0):** Navigation may reflect capabilities but never substitutes for RLS/RPC authorization.
- **OPS-AUTH-03 (P0):** Deep links recheck session, capability, scope, record relationship, and canonical state before enabling actions.
- **OPS-AUTH-04 (P1):** Show trusted staff identity, session state, and secure sign-out; block stale writes after expiry.

### 6.2 Dashboard, queues, search and prioritization

- **OPS-DASH-01 (P0):** Metrics are backend-derived; never hard-code or fabricate counts.
- **OPS-DASH-02 (P0):** Show distinct work groups where supported: new intake, contact pending, verification pending, ready for quotation, quotes awaiting customer, accepted/next action, ambulance allocation, care intake/offers/scheduled, active trips, and exceptions.
- **OPS-DASH-03 (P0):** Each tile opens the corresponding filtered queue and respects capability scope.
- **OPS-QUEUE-01 (P0):** Rows show permitted reference, submission time, intake source, priority and source, service category, route/location, requested time, and current customer-safe status.
- **OPS-QUEUE-02 (P1):** Search only supported/authorized fields; filters combine predictably, reset safely, and preserve context on return.
- **OPS-QUEUE-03 (P0):** Pagination and deterministic sorting for large lists; persisted timestamps, not a repeating client timer, drive age displays.
- **OPS-QUEUE-04 (P0):** Priority is not derived from recency alone and is not a clinical assessment. Escalation follows approved policy.
- **OPS-QUEUE-05 (P0):** Loading, empty, partial/stale, denied, and recoverable failure states are visible.

### 6.3 Contact and intake (from Customer Care)

- **OPS-CALL-01 (P0):** Record permitted contact attempts with authenticated actor, reliable/server time, outcome, and minimum necessary notes.
- **OPS-CALL-02 (P0):** Support only outcomes confirmed by backend contract; preserve the original-source target outcomes listed in §5.2 for verification.
- **OPS-CALL-03 (P0):** A saved contact log never automatically verifies, changes a quote, or changes the booking stage.
- **OPS-CALL-04 (P0):** Notes are respectful and operational; avoid unnecessary personal/medical details.
- **OPS-CALL-05 (P1):** Safe retry; use idempotency where supported and reconcile timeouts before retry.
- **OPS-CALL-06 (P1):** Show a permitted call-history timeline; past entries are read-only without a formal correction workflow.
- **OPS-INTAKE-01 (Conditional):** Telephone-originated intake is hidden until an authorized backend-supported atomic find-or-create/duplicate-check contract exists. Do not rely solely on client duplicate matching.
- **OPS-INTAKE-02 (Conditional):** Draft follow-up requires approved policy and a model distinct from submitted bookings.

### 6.4 Verification and internal stage transition (from Customer Care)

- **OPS-VER-01 (P0):** Use a service-category verification matrix; required, conditional, not-applicable, unable-to-confirm states only as supported. Unknown is not confirmed.
- **OPS-VER-02 (P0):** Preserve the four business confirmations and six operational checklist concepts in §5.3; confirm exact labels, sources and category applicability before production.
- **OPS-VER-03 (P0):** UI validates required fields for feedback and backend independently validates actor, current state, mandatory checks, and transition.
- **OPS-VER-04 (P0):** Store/verifiably return verifier and server time; after submit refetch authoritative canonical state and only then show success.
- **OPS-VER-05 (P0):** Worsening/urgent reported circumstances have an approved non-clinical escalation path not blocked by routine fields. Operations does not diagnose or provide clinical triage.
- **OPS-VER-06 (P0):** For care requests, provider notification is impossible unless Operations contact/verification is confirmed **and** explicit customer consent-to-share is recorded. Enforce this on server; capture evidence/version/recipient as contract requires.
- **OPS-VER-07 (P0):** If relevant details change after verification, require re-verification or an approved amendment path.
- **OPS-READY-01 (P0):** The internal “ready for quotation” action is available only when the backend validates eligible verification; idempotent where supported and auditable.
- **OPS-READY-02 (P0):** Confirm success from canonical persisted state. This is an internal stage transition, not a Customer Care-to-Team Lead cross-app handoff.
- **OPS-READY-03 (P1):** Show a review summary (service/route/location, time, requirements, caveats, priority source) before confirmation.
- **OPS-RETURN-01 (Conditional):** Return to verification is explicit and audited only if a reason/owner/notification contract is agreed; preserve earlier events and quote drafts. Do not invent an SLA.

### 6.5 Quote preparation, issuance and decision monitoring (from Team Lead)

- **OPS-QUO-01 (P0):** Quote only for server-eligible requests; backend is official authority for amount, currency, terms, expiry, fees, tax/rounding if defined.
- **OPS-QUO-02 (P0):** Clearly distinguish a local preview/draft from an official persisted quote.
- **OPS-QUO-03 (P0):** Issued quote terms are immutable in history; revisions create a new version under approved policy.
- **OPS-QUO-04 (P0):** Distinguish draft, persisted, queued, delivered, customer-visible, failed, accepted, rejected/expired as supported; delivery/view is not acceptance.
- **OPS-QUO-05 (P0):** Customer alone accepts/rejects. Read decision from canonical customer action and bind it to the exact quote version; never infer from page view, notification, or payment attempt.
- **OPS-QUO-06 (P0):** Prevent duplicate issue with pending lock and backend idempotency/concurrency; timeout means refetch before retry.
- **OPS-QUO-07 (P0):** Do not expose internal margin, provider cost, or the home-service 10% platform share in customer-facing quote data unless an approved disclosure specifically requires it; provider share is 90% of the agreed service-fee basis.
- **OPS-QUO-08 (P0):** Operations may prepare/issue home-service quotes. The fee basis, provider schedule publication, calculation authority, collection, invoice, settlement, tax, refund, and payout mechanics are open; no unsupported fund-flow claims.
- **OPS-QUO-09 (P0):** Rehabilitation is a connection/booking flow with no platform commission; do not assume a platform quote/payment step or provider billing model. Exact fee/payment/display mechanics require agreement.
- **OPS-QUO-10 (Conditional):** Revisions, discount/override approvals, expiries, resends, and second-approver gates remain disabled until the policy and backend contract are verified.

### 6.6 Ambulance allocation and driver boundary

- **OPS-ALC-01 (P0):** Operations owns ambulance allocation and must have an explicitly authorized capability; Driver cannot create/change/reassign allocation.
- **OPS-ALC-02 (P0):** Resource choices and freshness come from the authoritative backend/service. Stale inventory is not selectable.
- **OPS-ALC-03 (P0):** Server atomically validates approved compatibility, duty, pairing, equipment, timing, geography, and conflict constraints; exact rule set is open.
- **OPS-ALC-04 (P0):** Distinguish proposed/reserved/assigned/dispatched only if corresponding canonical states exist; do not claim dispatch on allocation.
- **OPS-ALC-05 (P0):** Allocation/reallocation confirms only after server state refresh; concurrent conflicts reconcile without silent overwrite.
- **OPS-ALC-06 (P0):** Payment/service gate before allocation, dispatch, trip start, or other action is a service-specific open contract enforced by server once approved; acceptance alone is not payment.
- **OPS-ALC-07 (P1):** Driver decline may return a task for Operations action only under a verified workflow; do not assume a decline/reassignment rule.
- **OPS-ALC-08 (P0):** Driver app reads confirmed allocation only and cannot create, change, or reassign it. Driver owns execution and trip-progress mutations.

### 6.7 Provider coordination, home service, rehabilitation

- **OPS-CARE-01 (P0):** Provider categories cover organizations (clinics and rehabilitation centres included) and independent doctors, nurses, and therapists. Data model and vetting criteria are separate open contracts.
- **OPS-CARE-02 (P0):** Customer provider discovery supports approved filters and choice; Operations must preserve the customer’s selected provider/preference and may not silently substitute.
- **OPS-CARE-03 (P0):** No provider receives a notification until both Operations contact/verification and explicit recorded customer consent pass server-side. Submission or an unchecked/local consent state is not authorization to share.
- **OPS-CARE-04 (P0):** Provider communication is minimum-necessary and purpose-limited. Exact allow-list, consent wording/version/recipient and disclosure stages require Privacy/Legal approval. No clinical notes.
- **OPS-CARE-05 (P0):** Offer, booking, visit, and booking statuses are separate dimensions; provider offer states only as supported by contract.
- **OPS-CARE-06 (P1):** Provider accepts/declines and visit status are provider-side facts. Schedule/slot changes are recorded only under a verified customer/provider confirmation workflow.
- **OPS-CARE-07 (P0):** Decline, non-response, reschedule, or conflict must not silently stall a request; surface an exception and permitted next choices. No provider response SLA or timer is invented.
- **OPS-CARE-08 (P0):** Home service share is 10% platform / 90% provider. Show these consistently to authorized operational users on an agreed service-fee basis; disclose provider share appropriately under approved provider contract. Do not assert platform collection, custody, payout processing/timing, invoicing, taxes, refunds, or settlement mechanics.
- **OPS-CARE-09 (P0):** Rehabilitation connection/booking has no platform commission. Billing, fees, invoices, and payment arrangement need agreement; do not assume direct or platform processing.
- **OPS-CARE-10 (P0):** Platform stores only request, visit status, and customer-visible summary for care; provider controls its clinical records/notes. Do not add platform clinical-note access or fields.
- **OPS-CARE-11 (P1):** Operations may coordinate rehabilitation and home-service bookings; only show persisted schedule and provider-reported visit status/summary.
- **OPS-CARE-12 (Confirmed direction):** Provider software is two mobile apps (centre staff; individual clinicians); exact technology stack remains unselected. Do not specify Flutter/React Native as settled.
- **OPS-CARE-13 (Conditional):** Settlement visibility is absent by default; any Operations read view needs an approved Finance contract and does not grant settlement writes.

### 6.8 Exceptions, escalation, cancellation

- **OPS-EXC-01 (P0):** Distinguish customer cancellation, operational exception, provider response exception, and system/network failure.
- **OPS-EXC-02 (P0):** Preserve exception context such as reason/severity/owner/next action/evidence/audit link only as supported; no unapproved SLA values.
- **OPS-EXC-03 (P0):** Include source-supported exception cases where contract supports them: no answer, incomplete verification, quote/pricing failure or expiry, resource unavailability/conflict, customer non-response, provider decline/no-response, reschedule/cancellation race, payment uncertainty, concurrent update, permission failure.
- **OPS-EXC-04 (P0):** Escalation is an authorized, reasoned, audited workflow; no clinical conclusion or arbitrary status setting.
- **OPS-EXC-05 (P0):** Cancellation uses canonical policy and state checks, preserves history, and never hard-deletes through normal UI.
- **OPS-EXC-06 (Conditional):** Return-to-verification, reassignment, supervisor resolution and customer/provider notification are not enabled until supported policy/backend contracts exist.

### 6.9 Notifications, history and audit

- **OPS-NTF-01 (P1):** Load actor/team-scoped notifications from backend; define recipients, event matrix and deduplication in a verified contract.
- **OPS-NTF-02 (P1):** Mark-read only with authorized, safe-to-repeat backend action; target route rechecks access.
- **OPS-HIST-01 (P0):** Show persisted server-ordered lifecycle events only. Never infer history from current status.
- **OPS-AUD-01 (P0):** Critical events record authenticated actor, server time, entity, previous/new state, result, reason/approval and idempotency/correlation metadata where supported.
- **OPS-AUD-02 (P0):** Audit history is server-owned and not editable by normal Operations screens.

### 6.10 Errors, offline, concurrency and data protection

- **OPS-REL-01 (P0):** Every mutation checks capability, eligibility/current status, expected version, and required preconditions server-side.
- **OPS-REL-02 (P0):** Important mutations use idempotency where supported, pending-submit locks, atomic state/event/audit, and canonical reload before success.
- **OPS-REL-03 (P0):** On timeout/unknown result, refetch before retry; do not report success or failure without evidence.
- **OPS-REL-04 (P0):** Concurrent updates cause refresh/conflict; never silently overwrite newer state.
- **OPS-REL-05 (P0):** Realtime is a freshness hint. Refetch on focus, reconnect, manual refresh, and relevant mutation.
- **OPS-REL-06 (P0):** Never render production mock rows or fabricate price, availability, SLA, provider response, payment, assignment, ETA, consent, visit or status.
- **OPS-SEC-01 (P0):** RLS, role/capability checks, least privilege and server authorization protect every sensitive read/write.
- **OPS-SEC-02 (P0):** No service-role key in browser; no patient/contact data or clinical notes in URLs, local storage, logs, analytics, telemetry or unreviewed error payloads.
- **OPS-SEC-03 (P0):** Minimize fields by task; mask contact data until authorized and necessary; separate staff and customer notification streams.
- **OPS-SEC-04 (P0):** Persisted provider disclosure requires both verified contact and explicit consent and only minimum necessary information.
- **OPS-SEC-05 (P0):** Clear protected query cache on sign-out/expiry; safe inaccessible/not-found behavior must not leak record existence.

### 6.11 Accessibility and performance

- Keyboard-operable navigation, forms, tables/cards, filters and dialogs; semantic headings, labels, focus order and screen-reader announcements.
- Visible focus, adequate contrast and status not conveyed by color alone; accessible validation/error text.
- Responsive desktop/tablet layouts and responsive narrow-screen fallback; honor reduced-motion settings.
- Paginate large queues, debounce search, avoid unnecessary personal/medical overfetch and broad realtime subscriptions; invalidate only affected query keys.

## 7. Status model and transition discipline

The exact canonical enums and transitions are **open backend contracts**. The following are conceptual labels only. The Operations architecture table identifies specific internal state/RPC names as proposed pending verification. Do not implement the client as the source of truth.

| Dimension | Business concepts (not a guaranteed enum) |
|---|---|
| Request/intake | Submitted/new, contact pending, contacted, verification pending, verified, internal ready for quotation, returned for clarification, cancelled/resolved. |
| Quote | Draft, issued/versioned, awaiting customer, accepted, rejected, expired, withdrawn/superseded as supported. |
| Customer decision | Customer-owned decision bound to quote version; never inferred from delivery/view/payment attempt. |
| Payment | Separate status dimension if contract exists; a quote acceptance is not a payment. |
| Ambulance allocation | Operations-owned proposal/reservation/assignment and dispatch distinction only as supported. |
| Trip | Driver-owned execution/milestones; Operations is monitor/read scope only unless specifically authorized. |
| Provider offer | Separate provider response state; exact enum, expiry and no-response policy unresolved. |
| Visit | Provider-reported scheduled/started/completed/cancelled/no-show only if contract supports it; request/visit status/customer summary are the only platform care record content. |
| Exception/audit | Separate persisted records; not arbitrary booking status overrides. |

Every status mutation must check the current canonical state and permissions atomically, use expected version/concurrency control where available, persist the event/audit, and refetch. Unknown states display a safe label and disable state changes.

## 8. Success metrics (baseline first)

Candidate metrics use persisted events and agreed definitions: time to first contact attempt vs successful contact; verification completion time; verified-to-ready-for-quotation time; quote preparation/issue time and failure/duplicate rate; customer response before quote expiry if configured; allocation conflict/exception rate; provider offer/acceptance/no-response measures only after an approved response window exists; scheduled-to-completed visit rate; exception age under an agreed SLA; stale/conflict/retry rate; access-denial and audit completeness. Do not set numerical targets or response SLAs without owner approval. Never optimize speed at the expense of correct quoting, allocation, privacy or consent.

## 9. Open decisions and dependencies

Resolve the items in the change register before enabling dependent features: exact deployed schemas/RPCs/permissions/statuses; role/capability and separation-of-duties; quote prices/version/expiry/approval; payment gates; ambulance rules/reassignment; provider eligibility/licensing (no policy assumed here); consent wording/recipient/data allow-list; response time/reminders; customer/provider selection and alternatives; home-service fee basis and money/invoice/tax/payout/refund mechanics; rehabilitation billing/payment; visit model and data retention; notification/audit matrix; cancellation and exception policy; telephone intake/drafts; telemetry; provider apps’ mobile stack. See `00_Decisions_and_Change_Register.md` for owners and classifications.

## 10. Release acceptance

Release only when:

- Authorized staff are enforced by backend RLS/RPC and unauthorized roles cannot access data or mutations.
- Queue counts, rows, statuses, history and timestamps are canonical and scoped.
- Contact logging does not advance status; incomplete/unknown verification is rejected; successful verification/internal stage is server-confirmed.
- There is no Customer Care-to-Team Lead cross-app handoff in routes/copy; the stage change occurs in Operations.
- Customer-owned quote decisions remain separate; official prices and immutable versions are backend-confirmed; duplicate/time-out tests pass.
- Operations-only allocation mutations are atomic and auditable; Driver can read but cannot create/change/reassign allocation or write it through a Driver workflow.
- No provider notification can occur before both Operations contact/verification and explicit persisted consent; disclosure is minimum necessary and tested for negative cases.
- Provider discovery supports the approved provider categories and customer filter/choice model.
- Home-service 10%/90% representation is consistent without asserting unapproved collection/custody/payout/tax/invoice mechanics; rehabilitation shows no platform commission and does not imply unagreed billing/payment.
- Platform care storage/UI contains request, visit status, and customer-visible summary only; clinical notes remain provider-controlled.
- Loading/empty/denied/error/stale/conflict/offline paths, idempotency, audit, privacy, responsiveness and accessibility are tested.
- Every OPS-S01–OPS-S52 inventory surface has a mapped route/host or explicit conditional/optional designation; proposal names remain unverified until backend contract review.
