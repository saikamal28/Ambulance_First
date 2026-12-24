# Ambulance First — Customer App Architecture

**Version 2.0 · Scope: customer app, its public legal/deletion surfaces, and proposed boundaries to Operations and service providers.**

This document describes the customer-app architecture and the controls needed to implement its accepted product rules. It is standalone within this folder. The companion product requirements, 64-screen inventory, and sitemap are `customer prd.md`, `include screens.md`, and `sitemap.md`.

**Decision labels:**

- **Confirmed product rule** means stated in the current customer documents.
- **Proposed / unverified** means an engineering option only. It is not a selected stack, vendor, integration, or deployed behavior.
- **Open** means the business, Operations, privacy, legal, or finance owner must resolve the question before the related capability is enabled.

No runtime environment, prototype, backend, provider contract, payment gateway, or visual asset is asserted to exist by this document.

---

## 1. Scope and product boundaries

The customer app lets an account holder request ambulance transport, browse eligible home-service and rehabilitation providers, choose a provider where offered, and follow customer-visible request or visit status. It may later support Operations-issued quotes and customer-controlled payment actions for ambulance transport and home services where enabled. Its production navigation has exactly four tabs: **Home, Bookings, Services, Profile**. Support is a Profile destination, not a tab.

The customer app does not dispatch, verify requests, author quotes, allocate vehicles, provide clinical advice, or maintain clinical records. **Operations is the single staff counterpart**: Operations receives and verifies requests, contacts customers, coordinates providers, issues quotes, and coordinates ambulance allocation. It uses one Operations dashboard/workflow as the staff counterpart to the customer app.

### Confirmed service and data rules

1. Request submission creates customer-to-platform/Operations intake only. It does not notify a provider or disclose request data to a provider.
2. Operations contacts the customer and verifies the request before requesting explicit, recorded consent to share the minimum necessary request information with the selected provider. A provider can receive that minimum information only after the grant is recorded. A decline does not silently authorize sharing.
3. Home services use a confirmed internal split of **10% platform commission / 90% provider share**. Customers see the service total, not the split. Collection timing, payout timing, and tax treatment are **Open**.
4. Rehabilitation is a connection/booking-coordination service. There is **no rehabilitation platform commission and no rehabilitation platform payment flow** under the current decisions. Centre-specific commercial, billing, and payment arrangements are **Open**; do not imply that the platform collects or pays rehabilitation fees.
5. The platform stores request data needed for coordination, the selected provider reference where applicable, provider/visit status, and a customer-visible summary. It does not store diagnoses, clinical notes, full medical history, or clinical records. Clinical records remain with the provider.
6. Operations owns verification, coordination, home-service quote issuance, and ambulance allocation. The customer alone decides whether to accept or decline a quote and whether to take a supported payment action.
7. The production inventory contains **64 numbered screens, S1–S64**. Transport uses a four-step request wizard; home services and rehabilitation use separate minimal-data request forms.

### Out of scope

Operations dashboard internals; dispatch/driver tools; clinical protocols and records; provider-side systems; finance/tax ledgers; analytics warehouse; and detailed visual-system specifications are outside this customer-app architecture.

---

## 2. Architectural drivers

| Priority | Concern | Required response |
|---|---|---|
| Safety and truthfulness | Customers may act on status while stressed | Show only persisted, authoritative customer-visible status; distinguish pending, failed, stale and confirmed; never invent a fare, ETA, vehicle, provider response, or dispatch. |
| Privacy | Request details, contact data, addresses and consent are sensitive | Minimize collection; consent-gate provider disclosure; limit retention and access; exclude clinical records; keep sensitive values out of logs, analytics, URLs and lock-screen notifications. |
| Reliability | Network loss, repeated taps, delayed status updates and payment uncertainty | Retry-safe/idempotent writes, clear not-sent/unknown states, reconcile authoritative status, never assume an operation succeeded after a timeout. |
| Security | Customer records and payment outcomes need strong boundaries | Server-side authorization for every record; least privilege; no client authority over status, quote amount, allocation or payment state. |
| Accessibility/localisation | Use may be one-handed, urgent, or in a chosen language | Preserve manual paths, clear labels, scalable text, assistive semantics, non-colour status signals and English/Kannada support as specified. |
| Operability | Service availability and approved claims may change | Make availability and verified catalogue content authoritative; feature-gate functions until Operations can support them. The mechanism is proposed. |
| Maintainability | 64 screens span distinct customer journeys | Keep request, booking, service discovery, quote/payment, trip, privacy and support concerns separately testable while sharing common state and safety rules. |

**Technical uncertainty:** the customer documents do not confirm the production app framework, backend, hosting, database, identity vendor, maps/geocoding service, notification service, or payment provider. Every technical option below is a **proposal/unverified**, not a selection.

---

## 3. System context and trust boundaries

```mermaid
flowchart LR
  C[Customer / requester] -->|request, choices, consent| APP[Customer app and public legal/deletion surfaces]
  APP <-->|authenticated customer data and customer-visible status| PLAT[Platform services — implementation unselected]
  PLAT <-->|request intake, verification, coordination, quote, allocation status| OPS[Operations dashboard]
  OPS -->|after recorded consent only: minimum necessary request data| PROVIDER[Selected service provider]
  PROVIDER -->|provider/visit status and customer-visible summary| OPS
  OPS -->|approved status and summary| PLAT
  APP -.->|user-initiated call outside app| EMERGENCY[Verified emergency contact, when available]
  APP -.->|only when configured and approved| EXTERNAL[Identity, maps, messaging, push or payment services]
```

The customer device and network are untrusted. The app may hold a short-lived authenticated session and unsent draft data, but it cannot be an authority for persisted request status, quote, payment outcome, or vehicle allocation. Platform service boundaries and vendor contracts are not selected. External integrations must be documented and approved before implementation.

### Ownership and visibility

| Capability | Customer | Platform/customer app | Operations | Selected provider |
|---|---|---|---|---|
| Account/profile and customer consent | Enters and manages own information | Displays and stores only the information required for the account and service | Uses permitted contact/context for operational purposes | No access unless the customer grants the applicable provider-sharing consent and Operations coordinates disclosure |
| Request submission | Reviews and submits | Persists the request and exposes it to Operations intake | Receives and verifies the request | **No notification or access on submission** |
| Provider choice and disclosure | Chooses from approved listings and grants or declines sharing | Records provider reference and consent state; enforces the disclosure boundary | Coordinates and shares the minimum necessary data after grant | Receives only the approved minimum after recorded consent |
| Quotes | Reviews, accepts or declines | Displays an authoritative quote and records the customer decision | Issues ambulance and home-service quotes | No quote authority is implied by this customer architecture |
| Payments | Initiates any supported customer payment action | Displays only server/provider-confirmed outcome | Coordinates customer contact and service; does not decide or perform the customer's payment action | No specific payment role or provider is selected |
| Allocation and visit progress | Reads confirmed customer-visible status | Displays status and safe summary | Coordinates ambulance allocation and provider visits | Provides agreed visit status/summary through an approved process |
| Clinical records | May communicate directly with provider under the provider's process | **Does not store clinical records** | Does not use this customer-app architecture as a clinical record system | Holds clinical records under its own responsibilities |

---

## 4. Customer-app logical architecture

### 4.1 Proposed client structure (unverified)

A maintainable client can separate:

- **Presentation:** the 64 numbered screens, accessible components, navigation and explicit loading/empty/error/offline/stale states.
- **Application:** use cases such as submit request, load booking, request consent, record a quote decision, and refresh payment status.
- **Domain:** customer-facing entities and rules: service request, booking, quote, consent, provider directory item, provider visit summary, and status. It should not contain clinical-record models.
- **Data adapters:** authenticated platform API, local draft persistence, map/location interface, identity interface, push/inbox interface, and payment hand-off interface where enabled.

This layered structure is a **proposed implementation pattern**, not a selected framework or library. Keep navigation aligned with the four production tabs, preserve independent tab stacks where the selected platform permits, and keep the transport wizard at four steps. S19 map selection is nested within Step 3, and S21 acknowledgement is outside the wizard step count.

### 4.2 Responsibilities

| Component | Customer-facing responsibility | Boundary |
|---|---|---|
| App shell/navigation | Exactly Home, Bookings, Services, Profile; signed-out/auth flows; deep links | Does not create a Support tab or staff entry point |
| Service catalogue/directory | Display only Operations-approved service and provider fields; let customers filter and choose where available | Do not infer verification, coverage, ratings, availability, or clinical capability from missing/unverified data |
| Request forms | Collect minimum request coordination information; preserve draft during navigation and recoverable failures | No diagnosis, clinical notes, full medical history, clinical-record upload, quote calculation, or provider notification |
| Consent experience | Name provider, purpose, data scope, and customer choice; preserve affirmative/decline result | Must occur after Operations contacts/verifies; provider disclosure must be blocked until affirmative consent is recorded |
| Bookings/status | Render authoritative customer-visible status and timeline with update time | No client-generated transitions, internal Operations checklist, call notes, or invented fulfilment state |
| Quote/payment screens | Present Operations-issued amount and terms; let customer decide; show server-confirmed payment result | No customer-side amount calculation, gateway assumption, rehab platform charge, or payment success from a client callback alone |
| Provider visit summary | Show selected provider, allowed schedule/status and customer-visible summary | No access to or storage of provider clinical records |
| Profile/privacy/support | Account controls, policy, access/correction/export/deletion requests, support | Actual collection, recipients and retention must match deployed integrations and approved policy |

---

## 5. Proposed platform and data contracts (unverified)

No backend or API is selected. A backend must enforce the product boundaries regardless of implementation. A relational database with row-level access policies and a server API is one **proposed/unverified** option; it must not be read as confirmation of any vendor or service. The same applies to any RPC, serverless function, realtime channel, or object storage design.

### 5.1 Conceptual data areas

The following is a conceptual model, not a migration or schema contract:

| Concept | Minimum purpose and customer visibility |
|---|---|
| Customer account/profile | Customer-owned account and contact preferences; show only to the owner and authorized Operations staff as needed |
| Customer consent | Versioned purpose/scope, selected provider reference where applicable, grant/decline, and timestamp; append-only evidence is a proposal requiring privacy/legal review |
| Service catalogue/provider listing | Approved categories, service area and public listing fields; expose only verified/approved fields |
| Service request | Customer-submitted service type, minimum coordination information, selected provider reference (if applicable), timestamps, reference and authoritative status; no diagnosis, clinical notes, full history or clinical-record attachment |
| Customer-visible event/summary | Confirmed event, safe label, status, timestamp and permitted customer-visible summary; internal notes/checklists are excluded from customer reads |
| Quote and customer decision | Operations-issued quote revision/terms plus customer accept/decline decision; no platform-calculated price |
| Payment status/reference | Only if an approved flow is enabled; store minimum processor references and confirmed status, never raw card data or security code |
| Provider visit | Provider reference, scheduling/status fields and customer-visible summary only; clinical documentation stays provider-held |
| Notifications/support/deletion | Minimum content, opaque record links, customer-owned support/deletion state and audited staff access |

A design that uses tables, documents, events, queues, or other structures remains **proposed/unverified**. Do not create a customer-readable field or API for clinical notes, patient diagnoses, full medical history, or internal operational notes.

### 5.2 Required API behavior, independent of vendor

- Authenticate the customer and authorize each object against the authenticated account on every read/write. Opaque IDs and reference numbers are not authorization.
- Accept customer intent, validate it server-side, and return a canonical persisted result. The client cannot set a workflow state, quote total, provider verification, allocation, payment success, or staff role.
- Make request submission retry-safe. A repeated request with the same idempotency token must not create another request. A timeout leaves the outcome unknown until the client refreshes/reconciles.
- Return only customer-visible labels/events. Do not expose Operations' internal verification checklist, staff notes, call attempts, or internal workflow states.
- Enforce consent before any data disclosure or provider notification. The consent record must represent the actual recipient, purpose, scope and affirmative customer action; the provider boundary must fail closed if the record is absent, declined, invalid or ambiguous.
- Return authoritative quote amount and terms. Customer accept/decline actions must be explicit and race-safe.
- Return payment state only from an approved integration's verified server-side result, not a client redirect/callback.
- Provide safe not-found behavior for records belonging to another customer; avoid revealing whether another account or request exists.

### 5.3 Status model

The exact internal status enum and transition rules are **Open** for Operations and engineering. The client consumes a server-provided customer label, semantic phase/icon, timestamp and allowed actions; it does not map undocumented internal strings or infer transitions. A high-level customer journey may include:

`Submitted → Operations review/contact → Consent requested (when applicable) → Provider coordination or quote → Customer decision (where applicable) → Confirmed service/visit status → Completed or cancelled`

This is a conceptual customer journey, not a backend state machine. It does not imply a separate staff handoff state, a provider notification at submission, guaranteed response times, or an ambulance assignment. Only actual persisted events appear in a timeline; pending, stale, unavailable and failed are distinguishable.

---

## 6. Service flows and payment boundaries

### 6.1 Transport

The customer completes the four-step transport request: service and timing; minimum patient/request details; pickup and destination; review and explicit submission. The map picker is nested inside Step 3. The request is price-free and is not proof of dispatch. Acknowledgement appears only after the platform confirms persistence. Operations contacts and verifies the request, issues a quote where applicable, and coordinates any later allocation. The customer decides whether to accept/decline and takes any payment action if an approved payment flow is enabled.

### 6.2 Home services

Customers browse an approved category/provider directory, choose an eligible provider where offered, and submit a minimal coordination request. Submission reaches Operations only. Operations contacts and verifies the customer, then obtains recorded consent before disclosing any minimum necessary details to the chosen provider. Operations issues the customer-facing service quote; the customer sees the total only. The confirmed internal split is 10% platform commission and 90% provider share. **Collection method/timing, payout timing, and applicable tax rules are open** and must not be represented as decided or built into a payment workflow without approval.

### 6.3 Rehabilitation coordination

The app supports a connection/booking-coordination request and customer-visible provider/visit status where agreed. There is no platform commission and no platform payment flow for rehabilitation under current decisions. Each centre's commercial, billing and customer-payment details are open. Do not create a rehabilitation quote/payment journey through platform screens or imply that the platform collects or disburses rehabilitation fees unless a new explicit decision changes the scope.

### 6.4 Payment integration (conditional, proposed/unverified)

A secure provider-hosted or provider-SDK hand-off is a **proposed pattern only**; the gateway/provider and integration are not selected. Payment screens S28–S38 are scoped to ambulance transport and home services when those features are enabled and operationally approved. No rehabilitation payment flow is included. Never collect payment at request submission; never store card number/security code in the app or platform. The server must bind the payable amount to an authoritative accepted quote, make attempts idempotent, validate asynchronous provider results, deduplicate callbacks, and show success only after server confirmation. Pending/uncertain states block unsafe retries. Collection/payout/tax decisions for home services remain open; finance and legal approval is required before deployment.

---

## 7. Privacy architecture

### 7.1 Data minimisation and provider disclosure

Collect only account and service-coordination data required for the selected journey. Explain why a field is needed, distinguish optional fields, and prefer customer-supplied logistics/capability information over clinical narratives. Do not collect or store diagnosis, clinical notes, full medical history, or clinical records. The selected provider remains responsible for its own clinical records outside this platform.

Provider discovery is not provider access. The fact that a customer selected a provider does not itself grant disclosure. The required order is:

1. Customer submits the request to the platform/Operations intake; no provider notice or data share occurs.
2. Operations contacts and verifies the customer/request.
3. Operations presents the specific provider, purpose and minimum necessary data scope for an explicit customer decision.
4. The platform records the grant/decline and its version/time before any provider notice or disclosure.
5. If granted, Operations coordinates only the necessary disclosure. If declined, no disclosure is made and the app explains the coordination limitation without discarding the request.

Consent wording, scope, retention and withdrawal treatment are **Open** for privacy/legal approval. The system must not treat silence, provider choice, request submission, generic Terms acceptance, or a staff action as the required provider-sharing consent.

### 7.2 Data handling classes

| Class | Examples | Required handling |
|---|---|---|
| Public | Approved catalogue text, public legal text | Publish only after approval; do not expose internal review notes |
| Internal operational | Internal configuration and staff process data | Staff-only access; not customer analytics or client state |
| Personal | Account name, email, mobile, contact choices | Least privilege; mask in logs; do not put in URLs or lock-screen pushes |
| Service/location | Request logistics, addresses, coordinates, provider/visit status | Collect only as needed; access-control and retention review; exclude from analytics, crash logs, URLs and lock-screen pushes |
| Financial reference | Quote/payment references and masked payment method where enabled | No raw card number/CVV; protect processor identifiers; only display verified status |
| Clinical records | Diagnosis, clinical notes, full medical history, clinical documents | **Not stored by the platform. Provider-held.** |
| Secrets | API/service credentials, signing secrets | Server-side secret management only; never bundled in client |

Encryption at rest/in transit, retention periods, residency, processor list and legal basis must be confirmed against the eventual hosting and providers. No particular encryption vendor or deployment region is selected here.

### 7.3 Consent, transparency and deletion

Terms/privacy acceptance is explicit; marketing consent, if offered, is separate and off by default. Location access is contextual and user-initiated, with a manual location path and no background location unless separately approved. The privacy notice and app-store declarations must describe the deployed build, SDKs and actual recipients—not this proposal.

The customer screens include in-app deletion and an external public deletion resource (S55–S58). The eventual workflow should explain what will be deleted, retained and why; verify identity proportionately; revoke sessions; and return a request reference/status. Retention exceptions and timelines are **Open** for legal approval. Never use support as the only deletion route. Avoid claiming a deletion backend or public page is already implemented.

---

## 8. Security architecture

### 8.1 Core controls

- Server-authoritative authorization for every request, booking, quote, payment and deletion object; deny by default.
- Least-privilege customer and Operations access. Operations staff identities/roles are provisioned and governed outside the customer app; no staff sign-up or customer-app staff mode.
- No client-supplied role, workflow status, quote amount, payment status, or assignment is trusted.
- Session tokens stored using platform-appropriate secure storage; expiry, rotation/revocation and reauthentication requirements are implementation decisions to confirm.
- Rate-limit sign-in/verification, request submission, consent recording, quote decisions, payment attempts and public deletion lookup. Values are proposed until abuse and service baselines are established.
- References and deep links carry opaque IDs only; never put names, phone numbers, full addresses or coordinates in a URL.
- Allow-list structured log fields; scrub crash reports; no request free text, service/location data, tokens or provider-sharing payloads in logs or analytics.
- Customer push content is minimal and non-sensitive. Push is a hint; app refresh obtains authoritative status.
- Store secrets only in approved server-side secret management. No private key, service credential, payment secret or webhook secret in the client.

### 8.2 Threats and mitigations

| Threat | Mitigation / verification |
|---|---|
| Cross-customer record access (IDOR) | Per-object ownership authorization; test two separate customer accounts against all endpoints and deep links |
| Forged status, quote or payment result | Server-only transitions; amount from authoritative quote; server-side payment verification; reject client-supplied states |
| Provider disclosure before consent | Fail-closed integration gate; test no-provider-notice on submit and every absent/declined/invalid consent case |
| Sensitive-data leakage via telemetry | Field allow-lists; inspect logs, analytics, crash traces, notifications and URLs with synthetic fixtures |
| Account enumeration | Neutral authentication and public deletion responses; rate limits and proportionate verification |
| Replay/double submission | Idempotency keys for request, quote decision, payment attempt and deletion operations; replay tests |
| Privilege escalation | Server-owned staff role; least privilege; audit all Operations access and mutations |
| Lost/delayed payment callback | Verify provider signature if a gateway is later selected; deduplicate provider events; reconcile from authoritative provider state |
| Compromised dependency | Review/pin dependencies, vulnerability/license scan, minimize third-party SDKs |

Payment webhook specifics, access-control technology and staff authentication approach remain proposed/unverified until a provider/platform and Operations security model are approved.

---

## 9. Reliability, error handling and customer status

| Failure | Required customer behavior |
|---|---|
| Offline before submission | State clearly that the request was not sent; preserve a local draft where safe; never silently queue an urgent request |
| Timeout after submit | State that outcome is unknown, not failed or successful; retry with the same idempotency token or refresh to reconcile |
| Duplicate tap/retry | Disable while in progress and rely on server idempotency; do not create duplicate requests/charges |
| Status feed/realtime unavailable | Refetch on resume and provide a safe refresh/polling fallback if implemented; show last-updated/stale state |
| Operations has not reviewed yet | Show the authoritative pending state and next known step without inventing an SLA |
| Consent unavailable/declined | Do not notify/disclose to provider; explain impact and available customer action |
| Quote expired/replaced | Show authoritative current revision/state; do not allow stale decision to overwrite it |
| Payment app/provider return uncertain | Show pending/uncertain; query server/provider-confirmed status before offering a retry or success |
| Map/location unavailable | Preserve typed/manual address entry; no background location; never block the whole request solely on permission denial |
| Provider visit status stale | Mark stale and last updated; do not invent arrival/completion or show clinical information |
| Service maintenance | Explain the block, allow safe retry, keep verified emergency guidance accessible when available |

A request reference is a display handle, never a secret. Staleness thresholds, polling intervals, retry limits, retention and operational service windows are **Open**. Idempotency and reconciliation mechanisms are proposed until an implementation is selected.

---

## 10. Notifications, deep links and accessibility

Notifications should contain category, opaque ID and safe generic text only; do not include patient details, clinical information, exact route/address or phone number on a lock screen. Deep links authenticate the customer before loading content and return not-found for inaccessible records. An inbox or push provider is not assumed to exist; any push service is an unverified integration proposal.

Accessibility and localisation are product requirements across S1–S64: English/Kannada journeys; scalable text; screen-reader names and logical focus; sufficiently large touch targets; status not encoded by colour alone; reduced-motion behavior; clear validation; and a usable manual path when location or network permissions fail. Detailed visual tokens, component styling, icon assets and motion specifications are outside these four files and remain unspecified here.

---

## 11. Operations and observability

Operations is the single staff counterpart to the customer app. Its approved workflow must support intake, contacting/verifying the customer, provider coordination after recorded consent, home-service quote issuance, ambulance allocation coordination, and updating the customer-visible status/summary. This document does not prescribe the implementation or permissions of that dashboard.

Recommended operational signals (proposal): request submission success/failure, unresolved submissions, time-to-first customer-visible status, consent-gate failures, provider disclosure audit events, quote delivery/decision, payment pending/reconciliation where enabled, stale visit/trip status, notification errors if applicable, deletion backlog, and crash-free sessions. Use aggregate counts/rates; do not build patient-level analytics.

Operational safeguards:

- Audit sensitive Operations access, consent evidence, customer-visible status changes, quote issuance and provider data-sharing actions. Avoid clinical payloads in audit logs.
- Provide runbooks for stuck/unknown submissions, consent-gate failure, stale status, quote discrepancies, uncertain payment, deletion backlog and suspected data exposure.
- Set support/response expectations, staleness thresholds and service-level targets only after Operations establishes them.
- Preserve traceability between customer reference and an authorized Operations lookup without making the reference itself an access credential.
- Keep provider verification evidence and internal Operations notes out of customer-facing records.

---

## 12. Testing and release criteria

Testing must cover the current PRD requirements and **the same 64 IDs S1–S64** in the included inventory and sitemap. Screen and status test coverage must not rely on a missing asset or external design document.

| Layer | Required checks |
|---|---|
| Unit/domain | Field validation, consent ordering, customer status mapping, idempotency handling, quote decision rules, stale-state presentation, no clinical-record model/field |
| Screen/widget | Loading, empty, offline, validation, failure, pending, stale, accessibility, long Kannada copy and text scaling for applicable screens |
| Integration | Sign-up/verification as supported; request draft/manual location; submit/retry; booking refresh; Operations contact/verification then consent; provider disclosure only after recorded grant; decline path; quote decision; conditional payment; deletion |
| Authorization/security | Two-customer isolation; unauthorized object IDs; staff/customer boundaries; server-only state transitions; enumeration behavior; secrets scan; sensitive-data audit |
| Payment (only when enabled) | Duplicate tap/replay; delayed/out-of-order callback; app background/reopen; unknown/pending status; safe retry; server-confirmed outcome; no rehabilitation payment route |
| Privacy | Inspect logs, analytics, crash reporting, URLs, push and stored fields; prove clinical notes/records are absent; test consent grant/decline and non-disclosure before grant |
| Resilience | Offline, slow responses, timeouts, retry after server commit, app restart, stale data and maintenance behavior |
| Accessibility/localisation | Screen reader, focus order, touch-target and contrast checks; English/Kannada; reduced motion and enlarged text |
| Release | Store declarations, privacy policy, deletion path, service/provider claims, payment scope and actual processors match the deployed build |

Before release, Operations and privacy/legal owners must approve the provider-sharing consent and data scope; Finance/legal must resolve any payment/tax/payout behavior being enabled. **No release test may treat a proposed backend, provider, payment gateway, or platform as already selected or deployed.**

---

## 13. Open decisions register

| Area | Open decision / owner |
|---|---|
| App technology | Production framework, platform minimums, routing/state/testing libraries — Product/Engineering |
| Backend and hosting | API, database, identity/auth, access-control mechanism, environments, residency, backups — Engineering/Security/Legal |
| Status contract | Canonical internal transitions and customer-visible labels/actions — Operations/Engineering |
| Service/provider catalogue | Verification evidence, eligible listing fields/filters, service regions and correction process — Operations/Compliance |
| Provider consent | Exact minimum-data scope, purpose wording, recording, withdrawal and decline behavior — Operations/Privacy/Legal |
| Maps/location | Map/geocoding vendor, terms, retention, accuracy and cost — Engineering/Finance/Privacy |
| Messaging/push | OTP, email/SMS, push provider, content and retention — Engineering/Operations/Privacy |
| Home-service economics | Fee collection timing, payout timing and tax treatment — Operations/Finance/Legal; **10/90 split itself is confirmed** |
| Rehabilitation | Each centre's commercial, billing and customer-payment terms — Operations/each centre; **no platform commission or payment flow currently** |
| Payment integration | Whether/when ambulance and home-service payment is enabled, payment provider, methods, deposit/refund/invoice rules — Product/Operations/Finance/Legal |
| Legal/privacy | Retention schedule, deletion exceptions, processor list, policy wording and regional requirements — Privacy/Legal |
| Operational expectations | Coverage, emergency contact details, response windows, stale thresholds and runbooks — Operations |
| Visual system | Detailed tokens/components/assets/motion — outside these four documents; remains unspecified here |

---

## 14. Traceability to the customer documents

- `customer prd.md` defines the customer rules, requirements, release scope, shared states, privacy, payment and open decisions.
- `include screens.md` is the numbered production inventory for **S1–S64**, including the 4-tab structure and provider consent/visit surfaces.
- `sitemap.md` defines the same screen numbering, routes, entry points and customer flows.

If these files diverge, preserve the confirmed rules in §1, maintain the exact four production tabs, and reconcile the S1–S64 inventory and sitemap before implementation. No absent document or asset is required to interpret this architecture.