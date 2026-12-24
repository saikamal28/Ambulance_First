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

## Provider screen corrections — Home Care
- Incoming Bookings: direct booking queue scoped to the authenticated provider and category eligibility.
- Booking Detail: minimum necessary booking information and approved disclosure; primary action is Accept.
- Accepted / Upcoming: server-confirmed bookings and current status.
- Doctor-only cancellation: show cancellation action only for doctor-role providers, with the approved time-window check and explicit confirmation.
- Non-doctor provider screens: no cancel button or cancel menu item.
- Remove routine Operations-created offer, Operations verification/consent gate, and Operations assignment steps from Home Care screens.

# Ambulance First — Provider Apps: Screen Inventory

**Version:** 1.0 · **Date:** 2 November 2026  
**Inventory total:** **27 numbered surfaces: P01–P27.** This is a count of user-facing surfaces, not necessarily 27 independent routes. Dialogs, snackbars, sheets, empty/error states and permission prompts are documented as states on their owning screen unless explicitly listed. The sitemap uses these exact IDs.

**App codes:** **ORG** = Organization Staff app; **IND** = Individual Clinician app; **Both** = both apps. Screens are conceptual. Routes/backend actions are proposed, not verified. The exact mobile stack is undecided.

## A. Entry, access and home

| ID | Surface / app | Purpose and key content | Auth / scope | Required states and accessibility |
|---|---|---|---|---|
| P01 | Launch and session bootstrap — Both | Load remote configuration and session; route to sign-in or authorized home. No request/customer data before authorization. | Public bootstrap; secure session lookup. | Loading, maintenance/unsupported version, offline, expired/revoked session, retry. Announce progress; no blocking animation. |
| P02 | Sign in — Both | Approved organization/individual sign-in method; app identity explicit. | Unauthenticated. | Idle/loading/validation/rate-limited/provider outage; password-manager/autofill labels; accessible errors. Auth method is open. |
| P03 | Identity challenge / MFA — Both | Complete the configured account verification challenge. | Challenge-bound; no offer scope until verified. | Code sent/invalid/expired/resend cooldown/network error; screen-reader announcement; avoid revealing account existence. MFA policy open. |
| P04 | Account recovery — Both | Recovery and support route using approved neutral response. | Unauthenticated. | Submission, delivery delay, throttling, failure, success; no user enumeration. Recovery policy open. |
| P05 | Session expired / access blocked — Both | Explain expired/revoked access, suspended account, or unavailable permission and offer safe re-auth/help. | No data access; re-auth required. | Distinguish temporary network from access denial; retain only opaque intended route; do not display cached protected data. |
| P06 | Home dashboard — Both | Role-specific summary counts and links to offers, assigned work, availability, exceptions; no global customer search. | Authenticated; scope from server. | Loading/skeleton, first-use empty, current, stale with timestamp, offline read-only, partial failure. Status must not rely on color alone. |

## B. Offer review and decision

| ID | Surface / app | Purpose and key content | Auth / scope | Required states and accessibility |
|---|---|---|---|---|
| P07 | Offers inbox — Both | Paginated offers addressed to current organization or clinician. Separate home-service and rehabilitation filters/sections. | Authenticated; server-scoped. | Loading, empty, refresh, stale, offline, error, expired/withdrawn item; accessible filter names and row summaries. |
| P08 | Offer detail (pre-acceptance) — Both | Minimum necessary summary, broad service area, scheduling window, service type; home-service economics only where defensible. Full address/phone hidden. | Current eligible recipient; gate validated server-side on read. | Loading, missing/withdrawn/expired, blocked by consent/verification, conflict, error. Never render stale cached PII. Headings and summary labels accessible. |
| P09 | Decline offer confirmation — Both (dialog/sheet) | Confirm decline; approved non-clinical reason choices if available. | Offer recipient; server validates offer remains actionable. | Pending/success/conflict/error; prevent double submit; keyboard/screen-reader focus returns to offer. Reason taxonomy open. |
| P10 | Availability calendar — Both | View/edit provider-declared availability if that capability is approved. | Individual's availability or authorized organization view only. | Loading/no availability, stale, timezone ambiguity, read-only/offline; calendar has equivalent list navigation and accessible date labels. |
| P11 | Propose/select slots — Both | Submit one or more appointment/rehab availability proposals and view pending/confirmed selection. | Relevant assigned offer/booking only. | Proposed vs server-confirmed states distinguished; conflict, withdrawn slot, duplicate, error, offline disabled. Date/time and timezone spoken clearly. |
| P12 | Home-service acceptance confirmation — Both | Explicit accept confirmation and the agreed 10% platform / 90% provider split; show currency net share only if approved basis/price is authoritative. | Home-service offer only. | Pending, server-confirmed accepted, competing acceptance/conflict, price basis missing (block/escalate), error. No implied collection or payout. |
| P13 | Rehabilitation coordination response — ORG by baseline | Accept/decline coordination request, ask Operations to clarify, propose availability. No platform commission or checkout/payment controls. | Centre organization scope. | Pending, confirmed response, clarification needed, no available slots, conflict, error. Keep rehabilitation distinct from home-service. |

## C. Assigned work and coordination

| ID | Surface / app | Purpose and key content | Auth / scope | Required states and accessibility |
|---|---|---|---|---|
| P14 | Assigned work list — Both | Confirmed or pending assigned appointments/rehabilitation coordination items; filter by status/date/type. | Organization scope for ORG; own assignments for IND. | Loading, empty, stale, offline read-only, partial errors, pagination; clear status text and sort/filter announcements. |
| P15 | Appointment / coordination detail — Both | Server-authoritative work details, permitted contact/location after acceptance and consent gate, status timeline and next allowed actions. | Current assigned recipient, server re-check on every access. | Redacted vs released fields, loading, stale, re-auth, forbidden/not found, withdrawn/cancelled, network errors. Field access must be auditable. |
| P16 | Start visit confirmation — Both | Start a home-service visit when allowed; sends a status intent, not an offline state change. | Assigned home visit only. | Confirm, pending, server-confirmed started, conflict/duplicate, not allowed, timeout/status unknown. Accessible confirmation copy. |
| P17 | Complete visit and customer summary — Both | Mark visit complete if permitted; enter only approved customer-visible, non-clinical summary fields. No clinical note editor/attachment. | Assigned completed-work candidate; server validates. | Draft-in-memory, validation, pending, success, conflict; reject or route inappropriate clinical content per approved policy. Labels explain customer visibility. |
| P18 | Reschedule coordination — Both | Propose changed availability/time or request Operations coordination. | Assigned work only; transitions per server. | Proposal pending vs confirmed; customer/Operations decision pending, conflict, offline disabled, error. No assumed reschedule policy or fee. |
| P19 | Cancellation coordination — Both | Submit permitted cancellation request or status action; display current status and next steps. | Assigned work only. | Pending vs server-confirmed cancelled, reason requirement, conflict, policy blocked, error. No refund/charge promises. |
| P20 | Exception / no-response coordination — Both | Report unable-to-attend, customer unavailable/no response, late/logistics issue, or no-show observation using approved codes; show Operations follow-up status. | Assigned work only. | Open/acknowledged/resolved only if contract exists; pending submission, duplicate, stale, escalation not configured, error. Do not assert SLA or medical emergency pathway. |

## D. Shared supporting functions

| ID | Surface / app | Purpose and key content | Auth / scope | Required states and accessibility |
|---|---|---|---|---|
| P21 | Notifications inbox — Both | Generic privacy-safe notification summaries and opaque deep links to eligible offers/work. | Authenticated; every link reauthorized. | Loading, empty, unread/read, expired target, offline, permission denied; no PII in preview or notification body. |
| P22 | Organization roster and internal assignment — ORG only | Organization-scoped staff membership view and, if approved, assignment of a visit to an eligible clinician in that same organization. | Authorized organization coordinator; no IND route. | Loading, no members, pending invitation, revoked role, assignment conflict; server must validate both actor and target. Omit if contract absent. |
| P23 | Provider profile, service coverage and availability settings — Both | View/update the permitted provider profile and capabilities/service area; make no unverified credential or quality claims. | Own clinician profile or organization-scoped settings according to role. | Verification pending, read-only, validation, stale, unavailable; communicate when changes need review. Fields/permissions open. |
| P24 | Onboarding / verification status — Both | Explain application/invitation/verification status and missing actions using approved evidence workflow. | Authenticated or invitation-scoped; least data. | Incomplete, submitted, under review, action needed, approved/rejected/suspended only when backed by contract, offline. Never imply credentials verified without authoritative status. |
| P25 | Account and security — Both | Session/device controls, sign-out, approved security settings and identity/contact details. | Authenticated self-service. | Loading, save confirmation, re-auth, revoked device/session, error. Sensitive values masked and assistive labels provided. |
| P26 | Help / contact Operations — Both | Configured support route for coordination/access issues; may show only approved service instructions. | Authenticated; avoid customer-global lookup. | Support unavailable, call/message handoff, pending case only if supported; no clinical advice or emergency service claims. |
| P27 | Shared system-state surface — Both | Full-screen/inline destination for network unavailable, stale data, maintenance, unsupported version, or service failure where local screen cannot recover. | Does not bypass auth/scope. | Separate offline/stale/forbidden/not found/rate-limited/server unavailable; retry/refresh/support actions as appropriate. Clear focus and announced state. |

## 1. Shared interaction rules

- **Loading:** Show neutral skeleton/progress indicators; retain no claim that an action has completed. Avoid flashing or focus traps.
- **Empty:** Distinguish “no offers/work” from “cannot load.” Do not encourage unsupported self-matching or reveal another customer.
- **Offline:** Read-only cached safe data at most. Disable acceptance, decline, slot confirmation, start/complete, reschedule, cancellation and summary submission; preserve a typed draft in memory only where safe. Do not queue a sensitive command invisibly.
- **Stale:** Show a last-updated time and refresh. If offer/status changed, require server refresh and confirmation before action. Hide revoked/expired records once known.
- **Error:** Map to actionable validation, conflict, forbidden, expired/not found, timeout/status unknown, rate limit, or service unavailable. Never echo protected input in generic errors.
- **Notifications/deep links:** Use opaque IDs; fetch the target after authentication; backend authorization is repeated on every read. A notification is not proof of consent, recipient status, or assignment.
- **Privacy:** Before acceptance, no exact address or phone. After acceptance, only expose fields returned by the server under applicable consent/assignment checks. Do not persist sensitive contact data by default.

## 2. Accessibility and content requirements

Every surface must support screen readers, logical focus order, platform text scaling, high-contrast status cues, accessible calendar/list equivalents, clear field instructions and error association, sufficient target size, localization-ready strings, and reduced-motion settings. Time-zone context must be explicit where relevant. No essential information is conveyed only by color, map position, animation, or sound. Provide confirmation and undo/repair paths for reversible actions where approved.

## 3. Surface-to-workflow coverage

| Workflow | Screens |
|---|---|
| Sign in and recover access | P01–P05 |
| Review/accept/decline offers | P06–P09, P12–P13 |
| Availability and proposed slots | P10–P11 |
| Manage assigned work and visit status | P14–P20 |
| Receive privacy-safe updates | P21 |
| Organization staffing | P22 (organization app only; conditional on approved contract) |
| Provider setup and account | P23–P26 |
| Network/service failures | P01, P05–P08, P10–P27 as inline/shared state; P27 destination |

Total remains 27 surfaces, P01–P27. The sitemap in `sitemap.md` routes each numbered surface or marks its availability explicitly.
