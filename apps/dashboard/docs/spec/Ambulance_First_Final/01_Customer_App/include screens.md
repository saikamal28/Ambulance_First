# Ambulance First — Customer App: Included Screens

Companions: `customer prd.md` (requirements) and `sitemap.md` (navigation). Detailed visual-system specifications and production platform/provider decisions are outside these files or remain open.
This is the single numbered **production** inventory; its numbering is authoritative for `customer prd.md` and `sitemap.md`. Only production customer-app surfaces are numbered here.

**Legend**

| Code | Meaning |
|---|---|
| **Type** | `Page` full screen · `Sheet` bottom sheet/modal · `Cond` conditional (appears only in some cases) · `Provider` provider-owned UI or OS hand-off, not designed by us · `Web` external public web page |
| **Release** | R1 Identity + request · R2 Quotes · R3 Payments · R4 Trip + provider visit + support (see PRD §4) |
| **Gate** | ★ = must ship before the first public store release regardless of feature phase |
| **Tab** | Home / Bookings / Services / Profile = lives in that tab's stack · Auth = signed-out stack · Global = reachable from anywhere |

**Totals:** 64 numbered production surfaces, including the original 58 plus S59–S64. S11, S24, S27, S40 remain sheets; S30–S31 remain provider-owned payment hand-offs; S58 remains the external deletion page. **R1 = 41, R2 = 3, R3 = 11, R4 = 9** (41 + 3 + 11 + 9 = 64). Store-gate items remain included in R1. No matching/search simulation is a production surface.

**Service/provider invariants for all screens:** home services and rehabilitation are separate bookable categories; provider listings are verified organizations/clinics/rehab centres and independent doctors/nurses/therapists, with approved filters and customer choice. Submission is Operations intake only—providers are not notified until Operations contacts/verifies the customer and explicit recorded consent authorizes sharing the minimum required data. Home-service economics are internal (10% platform commission / 90% provider share); customers see the total only; collection/payout timing and tax rules are **Open**. Rehabilitation has no platform commission or payment flow unless separately approved; centre terms are **Open**. Store no diagnosis, clinical notes or full medical history; provider/visit status and customer-visible summary only.

---

## 1. App entry and account access (S1–S11)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states (beyond shared states) |
|---|---|---|---|---|---|---|---|
| 1 | Launch, session restore, service status | `/launch` | Page | Auth | R1 | | restoring, maintenance, minimum-version-required, retry |
| 2 | Region, language, service area | `/setup/region` | Page | Auth | R1 | | language chosen, city chosen, location unavailable → manual, **not serviceable** |
| 3 | Urgent help / emergency information | `/urgent-help` | Page | Global | R1 | ★ | no-account access, number unverified (call action hidden), region-specific numbers |
| 4 | Welcome and sign-in method choice | `/welcome` | Page | Auth | R1 | ★ | Email, Mobile, Google, **Apple (iOS)**; Terms/Privacy links |
| 5 | Create account | `/auth/create` | Page | Auth | R1 | ★ | field errors, optional guardian block, required acceptance unchecked, marketing unchecked |
| 6 | Verify email or mobile | `/auth/verify` | Page | Auth | R1 | ★ | masked destination, resend cooldown, expired, invalid, rate-limited, per-channel status |
| 7 | Google/Apple return and account linking | `/auth/provider-return` | Page + Cond | Auth | R1 | ★ | loading, cancelled, provider error, **account-link conflict**, success → complete profile |
| 8 | Sign in | `/auth/sign-in` | Page | Auth | R1 | | email+password, mobile+OTP, non-revealing error, loading, show/hide password |
| 9 | Recover account / reset credentials | `/auth/recover` | Page (3 steps) | Auth | R1 | | request, code, new password, done; expired, too many attempts, delivery failure |
| 10 | Complete or update customer profile | `/profile/complete` | Page | Auth → Profile | R1 | | verified chips, re-verify, per-booking contact choice note |
| 11 | Contextual location permission explanation | sheet over Step 3 / picker | Sheet | Global | R1 | ★ | shown only on "Use my location"; denied, services off, approximate only |

## 2. Customer shell and booking request (S12–S21)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states |
|---|---|---|---|---|---|---|---|
| 12 | Home | `/home` | Page | Home | R1 | | loading, first-use empty, offline, service-unavailable, active-request summary |
| 13 | Services catalogue | `/services` | Page | Services | R1 | | region-filtered transport, home-service and rehabilitation categories, "needs Operations review" chip, empty |
| 14 | Service detail | `/services/:category` | Page | Services | R1 | | Road (requested capabilities only), Air, Rail, Transfer after death, home-service categories, rehabilitation coordination; constraints and provider choice where applicable |
| 15 | Coverage result / availability exception | `/request/coverage` | Page + Cond | Home/Services | R1 | | available, operations review required, not available + alternatives, **draft preserved** |
| 16 | Request Step 1: Service & timing | `/request/1` | Page | Home | R1 | | mode chosen, road capability, planned (date/time/timezone/cutoff), urgent (priority note), draft restore |
| 17 | Request Step 2: Patient details | `/request/2` | Page | Home | R1 | | live-patient variant, transfer-after-death variant, relationship chips, optional/required reasons |
| 18 | Request Step 3: Pickup & destination | `/request/3` | Page | Home | R1 | | permission denied, location off, approximate, map/network error, geocode no-result, out-of-area, manual path |
| 19 | Shared map picker | `/request/map/:end` | Page | Home | R1 | | pickup/destination mode, search, drag pin, resolved address, attribution, manual fallback, tile failure |
| 20 | Request Step 4: Review | `/request/4` | Page | Home | R1 | | per-section edit, confirmation acknowledged, submitting (locked) |
| 21 | Request submitted / status | `/request/submitted/:id` | Page | Home → Bookings | R1 | | pending (retry-safe), confirmed (reference, time, status), failed-not-persisted |

## 3. Bookings, quote and decision (S22–S27)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states |
|---|---|---|---|---|---|---|---|
| 22 | Bookings list | `/bookings` | Page | Bookings | R1 | | Upcoming/Active, Past, first-use empty, pagination, refresh, offline |
| 23 | Booking detail and status timeline | `/bookings/:id` | Page | Bookings | R1 | | confirmed vs pending vs failed steps, Operations contact/verification, consent/provider coordination status, quote/payment where applicable, ambulance allocation or visit status, last updated, allowed actions only; customer-visible summary only |
| 24 | Cancel request | `/bookings/:id/cancel` | Sheet | Bookings | R1 | | allowed, not allowed (reason), race (already assigned/completed), reason required, refund/charge consequence |
| 25 | Quotations list | `/quotes` | Page | Bookings | R2 | | Operations-issued ambulance/home-service quotes; Pending, Accepted, Declined, Expired, Superseded; awaiting-Operations empty (no amount) |
| 26 | Quote detail | `/quotes/:id` | Page | Bookings | R2 | | revision, validity + timezone, line items, totals, terms; expired; superseded |
| 27 | Accept or reject quote | `/quotes/:id/decision` | Sheet | Bookings | R2 | | accept confirm (amount, due timing), decline (neutral reason), persisted result |

## 4. Payments (S28–S38)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states |
|---|---|---|---|---|---|---|---|
| 28 | Payment due / amount summary | `/pay/:quoteId` | Page | Bookings | R3 | | ambulance/home-service only; customer total, full vs partial, deposit/balance, deadline, pay-later only if supported; internal home-service split hidden; no rehabilitation payment |
| 29 | Payment method selection | `/pay/:quoteId/method` | Page | Bookings | R3 | | provider-enabled methods, saved (masked) methods, save-opt-in off by default |
| 30 | Secure provider checkout | approved provider checkout (integration unselected) | **Provider** | Bookings | R3 | | opening, closed by user, provider error |
| 31 | Bank/issuer authentication and return | deep link return | **Provider** + Page | Bookings | R3 | | 3-D Secure/OTP/UPI hand-off, cancelled, failed deep link, background/reopen |
| 32 | Payment processing / pending | `/pay/:attemptId/status` | Page | Bookings | R3 | | verifying, delayed, repeat-charge blocked, refresh, reference copy |
| 33 | Payment success / receipt | `/pay/:attemptId/receipt` | Page | Bookings | R3 | | server-confirmed only, receipt available, share/download |
| 34 | Payment failed, cancelled, or uncertain | `/pay/:attemptId/problem` | Page | Bookings | R3 | | failed, cancelled, uncertain; retry only when safe; other method; support |
| 35 | Transaction detail and payment methods | `/profile/payments` | Page | Profile | R3 | | attempts list, refund link, saved methods, default, remove, consent |
| 36 | Refund status | `/payments/refunds/:id` | Page | Profile/Bookings | R3 | | requested, processing, completed, failed; full/partial |
| 37 | Invoice list | `/invoices` | Page | Profile | R3 | | Paid/Due, empty, loading |
| 38 | Invoice detail and document access | `/invoices/:id` | Page | Profile | R3 | | download, share, report issue, document unavailable |

## 5. Trip, communications and care support (S39–S45)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states |
|---|---|---|---|---|---|---|---|
| 39 | Active trip tracker | `/trip/:id` | Page | Bookings | R4 | | ambulance only: no assignment, assigned, en route, **stale**, offline, lost connection |
| 40 | Trip contact and safety actions | `/trip/:id/contact` | Sheet | Bookings | R4 | | Operations, report change, emergency guidance, service disruption |
| 41 | Arrival, handoff and completion | `/trip/:id/arrival` | Page | Bookings | R4 | | crew-confirmed vs customer "I confirm", completed, lock-screen-private |
| 42 | Feedback, complaint or incident report | `/trip/:id/feedback` | Page | Bookings | R4 | | rating optional, incident path, case number, attachment only if needed |
| 43 | Notifications inbox and detail | `/notifications` | Page | Global | R1 | | unread/read, category filter, empty, push pre-permission sheet, deep links |
| 44 | Help centre and support request | `/help` | Page | Profile | R4 | | FAQ search, channels, consent to share context, offline fallback |
| 45 | Support case detail | `/help/cases/:id` | Page | Profile | R4 | | open/closed/reopen, add information, linked booking/payment |

## 6. Profile, privacy and account deletion (S46–S58)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states |
|---|---|---|---|---|---|---|---|
| 46 | Profile overview | `/profile` | Page | Profile | R1 | | verified chips; Delete account row visible |
| 47 | Edit profile and contact details | `/profile/edit` | Page | Profile | R1 | | re-verification when email/mobile changes |
| 48 | Guardian / emergency contact management | `/profile/contacts` | Page | Profile | R1 | | add, edit, remove, verify; per-booking choice note |
| 49 | Saved patient profiles and addresses | `/profile/saved` | Page | Profile | R4 | | empty, edit/delete, confirm-before-reuse |
| 50 | Preferences and accessibility | `/profile/preferences` | Page | Profile | R1 | | language, text size, contrast, reduce motion, notification categories, timezone |
| 51 | Security and signed-in sessions | `/profile/security` | Page | Profile | R4 | | linked methods, sessions list, sign out device/others, change password |
| 52 | Privacy centre and data requests | `/privacy` | Page | Profile | R1 | ★ | data categories, processors, retention, permission controls, request access/correction/export |
| 53 | Privacy Policy | `/legal/privacy` | Page (reader) | Global | R1 | ★ | in-app reader + public HTTPS URL |
| 54 | Terms, transport conditions, cancellation/refund policy | `/legal/terms` | Page (reader) | Global | R1 | ★ | summary repeated at quote accept and payment |
| 55 | Account deletion explanation and impact | `/profile/delete` | Page | Profile | R1 | ★ | active-request warning, retained records + reasons |
| 56 | Verify identity and confirm deletion | `/profile/delete/confirm` | Page | Profile | R1 | ★ | code to verified channel, final confirmation, cancel/back |
| 57 | Deletion request received / completion status | `/profile/delete/status` | Page | Profile | R1 | ★ | request ID, processing, retained records, completed |
| 58 | External account-deletion web resource | `https://…/delete-account` | **Web** | External | R1 | ★ | desktop + mobile web, identifier + code, reference issued |


## 7. Service providers, home services and rehabilitation (S59–S64)

| # | Screen | Route (proposed) | Type | Tab | Release | Gate | Key states / constraints |
|---|---|---|---|---|---|---|---|
| 59 | Provider directory and filters | `/services/providers?category=:category` | Page | Services | R1 | | Verified organizations/clinics/rehab centres and independent doctors, nurses, therapists; filters limited to verified category, service area, provider type and other approved attributes; loading, empty, unavailable, filter reset; customer chooses provider; no clinical records |
| 60 | Provider details | `/providers/:providerId` | Page | Services | R1 | | Verified identity/status and approved public details, service categories/coverage, customer-visible terms where confirmed, available request action; no unsupported claims, no clinical notes/records |
| 61 | Home-service request details | `/requests/home-service` | Page | Home/Services | R1 | | Selected category/provider, service address, requested visit timing and minimum coordination details; no diagnosis, clinical notes or full medical history; draft preserved; customer sees service total only after Operations quote; no provider notification on submit |
| 62 | Rehabilitation coordination request | `/requests/rehabilitation` | Page | Home/Services | R1 | | Selected verified centre/provider, service/address/timing and minimum coordination details; clearly a connection/booking coordination request; centre commercial/payment terms need clarification; no platform commission/payment flow |
| 63 | Provider data-sharing consent | `/bookings/:id/provider-consent` | Page | Bookings | R1 | | Shown only after Operations contacts customer and verifies request; exact minimum data scope, selected provider, purpose and explicit yes/no; consent version/time recorded; no provider notice/share until recorded grant; decline state and contact-Operations path |
| 64 | Provider visit status and customer-visible summary | `/visits/:id` | Page | Bookings | R4 | | Requested/coordination/scheduled/confirmed/in progress/completed as server supplied; selected provider, visit timing/status, permitted contact route, customer-visible summary; clinical notes/records remain with provider and are never stored here; stale/offline/error |

---

## 2. Shared states matrix

Every row below must be designed per the shared-states rules (PRD §6). `●` = required, `○` = where relevant, blank = not applicable.

| Screen group | loading | refreshed | offline | empty | not-found | permission-denied | recoverable error | draft preserved | idempotency / duplicate-submit | stale |
|---|---|---|---|---|---|---|---|---|---|---|
| S1–S3 entry | ● | | ● | | | | ● | | | |
| S4–S9 auth | ● | | ● | | | | ● | | ● (resend, submit) | |
| S10–S11 profile / permission | ● | | ● | | | ● | ● | | | |
| S12–S15, S59–S60 home / services / provider directory | ● | ● | ● | ● | ○ | | ● | | | |
| S16–S20, S61–S63 request / consent | ● | | ● | | | ● (location) | ● | ● | ● | |
| S21 acknowledgement | ● | | ● | | ○ | | ● | | ● | |
| S22–S24 bookings | ● | ● | ● | ● | ● | ○ | ● | | ● (cancel) | ● |
| S25–S27 quotes | ● | ● | ● | ● | ● | ○ | ● | | ● (decision) | |
| S28–S34 payment | ● | | ● | | ○ | | ● | | ● | |
| S35–S38 methods / refunds / invoices | ● | ● | ● | ● | ● | ○ | ● | | | |
| S39–S42, S64 trip / provider visit | ● | ● | ● | ● | ● | | ● | | | ● |
| S43–S45 notifications / support | ● | ● | ● | ● | ● | ● (push denied) | ● | | ● (case submit) | |
| S46–S51 profile | ● | | ● | ○ | | | ● | | ● (re-verify) | |
| S52–S54 privacy / legal | ● | | ● | | | | ● | | | |
| S55–S58 deletion | ● | | ● | | ○ | | ● | | ● | |

**Payment-specific states (S28–S36)** — each distinctly designed: processing, success, failed, cancelled, delayed/pending, refund. Retry never creates a second charge while an earlier attempt is unresolved.

**Account-specific states (S4–S9)** — invalid/expired code, rate limit, OAuth cancelled, account-link conflict, session expiry, verification pending.

**Booking-specific states (S14–S24, S59–S64)** — unavailable service/route, location denied with manual path, quote missing/expired/revised, cancellation disallowed, backend timeout.

**Tracking (S39–S41)** — every live-looking surface shows last updated, and stale/offline when old.

---

## 3. Navigation placement summary

| Surface | Where it lives |
|---|---|
| Tab bar | Home, Bookings, Services, Profile — exactly four; no fifth tab |
| Request and provider flows (S16–S20, S59–S63) | Pushed from Home / Services; provider browsing and choice remain within Services; request forms and consent use their numbered routes; map picker nested inside transport Step 3 |
| Quotes, payments, invoices | Reached from a booking, a notification, or Profile; **no** top-level tab |
| Urgent help (S3) | Welcome screen, Home row, Profile > Help; always one tap away, reachable without an account |
| Notifications (S43) | Bell icon on Home header; deep links from push |
| Legal and privacy | Profile > Privacy / Legal; linked from Welcome, Create account, quote accept, payment |
| Deletion | Profile > Account (visible); external web page for the store-required out-of-app path |

---

## 4. Explicitly excluded from this module

| Not included | Reason / owner |
|---|---|
| Dispatch console, vehicle allocation UI | Operations / dispatch apps |
| Quote authoring, price override, status setting | Operations / Operations tools |
| Clinical verification screens (Doctor/EMT) | Clinical team apps |
| Driver navigation / telemetry capture | Driver app |
| Admin and reporting | Administration |
| Store listing assets, screenshots, App Privacy / Data Safety forms | Release checklist, not app screens |
| Own card-entry form | Provider checkout only |
| Clinical-record or medical-document upload | Out of scope; clinical records remain provider-held and are not stored by the platform |
| Chat with driver | Not offered; contact routes defined in S40 |
| In-app-purchase billing | Not applicable to a physical service |

---

## 5. Build checklist per screen (definition of done)

- [ ] Uses the visual system approved for implementation; detailed tokens/components are outside these files
- [ ] All applicable shared states designed and built
- [ ] Light + dark, English + Kannada (+30% length), text scale 100/130/160%
- [ ] Reduce-motion / reduce-transparency variants
- [ ] No fare, ETA, vehicle position or "paid/sent" shown without backend confirmation
- [ ] Customer-facing copy follows the product rules ("Submit request", urgent ≠ guaranteed); detailed copy/visual guidance remains outside these files
- [ ] Screen-reader labels, focus order, 48dp targets verified
- [ ] Golden test(s) added; integration path covered where in a critical flow
- [ ] No patient/location/health data in logs, analytics, URLs or notifications
- [ ] Traces to a PRD requirement ID and this production screen number
