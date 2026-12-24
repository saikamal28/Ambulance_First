# Ambulance First — Customer Care Module: Included Screens (React)

**Purpose:** Screen inventory for the React web module. Screen names are target routes/components, not a claim that these React files already exist. Reuse the project's chosen design system if one exists.

## 1. Global shell and access screens

### CC-S01 — Staff sign-in / session recovery
**Route:** `/staff/sign-in`  
**Purpose:** Authenticate authorized staff and recover from expired sessions.  
**Includes:** Staff sign-in form, validation, loading state, invalid credentials message, session-expired message, password recovery only if staff policy supports it.  
**Rules:** Do not expose public customer registration as staff registration. Do not allow self-assigned roles.

### CC-S02 — Access denied
**Route:** `/staff/access-denied`  
**Purpose:** Explain that the current account lacks the required role or permission.  
**Includes:** Safe message, return-to-dashboard or sign-out action.  
**Rules:** Do not reveal protected booking details or internal authorization policy.

### CC-S03 — Customer Care application shell
**Route prefix:** `/staff/customer-care/*`  
**Purpose:** Shared navigation and workspace frame.  
**Includes:** Sidebar/navigation, top bar, signed-in staff identity, notification entry, sign-out, responsive menu, global error/session banner.  
**Rules:** Route visibility is not an authorization boundary; every backend operation remains permission-checked.

---

## 2. Dashboard and queues

### CC-S04 — Customer Care dashboard
**Route:** `/staff/customer-care/dashboard`  
**Purpose:** Operational overview.  
**Components:** KPI cards, urgent-case panel, pending-contact list, verification-pending list, handover-pending summary, active-trip summary, recent activity.  
**Data:** Backend dashboard RPC and canonical booking queries.  
**States:** Loading skeleton, no work, partial data/stale banner, permission error, recoverable error.  
**Actions:** Open filtered queue, open booking, refresh.  
**Acceptance:** Counts are real and reconcile with documented queue definitions.

### CC-S05 — New booking intake queue
**Route:** `/staff/customer-care/intake`  
**Purpose:** Work new and contact-pending requests.  
**Components:** Search, filters, urgency indicator, source indicator, response-time display, booking table/cards, pagination.  
**Filters:** Status, urgency/priority, intake source, service category, scheduled/immediate, pediatric/ICU/ventilator flags where supported.  
**Actions:** Open booking, begin contact/verification.  
**Rules:** Waiting time derives from persisted timestamps; do not use a repeating client timer as a service-level clock.

### CC-S06 — Contact pending / follow-up queue
**Route:** `/staff/customer-care/contact-pending`  
**Purpose:** Find requests requiring first contact or another attempt.  
**Components:** Last attempt, last outcome, next-action indicator, retry/age information where supported.  
**Actions:** Open call console, record another attempt.  
**Rules:** Do not auto-mark verified after a contact attempt.

### CC-S07 — Verification pending queue
**Route:** `/staff/customer-care/verification-pending`  
**Purpose:** Work cases where contact occurred but required information remains unresolved.  
**Components:** Outstanding-check indicators, last contact, unresolved fields, priority.  
**Actions:** Resume verification, add follow-up call, escalate according to policy.

### CC-S08 — Verified bookings queue
**Route:** `/staff/customer-care/verified`  
**Purpose:** Review eligible bookings awaiting Team Lead handover.  
**Components:** Verified timestamp/actor, route summary, service requirements, handover eligibility.  
**Actions:** Open detail, review handover summary, send to Team Lead.  
**Rules:** A booking is eligible only when the backend confirms the required state.

### CC-S09 — Handed-over bookings monitor
**Route:** `/staff/customer-care/handovers`  
**Purpose:** Track cases already sent to the Team Lead.  
**Components:** Handover timestamp, downstream status, quotation/allocation stage if authorized, last update.  
**Actions:** Open detail, view timeline, refresh.  
**Rules:** Read-only downstream visibility unless another explicit permission exists.

### CC-S10 — Active trips
**Route:** `/staff/customer-care/active-trips`  
**Purpose:** Support customer communication for ongoing transports.  
**Components:** Booking reference, permitted trip status, assigned-resource summary when authorized, last location/update time if available.  
**Actions:** Open trip/booking details, refresh, contact-support action if implemented.  
**Rules:** Do not imply that the ambulance is en route or dispatched unless the authoritative trip status confirms it.

### CC-S11 — Cancelled / resolved requests
**Route:** `/staff/customer-care/resolved`  
**Purpose:** Review cancelled or otherwise resolved requests according to retention policy.  
**Components:** Final status, reason, timestamps, intake source, permitted audit summary.  
**Actions:** View details/history.  
**Rules:** No hard deletion from the normal UI; retention and access follow policy.

### CC-S12 — Abandoned draft follow-up (conditional)
**Route:** `/staff/customer-care/drafts`  
**Purpose:** Follow up on abandoned customer requests only if the business explicitly requires this workflow.  
**Components:** Draft/follow-up status, last activity, source, contact information permitted for follow-up.  
**Rules:** Drafts must not appear as submitted/dispatchable bookings. Keep this route hidden until backend data model and policy are confirmed.

---

## 3. Booking workspace

### CC-S13 — Booking details / 360 view
**Route:** `/staff/customer-care/bookings/:bookingId`  
**Purpose:** Consolidated permitted view of a single canonical booking.  
**Sections:** Booking identity/status, intake source, caller, patient, service type, pickup, destination, timing, medical/transport requirements, call history, verification summary, lifecycle timeline, handover/downstream summary.  
**Actions:** Start or resume call verification; view call history; view timeline; initiate eligible handover.  
**Rules:** Distinguish confirmed, unconfirmed, unknown, and not-applicable fields. Do not fabricate missing values.

### CC-S14 — Call verification console
**Route:** `/staff/customer-care/bookings/:bookingId/verify`  
**Purpose:** Record a contact attempt and verify request details.  
**Sections:** Call outcome, start/end/duration metadata where supported, notes, four business confirmations, six safety handover checklist items, support requirements, unresolved-item summary.  
**Actions:** Save call log, save draft form state if supported, submit verification, escalate, cancel/return.  
**Rules:** Saving a call log is separate from verification. Required checklist values and state transitions must be validated by the backend.

### CC-S15 — Call history panel/page
**Route:** `/staff/customer-care/bookings/:bookingId/calls`  
**Purpose:** Review communication history.  
**Includes:** Actor, event time, outcome, duration where trustworthy, notes with appropriate access controls.  
**Rules:** Read-only for prior entries unless a formal correction workflow exists; do not rewrite audit history.

### CC-S16 — Verification result / confirmation
**Route:** `/staff/customer-care/bookings/:bookingId/verification-result` (or dialog)  
**Purpose:** Display server-confirmed verification outcome.  
**Includes:** Current canonical status, verifier/time, remaining issues if rejected, next permitted action.  
**Rules:** Do not show success until the server response and canonical refresh confirm the result.

### CC-S17 — Team Lead handover review
**Route:** `/staff/customer-care/bookings/:bookingId/handover`  
**Purpose:** Review the exact data to be handed over.  
**Includes:** Booking summary, confirmed route/time, service and medical requirements, priority source, checklist summary, caveats/outstanding items.  
**Actions:** Confirm handover, cancel action, retry after recoverable failure.  
**Rules:** No quote editing, customer quote acceptance, or resource assignment here. 

### CC-S18 — Handover result
**Route:** `/staff/customer-care/bookings/:bookingId/handover-result` (or dialog)  
**Purpose:** Confirm persisted handover or explain failure/conflict.  
**Includes:** Current status, timestamp/actor if returned, refresh/retry action.  
**Rules:** A repeated action must be safe; if already handed over, show current state instead of creating a duplicate.

### CC-S19 — Lifecycle timeline
**Route:** `/staff/customer-care/bookings/:bookingId/timeline` (or section)  
**Purpose:** Show persisted status and operational events in chronological order.  
**Events:** Submission, contact attempts, verification, handover, quotation/customer decision, assignment/trip events when authorized.  
**Rules:** Use backend event history; do not infer missing events from the current status.

---

## 4. Supporting screens and dialogs

### CC-S20 — Notifications
**Route:** `/staff/customer-care/notifications`  
**Purpose:** Display role-scoped notifications.  
**Actions:** Open authorized target, mark read, mark unread only if supported.  
**States:** Loading, empty, failed, read/unread, stale.

### CC-S21 — Notification detail / target resolution
**Route:** `/staff/customer-care/notifications/:notificationId` (optional)  
**Purpose:** Resolve notification to an authorized booking or workflow item.  
**Rules:** Re-check permission when opening target; handle deleted or inaccessible records safely.

### CC-S22 — Live telemetry panel (conditional)
**Route:** Dialog or section within active trips/booking detail.  
**Purpose:** Show permitted driver location/telemetry and its last-update time.  
**Rules:** Only implement if backend access and product policy explicitly permit Customer Care to view it. Display stale/unavailable states; never present stale coordinates as live.

### CC-S23 — Cancellation / resolution dialog
**Purpose:** Capture customer-requested cancellation or a supported resolution reason.  
**Rules:** Use the backend cancellation workflow; show policy and status constraints; preserve history. Do not hard-delete.

### CC-S24 — Escalation dialog/panel
**Purpose:** Route urgent, worsening-condition, or unresolved cases to the approved escalation path.  
**Includes:** Reason, severity/category, relevant confirmed facts, next action.  
**Rules:** Must not pretend to provide clinical triage; avoid delaying emergency procedures.

### CC-S25 — Confirm handover dialog
**Purpose:** Prevent accidental handover and summarize the target booking.  
**Actions:** Confirm / go back.  
**Rules:** Disable repeated submit while pending and make retries safe.

### CC-S26 — Search results / no results
**Purpose:** Explain when search/filter criteria return no records.  
**Actions:** Clear filters, revise search.  
**Rules:** Distinguish no results from backend failure.

### CC-S27 — Not found / inaccessible booking
**Route:** `/staff/customer-care/not-found` or route error boundary.  
**Purpose:** Handle deleted, invalid, or unauthorized booking IDs without leaking data.

### CC-S28 — General error / offline state
**Purpose:** Present safe recovery actions for network and server failures.  
**Rules:** Preserve safe form input; never show a successful mutation when outcome is unknown.

---

## 5. Shared components required across screens

- `StatusBadge` — explicit mapping from canonical state to label; unknown-state fallback.
- `PriorityBadge` — priority label and source when available.
- `BookingTable` / responsive booking cards.
- `BookingFilters` and debounced search.
- `CallOutcomeForm`.
- `VerificationChecklist`.
- `BookingSummaryPanel`.
- `LifecycleTimeline`.
- `HandoverConfirmDialog`.
- `LoadingState`, `EmptyState`, `ErrorState`, `PermissionDeniedState`.
- `StaleDataBanner` and last-refreshed timestamp.
- `ConfirmDiscardChangesDialog`.
- `AccessibleToast` or live-region status announcements.

---

## 6. Shared state matrix

| Screen family | Loading | Empty | Validation | Permission | Network/server error | Stale/conflict |
|---|---|---|---|---|---|---|
| Dashboard | Skeleton cards | No work assigned | n/a | Access denied | Retry | Last updated banner |
| Queues | Table skeleton | No matching cases | Invalid filter handled inline | Access denied | Retry without clearing filters | Refresh and reconcile |
| Booking detail | Detail skeleton | Not applicable | n/a | Inaccessible record | Retry | Stale banner |
| Call console | Load form state | n/a | Missing/invalid fields | Action denied | Preserve safe input; retry | Refresh current status |
| Verification | Submitting | n/a | Explain unresolved checks | Action denied | Do not claim success | Reload canonical status |
| Handover | Submitting | No eligible bookings | Ineligible state explained | Action denied | Safe retry | Show current state |
| Active trips | Loading list | No active trips | n/a | Access denied | Retry | Show last update |
| Notifications | Skeleton | No notifications | n/a | Access denied | Retry | Refresh |
| Timeline | Loading events | No history available | n/a | Access denied | Retry | Refetch events |

---

## 7. Navigation placement summary

- Main navigation: Dashboard, Intake, Verification Pending, Verified, Handover Monitor, Active Trips, Notifications.
- Secondary/filtered views: Contact Pending, Resolved, Draft Follow-up (conditional).
- Booking context: Details, Call Verification, Call History, Timeline, Handover Review.
- Global: Staff identity, sign-out, session status, access-denied and not-found handling.

Exact route names can change to match the existing React application, but route purpose and access rules should remain stable.

---

## 8. Definition of done per screen

A screen is complete only when:
1. It uses real repository/API data or is explicitly labelled as a prototype.
2. Loading, empty, error, stale, and permission states are implemented where relevant.
3. Keyboard navigation, labels, focus order, and screen-reader feedback are verified.
4. It does not expose data beyond the user's permissions.
5. Mutations show server-confirmed results.
6. Search/filter state and back navigation behave consistently.
7. Critical actions are protected against duplicate submissions.
8. Automated tests cover the principal interaction and at least one failure case.
