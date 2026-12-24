# Ambulance First — Operations Module: Included Screens

**Purpose:** Target screen/surface inventory for the unified React + TypeScript Operations web application. These are design targets, not evidence that routes or components already exist.  
**Count:** **52 surfaces**, OPS-S01 through OPS-S52. The count includes dialogs, panels, and cross-cutting states; it is not a count of standalone URL routes. The route tree and hosts are in `sitemap.md`.  
**Legend:** Type = Page / Layout / Dialog / Panel / State. **Conditional** = do not expose as an active feature until policy and backend contracts are verified. Capability labels are proposed and require backend authorization.

## 1. Access and shell

| ID | Surface | Type / route or host | Capability | Scope and rules |
|---|---|---|---|---|
| OPS-S01 | Staff sign-in / session recovery | Page `/staff/sign-in` | — | Staff authentication only; safe non-revealing errors, expired-session recovery; no public customer registration or self-assigned role. |
| OPS-S02 | Access denied | Page `/staff/access-denied` | — | Safe message and sign-out/return action; no protected record details or permission leakage. |
| OPS-S03 | Operations shell | Layout `/ops/*` | Authenticated Operations | One shell for intake and quote/allocation/care capabilities; navigation is UX, not authorization. Identity, session status, notifications, refresh/freshness, responsive nav. |
| OPS-S04 | Operations dashboard | Page `/ops/dashboard` | Scoped read | Server-backed counts and urgent/recent activity; tiles open matching queues; no fabricated metrics or local-only SLA timer. |

## 2. Intake, contact, and verification

| ID | Surface | Type / route or host | Capability | Scope and rules |
|---|---|---|---|---|
| OPS-S05 | New intake queue | Page `/ops/intake` | `ops.intake` proposed | Search/filter/paginate; source, persisted waiting time, priority and its source, request/service, route or service location, requested time, current customer-safe status. |
| OPS-S06 | Contact pending / follow-up | Page `/ops/contact-pending` | `ops.intake` proposed | Last contact attempt/outcome, next permitted action where policy supports it; logging an attempt never verifies or advances state by itself. |
| OPS-S07 | Verification pending | Page `/ops/verification-pending` | `ops.verify` proposed | Outstanding/unknown items, last contact, safe escalation option; preserve unresolved state. |
| OPS-S08 | Booking 360 / details | Page `/ops/bookings/:bookingId` | Scoped read | Canonical identity/status, source, permitted caller/patient/request detail, service mode, timing/location, call history, verification, quote/customer decision, allocation/trip or care status, permitted timeline. Separate confirmed/unknown/not-applicable. |
| OPS-S09 | Contact and verification console | Page `/ops/bookings/:bookingId/verify` | `ops.intake`, `ops.verify` proposed | Call outcome/time/notes and category-based verification matrix. Capture care sharing consent as an explicit, attributable, persisted customer decision. No provider notification until both consent and Operations contact/verification are confirmed. Non-clinical; no diagnosis. |
| OPS-S10 | Call/contact history | Panel `/ops/bookings/:bookingId/calls` | `ops.intake` proposed | Read-only prior events: actor, trustworthy/server event time, outcome, duration if reliable, minimum-necessary operational notes. Formal correction only if separately approved. |
| OPS-S11 | Verification result | Dialog or result route | `ops.verify` proposed | Server-confirmed persisted status, actor/time, outstanding issues, next allowed action; no success toast alone. |
| OPS-S12 | Telephone-originated intake | Page `/ops/telephone-intake` | `ops.intake` proposed; conditional | Only after backend-supported atomic find-or-create/duplicate detection and approved policy. Preserve source and one canonical request. |
| OPS-S13 | Abandoned-draft follow-up | Page `/ops/drafts`; conditional | `ops.intake` proposed | Hidden until business policy and distinct draft model exist; draft must not become a submitted/dispatchable booking. |

## 3. Internal stage transition and quotation

| ID | Surface | Type / route or host | Capability | Scope and rules |
|---|---|---|---|---|
| OPS-S14 | Ready-for-quotation queue | Page `/ops/ready-for-quote` | `ops.quote` proposed | Eligible verified items only. This is an internal Operations stage, not a handoff to another app/team. Exact backend state is proposed pending verification. |
| OPS-S15 | Review / quote-eligibility checklist | Page `/ops/bookings/:bookingId/review` | `ops.quote` proposed | Review confirmed request and verification summary; backend eligibility is authoritative. Never silently overwrite customer-provided facts. |
| OPS-S16 | Return to verification | Dialog from review/detail; conditional | `ops.quote`/`ops.verify` proposed | Explicit reason, owner/next action, notification and audit only if policy/API support them; preserve prior verification/stage events and quote drafts. No assumed SLA. |
| OPS-S17 | Quote builder | Page `/ops/bookings/:bookingId/quote/new` | `ops.quote` proposed | Backend-authoritative calculation, clearly labeled draft/preview, version, terms, validity and allowed line items. Home-service pricing may use an approved provider fee schedule; official basis remains open. No rehab platform commission. |
| OPS-S18 | Quote preview / issue confirmation | Dialog | `ops.quote` proposed | Exact customer-facing version, total/currency, terms, expiry, delivery state; explicit confirmation; duplicate lock; show success only after canonical server confirmation. |
| OPS-S19 | Quote detail and version history | Page `/ops/bookings/:bookingId/quotes/:quoteId` | `ops.quote` proposed | Issued versions/history are immutable from normal UI; distinguish persisted/queued/delivered/customer-visible/failed where supported. |
| OPS-S20 | Quote revision / approval | Dialog; conditional | `ops.quote`; `ops.supervise` if approved | New version rather than silent overwrite; reason, diff, approval and second actor only under confirmed policy. |
| OPS-S21 | Quotes awaiting customer | Page `/ops/quotes/awaiting-customer` | `ops.quote` read | Delivery/view is not acceptance; use canonical version/decision/expiry state; no invented response SLA. |
| OPS-S22 | Accepted quotes / next action | Page `/ops/quotes/accepted` | `ops.quote` read; action by separate capability | Customer acceptance is distinct from payment, allocation, dispatch, visit booking. Open only authorized next steps. |
| OPS-S23 | Closed quotes | Page `/ops/quotes/closed` | `ops.quote` read | Rejected, expired, withdrawn, or superseded values only as backend supports; retain versions and decision history. |
| OPS-S24 | Customer decision detail | Page or section `/ops/bookings/:bookingId/decision` | `ops.quote` read | Canonical customer decision, exact quote version, source/time/reason where permitted; Operations cannot decide for customer. |

## 4. Ambulance allocation and trips

| ID | Surface | Type / route or host | Capability | Scope and rules |
|---|---|---|---|---|
| OPS-S25 | Ambulance allocation queue | Page `/ops/allocation` | `ops.allocate` proposed | Operations-owned allocation queue; prerequisites and freshness visible; read-only if authorization absent. Payment gate values are unresolved and server-enforced. |
| OPS-S26 | Allocation workspace | Page `/ops/bookings/:bookingId/allocation` | `ops.allocate` proposed | Select/create/change/reassign allocation only through authorized backend action and fresh eligible resources; atomic conflict/compatibility checks. |
| OPS-S27 | Allocation confirmation | Dialog | `ops.allocate` proposed | Distinguish proposed/reserved/assigned/dispatched if supported; canonical response required. Driver app reads allocation; cannot create/change/reassign. |
| OPS-S28 | Operational readiness | Page `/ops/bookings/:bookingId/readiness` | `ops.allocate` proposed | Show confirmed prerequisites and unknown blockers; no handoff/dispatch inference. Exact payment and downstream gates open. |
| OPS-S29 | Active trips | Page `/ops/active-trips` | Scoped read | Authorized canonical trip milestones, assignment summary and last update; Operations monitors but does not author driver progress. |
| OPS-S30 | Live telemetry | Panel in active trip/detail; conditional | Explicit telemetry permission | Do not ship until policy/backend permit it; stale/unavailable state is explicit, never label stale coordinates live. |

## 5. Provider coordination and care requests

| ID | Surface | Type / route or host | Capability | Scope and rules |
|---|---|---|---|---|
| OPS-S31 | Care requests queue | Page `/ops/care/requests` | `ops.provider_coord` proposed | Home service and rehabilitation, subject to record model. No offerable/provider-visible request until Operations contact/verification and explicit recorded customer consent both pass. |
| OPS-S32 | Non-clinical intake and routing | Page `/ops/bookings/:bookingId/care/intake-routing` | `ops.provider_coord` proposed | Gather permitted customer-reported/logistical facts and route request; no diagnosis, clinical judgment, or “clinical triage.” Do not store clinical notes. |
| OPS-S33 | Provider selection and offer | Page `/ops/bookings/:bookingId/care/provider` | `ops.provider_coord` proposed | Directory includes organizations (clinics/rehab centres) and independent doctors/nurses/therapists; customer filters/choice respected. Verify provider eligibility per policy. Share minimum necessary data only after consent gate. |
| OPS-S34 | Offers awaiting provider response | Page `/ops/care/offers` | `ops.provider_coord` proposed | Separate offer states from booking/visit states. Any expiry/countdown is based on an approved server contract; no invented provider response SLA. |
| OPS-S35 | Provider response detail | Page `/ops/bookings/:bookingId/care/offers/:offerId` | `ops.provider_coord` proposed | Read provider accept/decline/proposed availability when contract supports it; decline/non-response routed to an exception only under policy. Slot change requires customer agreement before booking if applicable. |
| OPS-S36 | Care connection / booking confirmation | Dialog `/ops/bookings/:bookingId/care/schedule` | `ops.provider_coord` proposed | Confirm agreed booking only after provider/customer conditions; rehab billing/payment mechanics need agreement. Do not claim a schedule unless persisted. |
| OPS-S37 | Scheduled / in-progress visits | Page `/ops/care/scheduled` | Scoped read | Platform care record contains request, visit status and customer-visible summary only; no clinical notes. Provider remains owner/controller of its clinical records. |
| OPS-S38 | Provider exceptions | Page `/ops/care/exceptions` | `ops.provider_coord` proposed | Decline, non-response, reschedule, cancellation race or conflict; no fabricated SLA, automatic reassignment, or silent customer-choice override. |
| OPS-S39 | Home-service quote / share summary | Page or panel `/ops/bookings/:bookingId/care/fee`; home service only | `ops.quote` and provider coordination | Show 10% platform share / 90% provider share against a clearly identified, approved service-fee basis. Collection, funds custody, payout, taxes, refunds, invoices, and timing are unresolved; no claim that Operations collects or pays out. |
| OPS-S40 | Provider settlement view | Page `/ops/care/settlements`; conditional, read-only | Finance contract required | Do not ship until a settlement contract and Operations read permission exist. Finance owns writes; no payout timing/process assumed. |

## 6. Cross-cutting operations surfaces

| ID | Surface | Type / route or host | Capability | Scope and rules |
|---|---|---|---|---|
| OPS-S41 | Unified exceptions and escalations queue | Page `/ops/exceptions` | Scoped read/action | Distinguish customer cancellation, operational blocker, provider exception, and system error; reason, owner, next action, permitted target, event history. |
| OPS-S42 | Escalation | Dialog | Scoped, approved escalation action | Capture reason/severity/target and operational evidence; no diagnostic conclusion; backend authorization and audit required. |
| OPS-S43 | Cancellation / resolution | Dialog | Authorized cancellation capability | Canonical cancellation rules only; no arbitrary status setting or hard delete. Customer-owned action remains customer-side unless policy authorizes staff intake of the request. |
| OPS-S44 | All bookings / scoped search | Page `/ops/bookings` | Scoped read | Server-enforced search, filters, sort, pagination; minimize sensitive fields; preserve filters on return. |
| OPS-S45 | Search results / no results | Panel or route `/ops/search-results` | Same as search | Distinguish empty results from query/backend failure; safe reset action. |
| OPS-S46 | Notifications | Page `/ops/notifications` | Actor/team-scoped read | Backend data, safe summary, deduplicated/read state per confirmed contract; staff and customer notifications separated. |
| OPS-S47 | Notification target resolution | Page `/ops/notifications/:notificationId` | Target permission rechecked | Safe unavailable state for inaccessible/deleted targets; do not leak record existence. |
| OPS-S48 | Lifecycle timeline | Panel or route `/ops/bookings/:bookingId/timeline` | Scoped read | Ordered persisted events only: intake/contact/verification/internal stage, quote/customer decision, allocation/trip, provider/visit, exception/audit as allowed. No inferred events. |
| OPS-S49 | Not found / inaccessible | Page `/ops/not-found` or route boundary | — | Safe combined state where distinction could leak existence. |
| OPS-S50 | General error / offline / stale state | Global panel/state | — | Preserve safe inputs; show freshness; after mutation timeout refetch before retry; never report false success. |
| OPS-S51 | Unsaved changes confirmation | Dialog | — | Warn before leaving; do not claim a remote draft was saved unless backend confirmed. |
| OPS-S52 | Help / workflow guidance | Optional page `/ops/help` | — | Operations-reviewed guidance only; no unapproved policy, clinical advice, SLA, licensing rule, or tax rule. |

## 7. Shared components and state coverage

Shared components: `OpsLayout`, trusted `CapabilityGate`, customer-safe/internal `StatusBadge`, `PriorityBadge` with source, responsive booking table/cards, filters/pagination, contact outcome form, verification matrix, explicit consent capture/receipt, quote preview/version comparison, allocation panel, provider filters/cards, offer and visit status badges, exception/timeline views, confirmation dialog, and loading/empty/error/permission/stale components.

| Surface family | Loading | Empty | Validation/permission | Network/stale/conflict |
|---|---|---|---|---|
| Dashboard and queues | Skeletons | No work / no matching cases | Scoped permissions and invalid filters | Retry without losing filters; persisted freshness shown. |
| Booking/contact/verification | Safe detail/form loading | Not applicable | Unknown fields remain unresolved; backend validates | Preserve safe input; refetch canonical status; no false success. |
| Quote | Load rules/eligibility | No quote | Required fields and scope explained | Server calculation authoritative; timeout refetch before retry. |
| Allocation | Load current options/freshness | No eligible resources | Stale resource not selectable; capability denied read-only | Atomic conflict refresh; distinguish allocation states. |
| Provider coordination | Load only permitted provider/request data | No eligible/consented request | Both contact/verification and recorded-consent gates; minimum fields | Safe retry; no duplicate notification; provider response timing only if approved. |
| Visit/settlement | Load permitted status/summary | No scheduled visit | No clinical-note access; settlements conditional | Refresh; no fabricated payment/payout state. |
| Notifications/timeline/exceptions | Skeleton | No events/items | Target permission rechecked | Persisted events only; safe unavailable/conflict state. |

## 8. Definition of done

A surface is complete only when its route/host and capability are documented; its data is scoped and canonical or clearly marked prototype; applicable loading/empty/validation/denied/error/stale states work; critical actions are server-authorized and audited; unknown mutation outcomes reconcile before retry; sensitive data is minimized; keyboard, screen-reader, focus, contrast and responsive behavior are checked; and principal plus failure paths are tested. No clinical notes, invented prices/availability/SLA, unapproved financial mechanics, or production mock data are shown.
