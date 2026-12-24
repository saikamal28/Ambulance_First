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
