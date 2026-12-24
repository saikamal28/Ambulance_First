# AI Studio prompt: fix 10 workflow issues (paste everything below the line into the chat of your existing app)

---

Fix the 10 defects below in the existing "Ambulance First – Customer Care & Quotation Hub" app. I have already reviewed the code, so file names and functions are exact. RULES: do NOT redesign the UI, do NOT change routes, branding or unrelated features, and keep all existing mock data working. Fix the rules and repository layer FIRST (so they cannot be bypassed by calling the API directly), then wire the UI to them.

## 0. Preparation (do this first)
- Bump all `STORAGE_KEY_*` constants in `customerCareApi.ts` from `_v5` to `_v6` so old saved data in the browser is discarded.
- In `mockData.ts`, every booking whose status is READY_FOR_QUOTE, VERIFIED, QUOTE_DRAFT, QUOTE_SENT, CUSTOMER_ACCEPTED, CUSTOMER_REJECTED, EXPIRED, ALLOCATION_PENDING, DRIVER_ASSIGNED, EN_ROUTE_PICKUP, PATIENT_ON_BOARD or COMPLETED must have a COMPLETE verification record (all 10 items resolved, `verifiedAt` and `verifiedBy` set). Some seed bookings currently have `receivingBedSecured: 'PENDING'` with later statuses; fix them. Bookings in NEW / contact / VERIFICATION_PENDING stay incomplete.
- Add `detailsVersion: number` (start at 1) to `CustomerCareBooking` in `types.ts` and to every seed booking.
- Add one shared clock `getNow(): Date` in `customerCareApi.ts` and use it instead of scattered `new Date()` / `Date.now()` inside quote, decision, expiry and verification code.

## A. VERIFICATION (Issues 1–6)

### Single source of truth: `domain/verificationRules.ts`
Export `VERIFICATION_ITEMS`: an array of exactly 10 items. Each has `id` (the field name in `VerificationChecklist`), `label`, `help`, `group` ('BUSINESS' | 'SAFETY') and `allowedStates`.
- BUSINESS (4): `patientConditionReviewed`, `supportNeedsReviewed`, `routeConfirmed`, `timingConfirmed`. Allowed states: CONFIRMED, UNABLE_TO_CONFIRM, PENDING. (Today these are booleans; convert them to `ChecklistStatus` and migrate seed data: true → 'CONFIRMED', false → 'PENDING'.)
- SAFETY (6): `patientCondition`, `oxygenTherapy`, `ventilatorReadiness`, `doctorRequirement`, `receivingBedSecured`, `routePriorityCleared`. Allowed states: CONFIRMED, NOT_APPLICABLE, UNABLE_TO_CONFIRM, PENDING.
- Add `itemNotes?: Partial<Record<ItemId, string>>` to `VerificationChecklist`. Keep `clinicalNotes`.

Replace `validateVerificationChecklist` with `validateVerification(checklist, booking)` returning `{ isValid, problems: {itemId, message}[] }`. Rules:
1. Every one of the 10 items must be CONFIRMED or (safety items only) NOT_APPLICABLE. PENDING is never acceptable. UNABLE_TO_CONFIRM is never acceptable for submitting verification (it keeps the booking in VERIFICATION_PENDING).
2. UNABLE_TO_CONFIRM requires an item note of at least 5 characters. NOT_APPLICABLE on a safety item requires a note of at least 3 characters (the reason).
3. Consistency check against the booking: if `booking.requirements`/`flags` say oxygen, ventilator or doctor is required, then NOT_APPLICABLE is rejected for that item ("Booking says ventilator is required").
4. Return one specific message per problem.
Keep `validateVerificationChecklist` as a thin wrapper for compatibility if other files import it, or update the imports.

### Issue 1 – All required items must be visible and separately checked (`VerificationPage.tsx`)
- Render ALL 10 items from `VERIFICATION_ITEMS` as separate rows: group 1 "Business confirmations" (4 rows), group 2 "Safety checklist" (6 rows). Generate the rows by mapping the list, not hand-written blocks, so the UI cannot drift from the rules again.
- Every item starts PENDING. No default or pre-set values anywhere.
- Show a progress indicator "X of 10 resolved", and change the warning text "Please confirm all 5 items above" to a live list "Still to resolve (N)" naming each unresolved item and why.
- Change the Step 2 subtitle "…before sending to the Team Lead" to "…before preparing the quotation" (the Team Lead role no longer exists).

### Issue 2 – Oxygen, ventilator and doctor must be independent
Remove the "Medical & equipment needs" combined handler that sets `oxygenTherapy`, `ventilatorReadiness: 'NOT_APPLICABLE'` and `doctorRequirement: 'CONFIRMED'` together. Replace it with three separate rows (oxygen therapy, ventilator readiness, doctor/paramedic requirement), each changing ONLY its own field. Show the booking's stated requirement next to each (e.g. "Booking says: ventilator required").

### Issue 3 – Receiving bed and route priority must be independent
Remove `routePriorityCleared: 'NOT_APPLICABLE'` from the receiving-bed handler. Give "Receiving bed secured" and "Route priority cleared" their own rows. Each handler must update exactly one field. Add a small unit test that clicking one item leaves all other items unchanged.

### Issue 4 – "Unable to confirm" workflow
Replace the single Confirm toggle with a segmented selector per row: **Confirm · Not applicable (safety rows only) · Unable to confirm**, plus a way to go back to Pending. When "Unable to confirm" or "Not applicable" is chosen, show an inline required note field directly under that row with a red inline error if too short. Add the missing "Notes" textarea for the overall `clinicalNotes`. Add a secondary button "Save progress & follow up later" which calls a new repository method `saveVerificationProgress(bookingId, checklist, agentName)`: it stores the item states and notes, sets the status to VERIFICATION_PENDING, writes a timeline event "Verification saved with unresolved items", and does NOT mark the booking verified. Keep the "Escalate" button available. Disable "Submit verification" until `validateVerification` passes, and say exactly why.

### Issue 5 – Changed details must be editable during the call
When the call outcome is DETAILS_CHANGED, show an "Update booking details" panel in Step 2 (before the checklist) with editable fields for: patient name, age and condition summary; caller name, phone and relationship; pickup address/city; destination hospital; date/time and immediate-vs-scheduled; oxygen, ventilator and doctor requirements (use the fields that already exist in `PatientInfo`, `CallerInfo`, `RouteInfo`, `TimingInfo`, `SupportRequirements`). Require a "reason for change". Add to the repository `updateBookingDetails({ bookingId, changes, reason, agentName, expectedVersion })` which: rejects with `CONFLICT` if `expectedVersion !== booking.detailsVersion`; applies the changes; increments `detailsVersion`; sets any dependent verification items back to PENDING (patient-related change → patientConditionReviewed + patientCondition; route change → routeConfirmed + routePriorityCleared + receivingBedSecured; timing change → timingConfirmed; requirement change → supportNeedsReviewed + oxygenTherapy + ventilatorReadiness + doctorRequirement); and writes a timeline entry listing field, old value, new value, reason, agent and time. In the UI show a before/after summary and a banner "Details changed – these items need re-checking" on the reset rows. While outcome = DETAILS_CHANGED and unsaved edits exist, disable "Submit verification" with the message "Save the updated details first". Always show the latest saved details in the page (re-fetch after saving).

### Issue 6 – `verifyBooking()` must validate by itself (`customerCareApi.ts`)
Change the signature to `verifyBooking({ bookingId, agentId, agentName, checklist, expectedDetailsVersion })`. Inside it:
1. Throw `NOT_FOUND` if missing.
2. Throw `INVALID_STATE_TRANSITION` unless the status is one of CUSTOMER_CARE_CONTACT_PENDING, CUSTOMER_CARE_CONTACTED or VERIFICATION_PENDING, and the booking has at least one saved call with outcome REACHED or DETAILS_CHANGED. If the status is already READY_FOR_QUOTE/VERIFIED with a complete record, return the booking unchanged (idempotent, no new timeline event).
3. Throw `CONFLICT` if `expectedDetailsVersion` differs from `booking.detailsVersion`.
4. Call the SAME `validateVerification(checklist, booking)`. If invalid, throw `VALIDATION_FAILED: <problems joined>` and leave the booking completely unchanged.
5. Only then set status READY_FOR_QUOTE, store `verifiedAt` and `verifiedBy` (use the passed agent name, never a hard-coded one).
In `VerificationPage.tsx`: pass the booking's `detailsVersion`; on failure show the real error inline ABOVE the checklist while KEEPING the checklist state (do not replace the whole page with `ErrorState`); after success, re-fetch the booking and show Step 3 only if the fetched status is READY_FOR_QUOTE. Also fix `loadBooking`: it currently checks `data.status === 'VERIFIED'`, but `verifyBooking` sets READY_FOR_QUOTE, so reopening never restores Step 3. Treat READY_FOR_QUOTE and VERIFIED both as verified. Replace the hard-coded `'agent-1'` and `'Priya Sharma'` (also in Step 3's "Verified by" and the escalation call) with the signed-in user from `useAuth()`. In `handleSaveCallAndNext` show an inline error instead of only `console.error`.

## B. QUOTATION (Issues 7–10)

### Issue 7 – Verification and quote eligibility must be separate
Create `canPrepareQuote(booking): { allowed: boolean; reason?: string }` in `domain/` and use it in BOTH the UI and the repository. Allowed only when the status is one of READY_FOR_QUOTE, VERIFIED, QUOTE_DRAFT, QUOTE_SENT, CUSTOMER_REJECTED, EXPIRED (for revising) AND `validateVerification(booking.verification, booking).isValid` is true AND `verifiedAt` and `verifiedBy` are set. In `QuoteBuilderPage.tsx` replace the whole `isVerified` expression with `canPrepareQuote(booking).allowed`. Specifically REMOVE `Boolean(existingQuote)`, `Boolean(booking?.verification?.patientConditionReviewed)`, and the statuses CANCELLED, COMPLETED, ALLOCATION_PENDING, DRIVER_ASSIGNED, EN_ROUTE_PICKUP and PATIENT_ON_BOARD from the editable condition. For those later statuses (or when a quote exists but verification is incomplete) show the quote READ-ONLY with a banner "This booking has not been fully verified" and a "Go to verification" button; hide Save draft, Send, Revise. In the repository, `saveQuoteDraft`, `sendQuote` and `reviseQuote` must call `canPrepareQuote` and throw `QUOTE_NOT_ELIGIBLE` if not allowed.

### Issue 8 – No contradictory customer decisions
In `recordCustomerDecision()` first call `expireOverdueQuotes()` (see Issue 10), then:
- Throw `CONFLICT: This quote already has a decision (ACCEPTED/REJECTED)` if the quote status is ACCEPTED or REJECTED.
- Throw `CONFLICT: This quote has expired` if EXPIRED, and `CONFLICT: This quote is no longer active` for DRAFT, SUPERSEDED or WITHDRAWN.
- Only a quote with status SENT may receive ACCEPTED, REJECTED or QUESTION.
- Only update booking status for the quote that is the booking's active quote.
In `QuoteBuilderPage.tsx`: show the "Demo: simulate customer reply" panel ONLY when `existingQuote.status === 'SENT'` and it has not expired. Once decided, replace it with a read-only line "Customer accepted/declined at <time>" (plus the reason when rejected). Show the panel only in demo mode, and surface repository CONFLICT errors in the UI.

### Issue 9 – Actions must match quote status
`sendQuote()` must return `{ quote, result: 'SENT' | 'ALREADY_SENT' }`. Reject with `QUOTE_NOT_ELIGIBLE` unless the quote status is DRAFT (never re-send ACCEPTED, REJECTED, EXPIRED or SUPERSEDED quotes; today an accepted quote passed to `sendQuote` is flipped back to SENT, so fix that too). Update `handleSendQuote` to show the green "Quote sent" toast ONLY when `result === 'SENT'`; for `ALREADY_SENT` show a neutral message "Already sent on <time>", and no success toast. Make the "Send to customer" buttons conditional in ALL FOUR places (header ~line 703 in the accepted/completed branch, ~line 741, ~line 1223, and the preview card ~line 1336):
- status DRAFT or no quote yet: show "Send to customer".
- status SENT (not expired): hide Send; show "Sent via <channel> on <time>" and the existing "Remind customer" action (use `sendQuoteReminder`, with a 30-minute cooldown enforced in the repository and an informative message).
- ACCEPTED / REJECTED / EXPIRED / SUPERSEDED: no send action at all. Show the final state. Offer "Revise quote (new version)" only for REJECTED and EXPIRED.
Keep the sending button disabled while a send is in progress. Also fix the current "Revise quote (v2)" button, which only appears for SENT: allow it for SENT only if the agent confirms "this will withdraw the sent quote", and for REJECTED/EXPIRED without that warning.

### Issue 10 – Automatic expiry
Add `expireOverdueQuotes()` to the repository. For every quote with status SENT and `expiresAt <= getNow()`: set quote status EXPIRED; if it is the booking's active quote and booking status is QUOTE_SENT, set booking status EXPIRED and update `quoteSummary.status`; write the timeline event "Quote expired automatically" (actor "System"); add a notification "Quote expired"; persist everything. Call it:
(a) at the start of `getBookings`, `getBookingDetails`, `getQuotes`, `getQuoteDetails`, `getExpiringQuotes`, the dashboard data methods and `recordCustomerDecision`/`sendQuoteReminder`;
(b) on a 60-second interval from the app root;
(c) when the browser tab regains focus.
After a run that changed something, refresh the visible data (re-fetch in the pages, or use the existing refresh mechanism) so lists such as "Waiting for reply" and "Quotes about to expire" update without a manual reload. Expired quotes must disappear from "waiting" lists and show an "Expired" status everywhere, including the Dashboard, Requests, Quote and Booking pages. `getExpiringQuotes()` must also exclude anything already expired. `sendQuoteReminder` must be rejected for expired quotes. Add a demo helper (button inside the demo panel, or a seed quote) that creates a SENT quote expiring in 90 seconds so I can watch it turn to Expired.

## C. Small leftovers I noticed (fix while you're there, text/links only)
- `BookingTable.tsx` (~line 118–123) still has a "Send to Team Lead" button linking to `/bookings/:id/handover`. Replace it with "Prepare quote" linking to `/bookings/:id/quote/new` (only when `canPrepareQuote` is true).
- `VerifiedBookingsPage.tsx`, `VerificationPendingPage.tsx`, `NotificationsPage.tsx` and `GuidedTour.tsx` still mention "Team Lead" and "handover". Reword to the merged flow: Verified → Quote sent → Customer reply → Ready for dispatch.

## D. Tests and final check
Add Vitest unit tests (install `vitest` if needed, add an `npm test` script) for:
1. `validateVerification`: all 10 items required; PENDING and UNABLE_TO_CONFIRM block; notes rules; NOT_APPLICABLE rejected when the booking requires that item.
2. No auto-linking: updating oxygen does not change ventilator/doctor; updating receiving bed does not change route priority.
3. `verifyBooking` called DIRECTLY with an incomplete checklist throws `VALIDATION_FAILED` and leaves the status unchanged; with a stale `expectedDetailsVersion` throws `CONFLICT`; repeated call on a verified booking is idempotent.
4. `updateBookingDetails` increments the version and resets dependent items.
5. `canPrepareQuote` is false for an unverified booking even when a quote exists.
6. `recordCustomerDecision` on an ACCEPTED quote throws `CONFLICT`; on a REJECTED or EXPIRED quote throws.
7. `sendQuote` on a SENT quote returns `ALREADY_SENT`; on an ACCEPTED quote throws.
8. `expireOverdueQuotes` moves an overdue SENT quote and its booking to EXPIRED exactly once.
Make sure the app builds without TypeScript errors and has no console errors.

When finished, reply with a table: Issue # → what changed → files changed → how to test it in the UI (click path).
