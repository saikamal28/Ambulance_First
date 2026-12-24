# Ambulance First — Provider Apps: Sitemap and Navigation

**Version:** 1.0 · **Date:** 2 November 2026  
**Screen inventory:** exactly **27 surfaces, P01–P27**, matching `include screens.md`. Routes below are proposed logical routes, not a selected router or deployed API. The two apps have separate shells and audiences; mobile framework is undecided.

## 1. Navigation model

### Organization Staff app

```text
P01 Launch / session bootstrap
├── signed out → P02 Sign in
│   ├── identity challenge → P03
│   └── recovery → P04
├── access/session issue → P05
└── signed in → P06 Organization home
    ├── P07 Offers inbox
    │   └── P08 Offer detail (redacted before acceptance)
    │       ├── P09 Decline confirmation
    │       ├── P10 Availability
    │       │   └── P11 Slot proposal
    │       ├── P12 Home-service accept confirmation (home service only)
    │       └── P13 Rehabilitation coordination response (rehab centre only)
    ├── P14 Assigned work list
    │   └── P15 Work detail (authorization and disclosure rechecked)
    │       ├── P16 Start visit (home-service visit only, if allowed)
    │       ├── P17 Complete visit + customer-visible summary (if allowed)
    │       ├── P18 Reschedule coordination
    │       ├── P19 Cancellation coordination
    │       └── P20 Exception / no response / no-show observation
    ├── P21 Notifications
    ├── P22 Organization roster & internal assignment (authorized organization staff only; omit if unapproved)
    ├── P23 Provider profile / coverage / availability settings
    ├── P24 Onboarding / verification status
    ├── P25 Account & security
    └── P26 Help / contact Operations

Global/system destination: P27 network, stale, maintenance, unsupported-version or service failure.
```

### Individual Clinician app

```text
P01 Launch / session bootstrap
├── signed out → P02 Sign in
│   ├── identity challenge → P03
│   └── recovery → P04
├── access/session issue → P05
└── signed in → P06 Clinician home
    ├── P07 Offers inbox (only offers explicitly assigned to this clinician)
    │   └── P08 Offer detail (redacted before acceptance)
    │       ├── P09 Decline confirmation
    │       ├── P10 Personal availability
    │       │   └── P11 Slot proposal
    │       └── P12 Home-service accept confirmation (only eligible home offers)
    ├── P14 Assigned work list (own assigned work only)
    │   └── P15 Work detail (server reauthorizes on every read)
    │       ├── P16 Start visit (if allowed)
    │       ├── P17 Complete visit + customer-visible summary (if allowed)
    │       ├── P18 Reschedule coordination
    │       ├── P19 Cancellation coordination
    │       └── P20 Exception / no response / no-show observation
    ├── P21 Notifications (opaque deep links, reauthorized on open)
    ├── P23 Personal profile / coverage / availability settings
    ├── P24 Onboarding / verification status
    ├── P25 Account & security
    └── P26 Help / contact Operations

P13 is unavailable by default in this app; enable only after an explicit clinician-led rehabilitation workflow is approved. P22 is organization-only and has no clinician route.
Global/system destination: P27.
```

## 2. Proposed logical route map

Route spellings are design references only. A route ID is not authorization; do not place names, phone numbers, addresses, consent strings, clinical content, or share/payment data in route parameters. Use opaque IDs and retrieve authorized details from the backend.

| Route (proposed) | Surface ID | App availability | Auth / gate |
|---|---|---|---|
| `/start` | P01 | Both | Public bootstrap; reads secure session only. |
| `/sign-in` | P02 | Both | Unauthenticated. |
| `/auth/challenge` | P03 | Both | Challenge-scoped; no work data. |
| `/account/recovery` | P04 | Both | Unauthenticated, neutral response. |
| `/access` | P05 | Both | No protected resource access; re-auth/help. |
| `/home` | P06 | Both | Authenticated; server-returned role scope. |
| `/offers` | P07 | Both | Authenticated; recipient-scoped list. |
| `/offers/{opaqueOfferId}` | P08 | Both | Auth + current offer + verification/consent/recipient checks; redacted response. |
| `/offers/{opaqueOfferId}/decline` | P09 | Both | P08 context; server rechecks actionability. Dialog/sheet may be hosted on P08. |
| `/availability` | P10 | Both | Own or explicitly authorized organization availability. |
| `/offers/{opaqueOfferId}/slots` | P11 | Both | Eligible offer/booking; proposal remains pending until server confirms. |
| `/offers/{opaqueOfferId}/accept-home` | P12 | Both, home service only | Eligible recipient; valid 10/90 display and server-enforced accept preconditions. |
| `/offers/{opaqueOfferId}/rehab-response` | P13 | ORG baseline; rehabilitation centres | Organization-scoped rehab request only; no commission/checkout. |
| `/work` | P14 | Both | Org scope for ORG; direct assignment for IND. |
| `/work/{opaqueWorkId}` | P15 | Both | Recheck assignment/membership and allowed data release. |
| `/work/{opaqueWorkId}/start` | P16 | Both | Assigned eligible home visit; transition permitted by server. |
| `/work/{opaqueWorkId}/complete` | P17 | Both | Assigned eligible work; approved summary fields only. |
| `/work/{opaqueWorkId}/reschedule` | P18 | Both | Assigned work; server confirms proposal/action. |
| `/work/{opaqueWorkId}/cancel` | P19 | Both | Assigned work; rules and consequences from server only. |
| `/work/{opaqueWorkId}/exception` | P20 | Both | Assigned work; approved exception reason set. |
| `/notifications` | P21 | Both | Authenticated; own inbox; every target reauthorized. |
| `/organization/team` | P22 | ORG only | Authorized coordinator and active organization membership; remove if not approved. |
| `/provider/profile` | P23 | Both | Own clinician or authorized organization profile. |
| `/provider/verification` | P24 | Both | Own/invitation-scoped onboarding. |
| `/account/security` | P25 | Both | Authenticated; re-auth for sensitive action. |
| `/help` | P26 | Both | Authenticated or approved public support route; no global customer search. |
| `/system` | P27 | Both | No scope bypass; state-specific retry/re-auth/support. |

## 3. Primary user flows

### 3.1 Offer decision — home service

`P01 → P02/P03 → P06 → P07 → P08 → P12` (accept) or `P09` (decline).

At P07/P08 the backend must establish Operations contact/verification and explicit recorded consent before returning the offer. P08 displays a minimum summary; exact address/phone remain withheld. P12 displays the confirmed 10% platform / 90% provider split and the agreed net provider amount where the approved price basis is valid. If the amount/basis is absent or inconsistent, acceptance is blocked and coordination is routed through the approved Operations path. A tap is only a request; P12 reports acceptance only after server confirmation. No payout, collection, invoice, tax, refund or dispute action follows in this app.

### 3.2 Offer decision — rehabilitation

`P01 → P06 → P07 → P08 → P13 → P10/P11` as applicable, then customer/centre coordination returns to P07 or P14 after backend-confirmed state.

This is a centre coordination workflow, not a home-care appointment. No 10/90 split, platform commission, platform checkout or payment assertion appears. A proposed time is not a confirmed booking. P13 exists in the Organization Staff app for eligible rehabilitation centres; it is not an individual-clinician workflow by default.

### 3.3 Home-service appointment lifecycle

`P07/P08 → P12 → P10/P11 → P14 → P15 → P16 → P17`, with alternate paths to `P18` reschedule, `P19` cancellation, or `P20` exception/no-response/no-show observation.

All state changes remain server-authoritative. Candidate statuses (scheduled, started, completed, cancelled, no-show) are not treated as deployed enum values. The server defines which action is allowed to which actor. A customer-visible summary in P17 is deliberately separate from any provider-held clinical record.

### 3.4 Rehabilitation coordination lifecycle

`P07/P08 → P13 → P10/P11 → P14/P15` only after confirmed coordination. Rescheduling/cancellation/exception surfaces P18–P20 may appear only where a verified contract permits them. Further visit completion or summary must not be inferred from the home-service flow; enable only after explicit approval.

### 3.5 Exception and unavailable service

From offer/work detail, submit approved exception via P20; retain a server-confirmed pending/acknowledged state. If no configured response target/SLA exists, say coordination is pending and expose P26 only if configured. Do not invent automatic reassignment or urgency/medical escalation. P27 handles connectivity, stale state, maintenance, unsupported version and service errors without bypassing auth.

## 4. Deep link, tab and back behavior

- The exact navigation library is open. Use separate app identifiers and role-appropriate shells; the route map is a semantic inventory only.
- Home (P06) is the signed-in landing surface. Offers (P07), work (P14) and notifications (P21) are primary destinations; profile/security/support routes are secondary. Tab/bottom navigation is an implementation proposal, not an owner decision.
- External notification links carry only an opaque resource ID or short-lived opaque reference. On open: establish session → validate app audience → fetch authorized target → verify current gates/membership/assignment → render current state. Signed-out users authenticate first; after sign-in, re-fetch. Never replay cached PII.
- Back navigation must not restore a protected pre-acceptance/old-account payload from memory after logout, session revocation or account switch. On a failed action, return focus to the action and announce the authoritative state.
- P09, P12 confirmation, P16 and potentially P17 confirmation can be modal/sheet surfaces, but they remain counted as IDs here for review; the exact native presentation may be inline/dialog without changing inventory count.

## 5. Access and service-type matrix

| Surface group | Organization Staff app | Individual Clinician app |
|---|---|---|
| P01–P06 entry and home | Available by organization account | Available by individual provider account |
| P07–P09 offer review/decline | Only organization-addressed offers | Only directly assigned clinician offers |
| P10–P11 availability/slot proposal | Organization capability or authorized staff scope | Own availability and assigned work only |
| P12 home-service acceptance | If recipient/role is eligible | If assigned/eligible |
| P13 rehabilitation coordination | Centre app; organization-scoped | Unavailable by default; future contract required |
| P14–P21 work, status, notifications | Own organization scope and role capability | Own assigned work only |
| P22 team/assignment | Authorized organization role only | No route/screen |
| P23–P26 profile/onboarding/account/help | Organization or self scope, as relevant | Own clinician scope |
| P27 system state | Both; never bypasses server checks | Both; never bypasses server checks |

## 6. Inventory coverage check

| Screen IDs | Coverage |
|---|---|
| P01–P06 | Launch/authentication/access/home |
| P07–P13 | Offers, decline, availability, slot proposal, home acceptance, rehabilitation coordination |
| P14–P20 | Assigned work, detail, visit status, customer summary, reschedule, cancellation, exception/no-response |
| P21–P27 | Notifications, organization roster, provider profile, onboarding, account/security, help, shared system failures |

This sitemap contains every screen inventory ID exactly once in the coverage set: **27 total, P01–P27**. No screen ID above P27 is defined. App-specific absence (P13/P22) is explicit rather than a hidden route.

## 7. Unresolved routing and state dependencies

Routes must remain gated or omitted pending resolution of: onboarding/authentication and MFA; recipient selection/matching and consent contract; provider verification eligibility; offer expiry and reminders; home-service price basis/net share; rehab fee/payment disclosures; appointment vs coordination state machine; slot confirmation and holds; cancellation/no-show policy; summary fields; organization roles/assignment; notification contracts; support route; exact backend/API, RLS, grants and audit behavior. Refer to `00_provider_decisions.md`; do not treat sitemap paths as API names or authorization tokens.
