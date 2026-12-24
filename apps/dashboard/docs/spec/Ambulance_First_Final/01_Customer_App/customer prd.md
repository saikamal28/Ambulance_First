# Ambulance First — Customer App: Product Requirements Document

Version 1.2 · Owner: Product · Audience: product, design, engineering, operations, compliance
Companions: `include screens.md` (64-screen inventory) and `sitemap.md`. Detailed visual-system specifications and production platform/provider/payment selections are outside these files and remain unspecified or open unless explicitly confirmed below.

> **Scope.** This PRD defines the production customer module. Product requirements, screen numbering, and navigation are maintained in the companion inventory and sitemap. Detailed visual-system rules and implementation/vendor selections are outside these files unless explicitly identified as confirmed or open below.

---

## 1. Summary

Ambulance First's customer app lets a family member **request medical transport** (road ambulance, air, rail, transfer after death) for a patient, see what happens next, decide on an Operations-issued quote for ambulance transport or home services, take any customer-authorized payment action through a secure provider where applicable, and follow the trip or provider visit. It is deliberately **price-free at request time**: Operations reviews the request and issues the authoritative quote later.

The module is the *customer’s* view of an operation run by Operations and selected service providers. It requests, reads confirmed status and customer-visible summaries, chooses a provider where offered, explicitly controls consent to share minimum necessary request data, decides on quotes, and performs any supported payment action. It does not dispatch, author quotes, set status, or store clinical records.

---

## 2. Goals and non-goals

### Goals

1. A stressed person can **submit a complete, correct request in under a few minutes, one-handed**, in English or Kannada.
2. The customer always knows **what has actually happened** (confirmed, pending, stale, failed) and **what happens next**.
3. Quote acceptance and payment are **unambiguous, secure and never double-charge**.
4. Privacy is real: minimal data, clear purposes, working in-app **account deletion**, accurate store declarations.
5. Release-ready for Apple App Store and Google Play without rework.

### Non-goals (explicitly out of the customer app)

| Out of scope | Owner |
|---|---|
| Dispatching an ambulance; promising response times or vehicles | Operations / dispatch |
| Authoring or editing a quote; setting price, status or assignment | Operations / platform |
| Verifying requests and coordinating service | Operations dashboard |
| Raw card entry or storing card security codes | Payment provider UI |
| Driver, doctor, EMT workflows | Their own apps |
| Store in-app-purchase billing for the fare | Not applicable (physical service) |
| Collecting money at request submission | Never |

---

## 3. Users

| Persona | Description | Needs |
|---|---|---|
| **Account holder / requester** (primary user) | Family member or guardian arranging transport, often under stress, often at night, often one-handed. English or Kannada. | Fast, forgiving request flow; honest status; clear quote and payment; urgent help route |
| **Patient** (not a user) | Person being transported. Only the minimum non-clinical request details needed for coordination are entered *about* them. | Dignity and privacy; no diagnosis, clinical notes or full medical history in the platform |
| **Emergency contact / guardian** (not a user) | Person Operations may contact | Clear purpose; per-booking choice of who applies |
| **Returning family** | Repeat bookings for the same relatives | Saved patients/addresses with confirmation before reuse |

Operations staff, selected service providers and crews appear in the module only as **labels, approved provider choices and contact routes**, never as users of the customer app.

---

## 3.1 Product principles

1. **Price-free request, server-authoritative everything.**
2. **Honest states:** no invented fare, ETA, vehicle or "paid" badge.
3. **Urgent ≠ guaranteed.** Urgent is a priority request.
4. **Emergency routes are separate from this app.** Urgent help distinguishes calling emergency services from contacting Operations; neither is presented as dispatch unless a real integration exists.
5. **Data minimization** for health, location, contact and payment data.
6. **Deletion is easy to find** and works without support.

---

## 4. Scope by release

| Release | Contents | Screens (see `include screens.md`) |
|---|---|---|
| **R1 — Identity and request** | Entry, auth, verification, profile, location explainer, Home, four-tab shell, transport request, service catalogue and provider directory/details, home-service request, rehabilitation coordination request, post-Operations customer consent, acknowledgement, Bookings list/detail/timeline, cancel, urgent help, notifications basics, legal and privacy, **deletion (store gate)** | 1–24, 43, 46–48, 50, 52–63 |
| **R2 — Quotes** | Quote list/detail, accept/decline for ambulance transport and home services; Operations authors quotes, customer decides | 25–27 |
| **R3 — Payments** | Supported payment flow for ambulance transport and home services, payment method, provider hand-off, processing, success, failure, transactions, refunds, invoices; no rehabilitation-centre payment flow | 28–38 |
| **R4 — Trip and provider visit** | Ambulance tracker, contact/safety, arrival/completion, feedback, help and support, provider visit status/summary, saved profiles, security/sessions | 39–42, 44, 45, 49, 51, 64 |

Feature flags gate R2–R4 so the app never promises what Operations cannot yet deliver. If Operations issues quotes outside the app before in-app quotes exist, Bookings shows status only and says Operations will contact the customer. The production tab set is fixed: Home, Bookings, Services, Profile.

---

## 5. Functional requirements

IDs are stable for traceability. **Must** = required for the release the item belongs to. Screen numbers refer to the production inventory (S#).

### 5.1 Entry and access (S1–S11)

| ID | Requirement | Priority |
|---|---|---|
| ENT-1 | Launch restores a secure session and checks service status; signed-in → Home, signed-out → Welcome. | Must |
| ENT-2 | A maintenance or minimum-version block explains why and offers retry/support; never a blank spinner. | Must |
| ENT-3 | Language (English, Kannada) and service region can be chosen when not inferable; manual area selection works without location. | Must |
| ENT-4 | A "not serviceable" result states what *is* supported and never implies dispatch. | Must |
| ENT-5 | **Urgent help** is reachable without an account (Welcome and signed-in shell). It states what the app can and cannot do, shows the verified regional emergency number, and separates *call emergency services* from *contact Operations*. A call action appears only if the number is verified. | Must |
| AUTH-1 | Sign-in methods: email+password, mobile+OTP, Google, and **Sign in with Apple on iOS** when Google/social is offered (Guideline 4.8 review). | Must |
| AUTH-2 | Create account collects full name, mobile, email, password (first-party). Guardian/emergency contact collected before first booking but **optional** unless operations justifies mandatory. | Must |
| AUTH-3 | Terms and Privacy acceptance is an explicit affirmative action; **marketing consent is separate and unchecked**. | Must |
| AUTH-4 | Email and mobile verified **separately** with masked destination, expiry, resend cooldown, rate limit, change-destination. A social provider's email is not proof of mobile control. | Must |
| AUTH-5 | Provider return handles loading, cancellation, error, and account-link conflict ("sign in to link"); no silent duplicates; no provider passwords in-app. After provider sign-in, collect/verify required mobile and guardian fields. | Must |
| AUTH-6 | Sign-in errors are non-revealing; password visibility, autofill and loading state present. | Must |
| AUTH-7 | Self-service recovery by verified email/phone with expired-code, too-many-attempts and delivery-failure states; support is never the only path. | Must |
| PROF-1 | Profile shows verified name/email/mobile and emergency contact; changes to verified channels require re-verification. | Must |
| PROF-2 | The booking asks which authorized contact applies **per patient**; one stored guardian is never assumed for every transport. | Must |
| LOC-1 | A contextual explainer precedes the OS location prompt; location is requested **When In Use**, only when the user taps "Use my location"; no background location. | Must |

### 5.2 Home, services and provider discovery (S12–S15, S59–S60)

| ID | Requirement | Priority |
|---|---|---|
| HOME-1 | Home keeps four destinations (Home, Bookings, Services, Profile); planned and urgent request entries come first, then honest activity summary, transport options, urgent-help shortcut. | Must |
| HOME-2 | Home shows only the signed-in user's real records and supports loading, first-use empty, offline and service-unavailable states. | Must |
| SVC-1 | Services lists only categories offered in the selected region with coverage, whether operations review is needed, and how to start. | Must |
| SVC-2 | Service detail explains intended use, required info, area, constraints; ICU/NICU/oxygen are described as **requested capability subject to review and availability**. Transfer after death has its own respectful content. | Must |
| SVC-3 | Coverage check yields: available / Operations review required / not available with alternatives. On rejection, **entered data is preserved**. | Must |
| SVC-4 | Home services and rehabilitation coordination are separate bookable service categories in Services. Eligible providers are verified organizations/clinics/rehab centres or independent doctors, nurses, and therapists. Customers can browse provider details, filter the directory, and choose a provider where the category is offered. Verification and service availability are represented only from Operations-approved backend data. | Must |
| SVC-5 | A provider is **not notified when a request is submitted**. Operations first contacts the customer, verifies the request, then asks for explicit, recorded consent to share the minimum required request data with the customer-selected provider. No provider notification or data disclosure occurs until that consent is recorded. Consent can be declined; explain the resulting coordination limitation and preserve the request. | Must |
| SVC-6 | Home-service customer pricing shows the Operations-issued service total only. Platform commission is 10% of the service fee and provider share is 90%, as internal economics; never show that split to customers. Collection/payout timing and tax rules remain **Open**. | Must |
| SVC-7 | Rehabilitation is a connection/booking-coordination service. The platform charges no commission and has no platform payment flow for rehabilitation unless separately approved. Clarify each centre’s commercial/payment terms before presenting them as confirmed. | Must |
| SVC-8 | The platform stores the service request, selected provider, provider/visit status and customer-visible summary only. Clinical notes and records remain with the provider. Do not collect/store diagnoses, clinical notes or full medical history in the platform. | Must |

### 5.3 Request wizard (S16–S21)

Four steps. The map picker is a nested surface, **not** a fifth step.

| ID | Requirement | Priority |
|---|---|---|
| REQ-1 | **Step 1 Service & timing:** mode (Road, Air, Rail, Transfer after death); road capability (ICU, NICU, oxygen); planned/urgent; planned date + time with local timezone and any operational cutoff. Urgent copy: priority, not a guarantee. Draft survives back navigation. | Must |
| REQ-2 | **Step 2 Patient details:** name, age, gender (radio), **relationship to account holder** (Self / Parent or guardian / Family member / Other), minimum service-relevant logistics and requested capability only; no diagnosis, clinical notes or full medical history. Each required field explains why; optional fields are marked. Transfer after death hides live-patient fields. | Must |
| REQ-3 | **Step 3 Pickup & destination** in one step: field, "Use my location" (pickup), "Pick on map" (both), typed search, pin confirmation, reverse-geocoded address, landmark/access notes. Handles permission denied, location off, approximate location, map/network failure, geocode no-result, out-of-area. **Manual path always available.** | Must |
| REQ-4 | **Step 4 Review:** summarizes everything including account contact/guardian to be used; per-section edit; states plainly it is a request for review, not a priced or dispatched booking; explicit confirmation; final action **"Submit request"**. | Must |
| REQ-5 | Submission is **idempotent** and shows a retry-safe pending state; the client never sets status, quote or assignment; no fare estimate is ever shown. | Must |
| REQ-6 | **Acknowledgement** (not a wizard step) after server confirmation: reference number, received time, canonical status, next step, links to Bookings and support. No response-time or vehicle promise. Never show success if the server did not persist. | Must |
| REQ-7 | If the server rejects due to coverage/vehicle/crew availability, preserve the draft and offer edit or contact support. | Must |
| REQ-8 | Capture the requester’s relationship for each request, including when the requester is not the patient, without re-asking phone/email. | Must |
| REQ-9 | Clinical-record and medical-document uploads are out of scope and must not be stored by the platform. | Won't (R1) |

### 5.4 Bookings and cancellation (S22–S24, S63–S64)

| ID | Requirement | Priority |
|---|---|---|
| BKG-1 | Bookings organized as **Upcoming/Active** and **Past** (no extra top-level tabs). Card: reference, service, privacy-conscious patient label, route, timing (scheduled/urgent), latest status, last updated. States: first-use empty, loading, refresh, offline, pagination, error. | Must |
| BKG-2 | Detail shows summary + **server-backed timeline** (received, Operations contact/verification, consent request/grant where applicable, provider coordination, quote ready, accepted, payment where applicable, ambulance allocation, visit scheduled, en route, arrived, handoff/completed, cancelled). Only backend-confirmed steps; pending ≠ failed; "last updated"; support/cancel only when allowed. Provider/visit detail is status and customer-visible summary only. | Must |
| BKG-3 | Cancel: shows availability and why; reason if required; payment/refund consequence and policy before confirmation; the **server decides eligibility** and handles races (already assigned/dispatched/completed) with the current state and supported next action. | Must |

### 5.5 Quotes (S25–S27)

| ID | Requirement | Priority |
|---|---|---|
| QTE-1 | List shows pending, accepted, declined, expired, superseded; quotes are distinct from invoices; if none exists: "Awaiting Operations", **no amount**. Operations authors ambulance and home-service quotes; the customer alone accepts or declines. | Must (R2) |
| QTE-2 | Detail: reference, revision, issuer, route/distance, validity deadline + timezone, line items, discount, subtotal, tax, total, payment terms, cancellation/refund terms. **All values from the backend; no client recomputation.** | Must (R2) |
| QTE-3 | Accept and decline are separate actions with confirmation. Acceptance restates exact amount and due timing; decline allows a neutral "not proceeding" and says whether operations will follow up. Decisions persist across refresh and sign-in. | Must (R2) |

### 5.6 Payments (S28–S38)

| ID | Requirement | Priority |
|---|---|---|
| PAY-1 | For ambulance transport and home services only when enabled, payment due shows quote revision, booking reference, customer total, currency, taxes if determined by the authoritative quote, deposit/balance, deadline, cancellation/refund terms, full vs partial. Pay-later/cash/insurance only when operationally supported. **Never collect money at request submission.** Customer controls the payment action. Home-service 10% platform commission / 90% provider share is internal and is not displayed. Collection/payout timing and tax rules are **Open**. Rehabilitation has no platform payment flow unless separately approved. | Must (R3) |
| PAY-2 | Method selection shows only methods available through an approved, configured payment integration; provider selection is open/unverified. Saving a method is opt-in through the approved provider flow. | Must (R3) |
| PAY-3 | Card entry occurs only in the provider's checkout; the app never builds a card form or stores security codes. | Must (R3) |
| PAY-4 | Bank/issuer authentication and return handled as provider-owned hand-off; on return, show booking and amount while the server verifies. Handle background/reopen, cancelled authorization, failed deep link. | Must (R3) |
| PAY-5 | Distinct states: **processing/pending, success, failed, cancelled, delayed, refund**. Not marked paid until server confirmation. Retry is idempotent and blocked while an earlier attempt is unresolved. | Must (R3) |
| PAY-6 | Success/receipt: booking reference, amount/currency, transaction ID, method mask, timestamp, next status; share/download only if securely generated. | Must (R3) |
| PAY-7 | Transactions list with provider references and refund relation; saved-method management where applicable; removing a method never deletes a receipt. | Should (R3) |
| PAY-8 | Refund status: requested/processing/completed/failed, amount, reason, date, processor reference; no promised arrival date unless provider data supports it. | Must (R3) |
| INV-1 | Invoices listed separately from quotes and receipts; detail includes issuer/tax fields, line items, taxes, payments/adjustments/refunds, secure download/share, "report an issue". Timing and tax fields confirmed with finance/tax. | Must (R3) |

### 5.7 Trip, provider visits and support (S39–S45, S64)

| ID | Requirement | Priority |
|---|---|---|
| TRP-1 | Tracker appears only after a **real assignment**: status, permitted vehicle info, contact policy, route, ETA, milestones, **last location update with stale state**. No invented telemetry or vitals. Vehicle position comes from dispatch, not customer background GPS. | Should (R4) |
| TRP-2 | Contact and safety actions say whether a number reaches the operations centre, driver or emergency services. No personal driver number unless policy allows. Disruption and lost-connection messaging included. | Should (R4) |
| TRP-3 | Arrival/handoff/completion shows timestamps and who confirmed; customer "I confirm" is distinct from the crew/backend completion event; lock-screen content private. | Should (R4) |
| TRP-4 | Feedback and incident report are optional, separate, produce a case number, and never block invoices or payment records. | Could (R4) |
| VIS-1 | Customer sees selected provider identity and verified public details, Operations coordination state, scheduled/confirmed visit status, and customer-visible visit summary. Clinical notes/records remain with the provider and are not exposed or stored in this platform. | Must (R1 status; expanded R4) |
| NTF-1 | Inbox with categories (booking, quote, payment, refund, assignment, support), read/unread, deep links, empty state, category management. Push permission requested after a relevant action. No diagnosis or full address on the lock screen. | Must (R1 basic) |
| SUP-1 | Help centre: FAQ search, supported contact channels, booking/payment context shared **with consent**, accessibility/language options, response expectations, case number, offline fallback. | Should (R4) |
| SUP-2 | Case detail: category, messages/status, linked booking/payment, add information, close/reopen. Never ask for passwords, full card details or unnecessary clinical records. | Should (R4) |

### 5.8 Profile, privacy and deletion (S46–S58)

| ID | Requirement | Priority |
|---|---|---|
| PRF-1 | Profile overview links to edit details, emergency contacts, preferences, security, payment methods, privacy, legal, support, sign-out and **Delete account** (visible, not buried). | Must |
| PRF-2 | Edit profile requires re-verification for changed email/mobile and explains what staff can see and when. | Must |
| PRF-3 | Guardian/emergency contact: add/edit/remove/verify with purpose text; per-booking suitability choice. | Must |
| PRF-4 | Saved patient references and addresses are optional, minimal, owner-scoped, editable/deletable, and confirmed before reuse; do not store diagnoses, clinical notes, full medical history or clinical records. | Should (R4) |
| PRF-5 | Preferences: language, text size/contrast, reduced motion, notification categories, preferred contact channel, locale/timezone; language applies to the whole journey including errors and emergency info. | Must |
| PRF-6 | Security: linked sign-in methods, active sessions, sign out this device/others, password change/recovery. | Should (R4) |
| PRV-1 | **Privacy Centre** explains categories collected (identity/contact, minimum service-request coordination details, precise/approximate coordinates, booking/dispatch events, payment references, support records, device diagnostics), purposes, recipients/processors, retention, deletion exceptions; consent/permission controls; access/correction/export/deletion requests. Must match actual SDK/backend behavior. | Must (store gate) |
| PRV-2 | **Privacy Policy** in-app and at a stable public HTTPS URL, describing the *deployed* app. | Must (store gate) |
| PRV-3 | Terms, transport conditions and cancellation/refund policy; separate from mandatory account consent; cancellation/payment summary repeated when accepting a quote or paying. | Must |
| DEL-1 | **In-app account deletion** (not deactivation only): explains what is deleted, what is retained and why, duration, effect on saved payment methods/push tokens/active requests. | Must (store gate) |
| DEL-2 | Proportionate re-authentication (code to verified channel), final unambiguous confirmation, cancel/back before submission; support is never the gate. | Must (store gate) |
| DEL-3 | Request ID, processing period, retained records + reasons, completion confirmation; sessions/tokens revoked; non-required data deleted/de-identified; no indefinite or opaque blocking. | Must (store gate) |
| DEL-4 | **External public web page** to request deletion without reinstalling; collects only what is needed to find the account; returns a reference. | Must (store gate) |

---

## 6. Shared states (required on every server-backed surface)

| Family | States |
|---|---|
| Any list/detail | loading, refreshed, offline, empty, not-found, permission-denied, recoverable error |
| Forms | required field, invalid format, server validation, duplicate submission, preserved draft |
| Account | invalid/expired code, rate limit, OAuth cancelled, account-link conflict, session expired, verification pending |
| Booking | service/route unavailable, location denied with manual path, quote missing/expired/revised, cancellation disallowed, backend timeout |
| Payment | processing, success, failed, cancelled, delayed/pending, refund |
| Tracking | last-updated, stale, offline |

---

## 7. Status model

The backend status contract remains open for Operations ratification. Until it is confirmed:

- The backend returns `status_code`, a customer-facing `label`, `icon_kind` and `last_updated_at`.
- The client renders those; it never maps by guess or by color.
- Proposed lifecycle (to ratify): Submitted → In review → Quote ready → Accepted → Payment pending → Paid → Allocated → En route → Arrived → Completed; side states Declined, Expired, Superseded, Cancelled, Not serviceable.
- Cancellation, quote expiry and payment verification are **server rules**.

---

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| **Privacy** | Data minimization; no diagnosis, clinical notes, full medical history, or patient/health/location data in URLs, analytics, crash logs or lock screens. Platform stores only the service request, provider/visit status and customer-visible summary; clinical records remain with providers. Provider disclosure requires recorded customer consent after Operations contact/verification. Processors disclosed in the Privacy Centre |
| **Security** | Server-side authorization and record isolation for all reads/writes (implementation/provider open); no card data in the app; secure session storage; audit of sensitive events |
| **Reliability** | Idempotent request/payment actions and safe reconciliation of delayed provider confirmations; no silent offline queuing of urgent requests; honest failure messaging |
| **Performance** | Cold start to interactive and wizard step transitions feel immediate on low-end Android; targets set after a baseline [TBD] |
| **Accessibility** | WCAG 2.2 AA; 48dp targets; 160% text; screen-reader labels; reduce motion/transparency; no color-only status |
| **Localisation** | English (en-IN) and Kannada at launch; whole journey including errors and emergency info |
| **Availability** | Maintenance and minimum-version modes; remote kill-switch for payments/quotes/tracking |
| **Compatibility** | iOS and Android minimums to be set [TBD]; phones 360–430 wide; tablet centered column |
| **Compliance** | Apple App Privacy answers, Google Play Data Safety, Health declaration if in scope, privacy policy URL, deletion resource; sanitized reviewer account |
| **Medical positioning** | Compliance determines disclaimers/declarations; the app never gives clinical advice or diagnoses |

---

## 9. Success metrics (proposals; set targets after a baseline)

| Metric | Why | Notes |
|---|---|---|
| Request completion rate (started → submitted) | Flow quality | Also measure per-step drop-off |
| Median time to submit | Stress-appropriate speed | Track urgent vs planned separately |
| Submission failure and retry rate | Reliability | Includes duplicate-submit blocks |
| % requests with a confirmed status visible within the operational window | Trust in honest status | Window defined by operations |
| Quote decision rate and time-to-decision | Quote clarity | Only after R2 |
| Payment success rate; pending-over-threshold count; duplicate-charge incidents (target **zero**) | Payment safety | Only after R3 |
| Account deletion completion within the stated period | Compliance | |
| Support contacts per booking; "where is my request" contacts | Status clarity | |
| Accessibility defects at release | Quality | Target zero blockers |
| Crash-free sessions | Stability | Scrubbed of PII |

Analytics use coarse events only; no patient identifiers, free text, or coordinates.

---

## 10. Dependencies

| Dependency | Needed for |
|---|---|
| Operations ratification of status enum and labels | Everything status-related |
| Operations process for review, verification, provider coordination and home-service quoting | R1/R2 |
| Dispatch/telemetry service and access policy | R4 tracking |
| Payment provider account, tax/invoice rules for ambulance/home services; home-service collection and payout timing | R3 (Open) |
| Provider verification evidence, permitted directory fields/filters, provider coordination handoff, and consent wording/data scope | R1 |
| Rehabilitation-centre commercial/payment terms and any future approval of platform payments | R1; no rehab platform payment until approved |
| Map/geocoding provider terms | Location, picker |
| SMS/email providers (incl. India telecom registration) | Verification |
| Legal: Privacy Policy, Terms, retention schedule, regional licensing/consumer law | Release gates |
| Clinical reviewer for health-adjacent wording | Request and urgent copy |
| Verified emergency number and coverage for the launch region | Urgent help |

---

## 11. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Users read "Urgent" or a status as a dispatch guarantee | Safety and trust | Fixed copy rules; no ETAs without data; urgent help separates emergency services |
| Status vocabulary conflict | Inconsistent UI | Server-supplied labels; ratify early |
| Store rejection (Apple 4.8, deletion, privacy labels) | Launch delay | Build Apple sign-in, in-app deletion and web page in R1 |
| Duplicate or ambiguous payments | Financial and trust | Server truth, pending state, idempotency, reconciliation |
| Sensitive data in logs/push | Privacy breach | Allow-lists, content rules, CI audits |
| Operations cannot meet implied service levels | Safety and trust | Feature flags; no promises in UI or listing |
| Unverified catalogue or operational claims reach customers | Safety and trust | Show only Operations-approved, verified fields |
| Jurisdiction unknown (India implied by 112, GST, UPI) | Legal exposure | Region-by-region review with local counsel |

---

## 12. Open questions / decisions log

| # | Question | Owner | Status |
|---|---|---|---|
| 1 | Canonical status enum: `NEW` vs operations-contact-pending, and customer-facing labels | Ops + Eng | Open |
| 2 | Is the guardian/emergency contact mandatory before first booking? | Ops + Legal | Open (default optional) |
| 3 | Relationship capture: per-request control vs saved patient profile | Product | Proposed: per-request chip group in Step 2 |
| 4 | Sign in with Apple: required given Google sign-in? | Product + Compliance | Proposed: include |
| 5 | Is prepayment/deposit required, or pay-later/cash/insurance? | Business + Finance | Open |
| 6 | Verified emergency number and whether to show a call action | Ops + Legal | Open (112 is a placeholder) |
| 7 | Launch regions and supported modes per region | Ops | Open |
| 8 | Cancellation windows, charges and refund rules | Business + Legal | Open |
| 9 | Retention schedule and deletion exceptions | Legal | Open |
| 10 | Does the Play Health apps declaration apply? Store disclaimers | Compliance | Open |
| 11 | Map/geocoding provider and cost model | Eng + Finance | Open |
| 12 | Which tracking staleness threshold counts as stale | Ops | Open |
| 13 | Invoice timing and tax fields (GST) | Finance | Open |
| 14 | Home-service fee collection and provider payout timing | Finance + Operations | Open; do not imply a timing |
| 15 | Applicable home-service taxes, tax display and invoice treatment | Finance + Legal | Open; do not invent tax rules |
| 16 | Rehabilitation-centre commercial terms and customer payment route | Operations + each centre | Open; platform payment and commission are not in scope |
| 17 | Provider verification criteria, directory attributes/filters and correction process | Operations + Compliance | Open |
| 18 | Minimum request-data set shared after Operations verification; consent wording, withdrawal and decline handling | Operations + Privacy/Legal | Open; provider is not notified before recorded consent |

---

## 13. Acceptance (release gates)

A release is acceptable when:

- All R-scope **Must** requirements pass their screen states in light/dark, English/Kannada, text scale 100–160%.
- The production inventory and sitemap use the same **64 numbered surfaces** and fixed Home, Bookings, Services, Profile tabs. The transport wizard remains **four steps**; home-service and rehabilitation requests use dedicated minimal-data forms; matching/instant-match behavior is not part of the production journey.
- Authorization and customer-record-isolation tests pass; customers cannot write status, quote, assignment, payment or refund fields.
- No fare, ETA or vehicle position can render without backend data (tested).
- Payment (R3): no duplicate charge under retry, delayed provider confirmation, or background/reopen; no payment is shown as complete before authoritative confirmation.
- Account deletion works in-app and via the public page, with a request ID and stated retention.
- Privacy Policy URL is live; App Privacy and Data Safety answers match SDKs; sanitized reviewer account works against a live backend.
- Real-device pass on iOS and Android, including location denial, offline, and background during payment.
- Region-specific legal, licensing, tax and clinical reviews signed off; provider verification and consent/data-sharing controls tested. Home-service commission/payout/tax treatment and rehabilitation-centre commercial terms are resolved before enabling those commercial features. **Store approval does not certify ambulance operations or medical safety.**
