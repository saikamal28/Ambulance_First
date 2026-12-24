# AUTHORITATIVE PROVIDER APP UPDATE — 4 November 2026

> This decision supersedes any earlier references in this documentation set to separate Organization Staff and Individual Clinician apps, separate app shells, or different primary navigation structures.

## One shared Provider mobile app

Ambulance First will have **one shared Provider mobile app** for every Home Care provider type and Rehabilitation service providers/centres. All provider types use the same app shell, common screen structures, shared components, and the same three primary navigation destinations:

1. **Home** — provider dashboard, incoming booking/connection requests, accepted upcoming work, alerts, and relevant action prompts.
2. **Appointments** — incoming and accepted Home Care bookings plus Rehabilitation requests/appointments, with role-appropriate filters and details.
3. **Profile** — individual or centre profile, provider type, services/specialties, credentials and verification, approved availability/coverage settings, notification preferences, security, help, legal/privacy, and sign-out.

There are exactly these three primary navigation icons/tabs: **Home, Appointments, Profile**. Authentication, onboarding, booking detail, accept/cancel confirmation, notifications, settings, and help are secondary screens or flows reached from these tabs; they are not additional primary tabs.

The shared shell does not mean every provider sees every record or action. The backend scopes records to the signed-in provider, centre, membership, service category, and assignment/recipient. The app uses role- and service-aware content, fields, filters, and actions within common screen templates. Doctors, nurses, lab/sample staff, attendants/caregivers, dietitians, equipment/medicine staff, and rehabilitation providers/centres share the same app structure.

## Provider types shown in the Customer Home Care catalogue

The six Home Care provider-type groups and catalogue counts shown in the supplied reference image are:

| Provider type | Catalogue description | Services |
|---|---|---:|
| Doctor | Consultations and doctor-led procedures | 2 |
| Nurse | Nursing, injections, ICU support, and maternal care | 8 |
| Lab & Samples | Home sample collection and health checks | 2 |
| Attendant & Caregiver | Daily living and patient support | 3 |
| Dietitian | Nutrition and diet consultations | 1 |
| Equipment & Medicines | Equipment setup and prescribed medicine delivery | 2 |

These groups total 18 Home Care services. The service-to-provider mapping and eligibility remain category-configured backend data. The reference image's old “Operations assigns verified clinician” captions are **not** the current workflow; the latest owner decision below governs routing.

## Current Home Care booking and provider action policy

- For doctor-provided Home Care categories, the customer selects an eligible doctor; the booking is routed directly to that selected doctor.
- For every other Home Care category, the customer books the service category without selecting an individual staff member; the booking is routed directly to the eligible relevant provider/staff recipient or pool, and the relevant staff member accepts it.
- **No routine Operations involvement** in any Home Care booking, verification, consent coordination, assignment, acceptance, scheduling, or follow-up.
- Providers primarily view bookings and accept them. Acceptance is only successful when confirmed by canonical backend state.
- Only doctors may cancel Home Care appointments. Non-doctor Home Care providers have no cancellation action.
- Operations is involved only when a doctor cancels within the two-hour-before-appointment window, to coordinate a replacement doctor. A replacement is not confirmed until the backend records it.
- Customer-side authorization/data-sharing, where required, is handled in the Customer App/backend and enforced by backend policy, not by Operations.
- The exact inclusive/exclusive rule at precisely T−2:00 remains open and must be decided before production.

## Rehabilitation within the same Provider app

Rehabilitation services and centre/provider requests are accessible in the same shared app and use the same Home, Appointments, and Profile shell. Rehabilitation remains a distinct service workflow: the centre/provider handles suitability, assessment, scheduling, fees/payment terms, and clinical records. The platform stores only the minimum connection/request status and approved customer-visible non-clinical summary. Centre confirmation is required before the customer-facing connection/appointment is labelled confirmed. Do not apply Home Care provider cancellation rules to Rehabilitation unless separately approved; the centre-led response/cancellation contract remains a separate open/verified policy.

## Common screen model

Use common templates for Home dashboard, booking/request inbox, appointment/request detail, accept confirmation, appointment status/timeline, notifications, profile, credentials/verification, service capabilities, availability/coverage (only where approved), account/security, help, privacy/legal, and sign-out. Render or hide actions according to server-authorized capabilities and service workflow. Avoid separate apps or separate tab bars by provider type.


---

## Earlier material retained for traceability

The material below contains earlier proposals and inventories. Where it describes two separate provider apps, separate organization/individual shells, additional primary navigation destinations, Operations assignment/verification for Home Care, or Rehabilitation outside the shared Provider app, it is superseded by the authoritative update above. Reuse compatible screen-level details only within the single shared app and the three-tab navigation model.

---

> **AUTHORITATIVE POLICY UPDATE — 4 November 2026 (supersedes earlier Home Care routing text in this document)**
>
> **Home Care is provider-direct; Operations has no routine role.** For a Home Care category configured as doctor-provided, the customer selects an eligible listed doctor and the booking is routed directly to that doctor. For every other Home Care category, the customer books the service category without choosing an individual staff member; the booking is routed directly to the eligible staff pool/member responsible for that category, and the relevant staff member accepts it. Provider acceptance is the provider-side response; it must be reflected from canonical backend state.
>
> **Cancellation:** only a doctor may cancel a Home Care appointment. Nurses, attendants, technicians, dietitians, delivery staff, and other non-doctor Home Care providers have no cancellation action. Operations is not involved in ordinary booking, verification, consent coordination, assignment, acceptance, scheduling, or follow-up. Operations becomes involved only when a doctor cancels within the two-hour-before-appointment window, to coordinate a replacement doctor. A replacement is not confirmed until the backend records the replacement. The exact inclusive/exclusive treatment of precisely T−2:00 remains an open policy decision.
>
> Customer-side authorization and data-sharing choices, where required, are captured in the Customer App/backend and enforced by the backend; they are not an Operations gate. Provider pre-acceptance disclosure remains limited to the minimum fields permitted by the approved privacy policy. Clinical records remain provider-side.
>
> This change applies to **Home Care only**. Ambulance transport and Rehabilitation workflows retain their separate ownership and rules. Rehabilitation is not converted into this Home Care provider-acceptance flow.

---

## Home Care booking and provider actions — current rule
1. The backend routes a booking directly to the selected doctor when the service category is configured as doctor-provided.
2. For all other Home Care categories, the backend routes the category booking to eligible staff; the customer does not select an individual staff member.
3. Provider app focuses on incoming booking visibility, booking details within authorized disclosure scope, and accept action. Provider acceptance is server-confirmed.
4. Only a doctor may cancel a Home Care appointment. Non-doctor providers have no cancel action.
5. A qualifying doctor cancellation within two hours before the appointment creates the only routine Operations handoff: replacement coordination.
6. No Operations verification, consent coordination, offer creation, allocation, or routine follow-up is part of the provider flow.

# Ambulance First — Provider Mobile Apps: Product Requirements

**Version:** 1.0 · **Date:** 2 November 2026  
**Status:** Proposed requirements; owner-confirmed constraints are identified separately from open contracts.  
**Related documents:** `00_provider_decisions.md`, `architecture.md`, `include screens.md`, `sitemap.md`.

## 1. Purpose and product boundary

Ambulance First has two provider-facing mobile apps. The **Organization Staff app** serves staff at care centres, clinics and rehabilitation centres. The **Individual Clinician app** serves independent doctors, nurses and therapists. Each app enables an authorized provider to review an eligible offer, respond, coordinate availability, manage assigned work, report permitted visit/booking status, and provide a customer-visible summary where that workflow applies.

These are coordination tools, not clinical systems. They must not collect, author, store, or expose clinical notes, diagnoses, treatment plans, or a full clinical record. The provider maintains any clinical record under its own custody and outside the Ambulance First platform. Platform care data is limited to the request, provider/visit status, and customer-visible summary, with account/identity/verification data handled as a separate governed concern.

The provider apps are downstream of Customer and Operations workflows. They do not replace customer choice, Operations contact/verification, consent capture, ambulance dispatch, driver operations, or any finance function.

## 2. Product objectives and non-goals

### Objectives

1. Let a verified and properly consented-to provider receive a privacy-minimized offer and make an informed accept/decline decision.
2. Clearly distinguish a home-service appointment from rehabilitation-centre booking coordination.
3. Make the agreed home-service provider share visible before acceptance/confirmation without inventing collection or payout mechanics.
4. Coordinate availability and slot proposals without representing a proposed slot as confirmed.
5. Give each provider a reliable view of only its/ their assigned offers and permitted work.
6. Give customers accurate, minimal status updates and a customer-visible summary without transferring clinical records to the platform.
7. Surface failures, stale data, no-response and exceptions honestly, with a clear Operations coordination boundary.

### Explicit non-goals

- Ambulance allocation, dispatch, driver assignment, trip telemetry, or driver-side trip execution.
- Billing, platform checkout, payment collection, refunds, invoice issuance, tax, payout, settlement or dispute administration.
- Global customer search or access to unassigned customers/requests.
- EHR/EMR, clinical documentation, diagnosis, treatment plans, clinical decision support, or clinical-note storage.
- Customer consent capture or Operations verification; provider app consumes server-confirmed eligibility only.
- In-app medical advice or medical/legal claims.
- An assumption that the provider is licensed, certified, verified, available, or endorsed based solely on account/app access.

## 3. Users and access scope

| User | App | Permitted scope (proposed, subject to server contract) | Exclusions |
|---|---|---|---|
| Organization staff member | Organization Staff app | Offers addressed to that organization; organization visits; minimum organization roster/assignment tools if separately authorized. | Other organizations; non-member clinician assignments; global customer search; clinical records. |
| Independent clinician | Individual Clinician app | Offers and visits explicitly assigned to that clinician. | Other clinicians' work; organizations' full queues; global customer search. |
| Organization-authorized coordinator | Organization Staff app | Organization-scoped work and, if authorized, assignment of a visit to an eligible clinician within that same organization. | Cross-organization work, clinical notes, billing/payout admin. |
| Operations staff (external to these apps) | Operations workspace | Contact/verification, consent check, provider coordination/exception ownership according to Operations contract. | No provider-app role is implied. |

Role names, capabilities, membership management and whether centre staff may assign work are open. Authentication establishes identity but must not itself grant access to a request. Server authorization must check organization membership or individual assignment for every read and write.

## 4. Eligibility gates and disclosure model

### Gate sequence (mandatory)

1. Customer submits a request; submission alone is not provider eligibility.
2. Operations contacts the customer and completes its required verification work.
3. Customer gives explicit, recorded consent to share the specified information with the recipient/purpose covered by the eventual consent contract.
4. Backend validates both gates, audience, current request state and provider eligibility before generating an offer, exposing it in an inbox, or sending a notification.
5. Before acceptance, provider sees only the minimum necessary request summary. Full address and phone remain hidden.
6. If the provider accepts and the server confirms the assignment, the server may release only those contact/location fields that the consent scope and approved policy permit. If consent does not permit release, or assignment is not confirmed, fields remain hidden and the app provides a safe coordination path.

The gate must fail closed. The client cannot infer consent from a notification, request status, a previous offer or cached data. Consent wording, recipient granularity, withdrawal and release policy remain open. The backend must make the decision authoritative.

### Pre-acceptance information

Proposed minimum offer content: service category (home service or rehabilitation), concise customer-requested service summary, broad service area rather than full address, requested date/time window, non-identifying reference, relevant scheduling constraints, offer expiry if approved, and the home-service net-share display when a valid approved price exists. No customer name, exact address, direct phone, detailed clinical history, notes, diagnosis, treatment plan or uploaded clinical document should appear by default. Exact allow-list requires Privacy/Product approval.

Push previews and lock-screen notifications must be generic (for example, “A new work offer is available”) and must not contain a name, condition, address, phone, detailed service request, or commercial amount. The signed-in app fetches authorized detail after session and server checks.

## 5. Workflows and requirements

### 5.1 Home-service appointment workflow

Home service is a provider visit appointment, not rehabilitation placement. Requirements:

- **HS-01 Offer receipt:** The eligible provider sees the minimum necessary summary only after both verification and consent gates pass.
- **HS-02 Commercial transparency:** Before accept/confirm, show the 90% provider share and 10% platform share, and show the agreed net provider share as a currency amount only when the approved price and calculation basis support it. If amount/basis is absent or inconsistent, disable acceptance or show “share details unavailable—contact Operations”; never guess.
- **HS-03 Response:** Provider can accept or decline. Acceptance is not successful until server confirmation. Decline reason taxonomy and whether free text is allowed remain open; keep reasons non-clinical and minimal.
- **HS-04 Scheduling:** Provider can indicate availability or propose one or more slots. A proposal is not a confirmed appointment. Confirmation requires the server-returned state after the authorized coordination/customer confirmation process. Never display a slot hold unless a verified contract provides one.
- **HS-05 Assignment:** The provider sees assigned appointment work only. Organization staff see their organization’s scope; an independent clinician sees only directly assigned work.
- **HS-06 Visit status:** Candidate statuses are scheduled, started, completed, cancelled and no-show. The allowed actor, transitions, timestamps, correction policy and customer labels are open; the UI may offer an action only if server policy authorizes it.
- **HS-07 Rescheduling/cancellation:** Provider submits a reschedule/cancellation request or permitted transition and receives a server-confirmed result. Pending coordination is not “rescheduled” or “cancelled.” Terms, reasons, notice periods and consequences are not assumed.
- **HS-08 Customer summary:** At completion, provider may submit a short, customer-visible, non-clinical summary only if the approved field policy allows it. No charting or clinical narrative. The customer summary is distinct from provider-held clinical records.
- **HS-09 Exceptions:** Provider can flag unable-to-attend, customer unavailable, no response, lateness, access/logistics issue, or a no-show observation using approved reason codes and minimum information. Operations coordinates; app must not imply a clinical or emergency escalation pathway.

### 5.2 Rehabilitation booking coordination workflow

Rehabilitation is a separate centre coordination flow; it is not a home-service appointment and does not use platform commission.

- **RH-01 Offer receipt:** Rehabilitation centres receive only eligible, consented offers for their organization. Individual clinicians receive rehabilitation work only if a future, explicitly approved workflow assigns it to them; the baseline assumes centre-led coordination.
- **RH-02 Coordination response:** Centre may accept/decline the coordination request or request clarification through an approved Operations path. It may propose available slots; a proposal is not a confirmed booking.
- **RH-03 Booking confirmation:** The centre and customer coordination process must yield a server-confirmed booking state before the app shows “confirmed.” Customer confirmation mechanics remain open.
- **RH-04 No commission/payment claims:** No platform commission applies. Do not show home-service 90/10 language for rehabilitation. No platform checkout, charge, invoice, or payment status is offered. Unless later approved, fee/payment terms are handled between customer and centre; the app must not invent details or assert that a direct-payment action is built in.
- **RH-05 Status and summary:** Coordination status may be customer-visible. Any post-booking service/visit status or summary is enabled only if the relevant operational contract is approved. Clinical documentation remains off platform.
- **RH-06 Centre scope:** Staff see only their own centre’s coordination requests; no cross-centre access.

### 5.3 Availability, no response and exceptions

- Provider availability is provider-declared information, not guaranteed capacity. Do not auto-accept offers or promise a response time.
- A slot proposal, decline, accept, reschedule, cancellation, status change and summary submission are idempotent server commands with visible pending states. The app must not show a success state before server confirmation.
- No response must remain distinct from decline and expiry. Response windows, offer expiry, reminders and escalation are open. Until decided, render server state and provide “Contact Operations” where enabled; do not invent a countdown/SLA.
- If Operations does not respond, the app should preserve the exception and its server-confirmed timestamp, show the current coordination state as pending, and provide a configured support route. No automatic rerouting, customer reassignment, or provider penalty is implied.

## 6. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Two separately named app shells and onboarding/access policies for organization staff and individual clinicians. | Must |
| FR-02 | Authenticated session with secure token handling, session expiry, sign-out, re-authentication, and server-side account revocation support. | Must |
| FR-03 | Server-authorized, paginated offers and assigned-work lists, scoped to signed-in identity and active organization membership/individual assignment. | Must |
| FR-04 | Offer detail shows gate-approved minimal data; pre-acceptance address/phone are absent from payload and UI. | Must |
| FR-05 | Accept/decline responses are server-confirmed, retry-safe and conflict-aware. | Must |
| FR-06 | Home-service offer displays the confirmed 10%/90% split and a defensible net provider share before acceptance/confirmation; otherwise acceptance is held pending clarification. | Must |
| FR-07 | Rehabilitation coordination is visually and functionally separate, has no platform commission, and contains no platform checkout/payment action. | Must |
| FR-08 | Availability and slot proposals are clearly marked proposed until confirmed by the authoritative system. | Must |
| FR-09 | Authorized visit status, rescheduling, cancellation and exception actions render only when permitted by server state. | Must |
| FR-10 | Customer-visible summary input is restricted to approved non-clinical fields; no clinical-note field or attachment is available. | Must |
| FR-11 | Notifications are privacy-safe, deep links reauthorize on open, and notifications never grant access. | Must |
| FR-12 | Lists and details show last-updated/stale state and allow explicit refresh; offline writes queue only if a future policy explicitly allows it. | Must |
| FR-13 | Organization-only roster/assignment surface is hidden from individual clinicians and still protected by server authorization. | Must, if this capability is approved; otherwise omit P22 functionality |
| FR-14 | Audit events capture actor, organization/provider scope, action, target ID, timestamp, result, consent/eligibility gate reference, and correlation ID without clinical payload. | Must |
| FR-15 | App provides accessible text scaling, screen-reader semantics, focus handling, localization-ready copy, and reduced-motion behavior. | Must |
| FR-16 | Analytics/crash diagnostics use allow-lists and exclude identity, request content, phone, location, consent text and clinical data. | Must |
| FR-17 | No global customer search, ambulance/driver tools, billing/payout admin, or clinical record features. | Must not |

## 7. Non-functional and accessibility requirements

- **Privacy/security:** Least privilege, server-enforced organization/assignment scoping, secure token storage, reauthorization after resume/deep-link, no sensitive notification previews, no PII in logs/analytics, audited access and mutation, and safe sign-out/device revocation. Exact retention and screenshot protections remain open.
- **Resilience:** Every network action supports loading, server-confirmed success, typed failure and retry where safe. After timeout, show “status unknown—refresh” rather than success/failure speculation. Mutations use idempotency keys and concurrency/version checks where supported.
- **Offline/stale:** Cached records are read-only, visibly timestamped, and may be hidden on sign-out or when stale beyond a policy threshold. Never accept, decline, mark a visit, expose protected fields, or confirm a booking offline. Do not cache full address/phone unless a separately approved secure-storage policy allows it; default is not to persist them.
- **Accessibility:** Target WCAG 2.2 AA principles as a design target (not a compliance claim): screen-reader labels, logical focus order, non-color status encoding, accessible charts/calendars, minimum 48 dp/touch target where platform conventions permit, large text without clipping, contrast checks, dynamic text, reduced motion, and clear validation. Validate with assistive-technology testing on supported platforms.
- **Localization:** Externalize all user-facing strings. Locale, supported languages, calendars, time zone, and right-to-left needs require launch decision; use locale-aware dates/times and explicit time zone when ambiguity is possible.
- **Performance:** Paginate lists, avoid eager fetching of customer details, cancel obsolete requests, limit background refresh, and monitor cold start/list load on agreed device/network profiles. Numerical SLOs are open.

## 8. Success measures (proposed, no target set)

Measure only with privacy-reviewed, aggregate events: eligible-offer delivery/visibility, provider response rate and latency, stale/offline action prevention, slot proposal-to-confirmation outcome, scheduling exception resolution, status accuracy, and summary completion where enabled. Targets, attribution, retention, and analytics consent are open. Do not use metrics to infer clinical quality or provider performance without separate approval.

## 9. Acceptance criteria / release gates

A release candidate is not ready until all of the following are true:

1. Both consent and Operations verification gates are enforced server-side and covered by negative tests; there is no provider notification on request submission alone.
2. Pre-acceptance service responses, notifications, logs, caches, deep links and error messages do not disclose full address/phone or excess request detail.
3. Post-acceptance data release is server-authorized and bound to allowed consent, confirmed assignment and recipient scope; unauthorized direct API calls fail.
4. Organization staff cannot access a different organization’s offers, appointments or roster. Individual clinicians cannot access other clinicians’ assigned work.
5. Home-service provider share presentation is validated against an approved price basis; missing/unclear amount blocks acceptance or is clearly escalated. No collection, payout, tax, refund or invoice mechanics are implied.
6. Rehabilitation contains no platform commission or platform checkout/payment assertion.
7. Clinical notes, diagnosis and treatment-plan fields do not exist in platform forms, payloads, databases, notifications, analytics or logs; free text is reviewed for accidental overcollection risk.
8. Proposed slots, status changes and actions are not displayed as final before server confirmation. Duplicate, stale-version, timeout and conflict cases are tested.
9. P01–P27 inventory and sitemap remain aligned; inaccessible or uncontracted features are hidden/disabled, not simulated as production.
10. Privacy, security, accessibility, localization, notification, retention, provider onboarding/verification and API contracts are signed off by accountable owners.

## 10. Open questions

The decision register is authoritative. Highest-priority blockers are provider verification/eligibility; customer directory and matching/selection; consent wording/recipient and field allow-list; exact post-acceptance contact release; home-service price basis and payment/settlement terms; rehab fee/payment disclosure; lifecycle/slot/exception rules; authentication and organization roles; and all provider backend/API contracts. No production behavior should be inferred for an unresolved item.
