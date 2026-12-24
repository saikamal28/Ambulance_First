# Ambulance First — Customer Care Module: Product Requirements Document (React)

**Version:** 1.0  
**Status:** React implementation blueprint  
**Primary client:** Responsive React web application  
**Backend:** Existing Supabase/Postgres platform, subject to schema and RPC verification  
**Audience:** Product, engineering, QA, Customer Care operations, dispatch/Team Lead, security reviewers

---

## 1. Executive summary

The Customer Care module is the operational intake and verification workspace for Ambulance First. It receives customer-submitted ambulance requests and authorized telephone-originated requests, helps staff contact the requester, records communication outcomes, verifies required booking details, and hands eligible bookings to the Team Lead.

The module must operate on the **same canonical booking record** used by the Customer and operations workflows. It must not create a second booking merely because a request moves from Customer to Customer Care to Team Lead.

The React application is a staff-facing web module. It is not a replacement for the customer booking experience, the Team Lead quotation/allocation workspace, the Driver trip workflow, or clinical decision-making by qualified professionals.

### Core lifecycle

`Request received → Prioritized → Contact attempted → Details verified → Verified → Sent to Team Lead → Quotation / customer decision → Resource allocation → Trip`

Not every request follows the happy path. No-answer, incomplete details, customer cancellation, duplicate submissions, urgent escalation, backend failure, and post-handover changes must have explicit outcomes.

---

## 2. Product goals

1. Give Customer Care staff one reliable view of requests requiring action.
2. Prioritize urgent requests without relying only on submission order.
3. Record customer contact attempts and outcomes against the canonical booking.
4. Verify caller/patient information, service type, pickup, destination, timing, and applicable support requirements.
5. Enforce required verification and handover rules in both the UI and backend.
6. Send only eligible, verified bookings to the Team Lead.
7. Give staff visibility into downstream status and active-trip information within their permissions.
8. Preserve a traceable audit history of important actions and status transitions.
9. Work reliably under intermittent network conditions and prevent duplicate mutations.
10. Provide a usable, responsive React interface for desktop and tablet, with keyboard accessibility.

## 3. Non-goals and role boundaries

Customer Care does **not** own:
- Final quotation authoring or revision.
- Customer acceptance of a quotation on the customer's behalf.
- Ambulance, driver, or medical crew allocation unless a separate explicit permission is granted.
- Dispatching or controlling the driver's trip.
- Clinical diagnosis or replacing a qualified clinician's triage.
- Editing audit history or bypassing backend workflow controls.
- Access to unrelated customer records or unrestricted medical information.

The Team Lead owns quotation preparation and resource coordination. Drivers own their permitted trip-progress updates. Admin owns staff provisioning and system configuration. The customer owns their decisions, including accepting a quotation and requesting cancellation subject to the applicable policy.

---

## 4. Users and permissions

### 4.1 Primary user: Customer Care agent

Can, subject to backend authorization:
- View permitted Customer Care queues and dashboard metrics.
- Open permitted booking details.
- Create call/contact logs.
- Record verification responses and notes.
- Submit verification when all mandatory requirements are satisfied.
- Hand a verified booking to the Team Lead.
- View permitted notifications, lifecycle history, and downstream status.
- View active-trip information needed for customer communication.

Cannot:
- Change a booking's canonical status by directly editing a local UI model.
- mark a booking verified without satisfying server-side rules.
- submit a quotation or accept one on behalf of the customer.
- assign a driver or ambulance without a separately authorized workflow.
- view internal notes or records outside the employee's permission scope.

### 4.2 Supervisor (proposed permission extension)

A supervisor may view queue performance, reassign work, or review exceptions only if the backend defines and grants those permissions. Do not infer supervisor rights from the user interface.

### 4.3 Authentication and access

- Staff authentication must be distinct from public customer registration in policy, even if the deployment uses one Supabase project.
- Staff roles must be provisioned by an authorized server-side process; users must not be able to self-promote by editing profile data.
- React route guards improve navigation but are **not** authorization controls. Supabase RLS and RPC-level checks are authoritative.
- On session expiry or role loss, block protected writes and return to an authenticated state.

---

## 5. Core concepts and records

### 5.1 Canonical booking

One persistent booking identity represents the request throughout its lifecycle. Customer Care, Team Lead, and Driver modules must refer to that record and related records instead of creating role-specific duplicate bookings.

### 5.2 Intake source

The UI and backend should distinguish at least:
- Customer application submission.
- Customer Care telephone-originated request.
- Other explicitly supported intake channel.

Do not mislabel a telephone-originated booking as a customer-app submission.

### 5.3 Draft versus submitted booking

A draft or abandoned request must not enter the normal dispatch/verified queue merely because a database row exists. Define explicitly whether abandoned drafts are visible to Customer Care for follow-up, and use a separate draft/follow-up state or record if required. A submitted booking must remain visible to authorized staff even if the customer closes the app.

### 5.4 Call/contact log

A communication event linked to the canonical booking. It should preserve:
- Booking ID/reference.
- Authenticated staff actor.
- Start/end timestamps or trusted event time.
- Outcome.
- Duration if measured reliably.
- Priority/escalation information when relevant.
- Notes limited to necessary operational information.
- Created timestamp and correlation/idempotency identifier where supported.

### 5.5 Verification record

Contains the required business confirmations, applicable checklist outcomes, verifying employee, verification time, and relevant notes. Missing or unknown data must not be silently interpreted as a successful confirmation.

### 5.6 Handover event

Records the successful transfer from Customer Care to the Team Lead, including actor, time, source status, destination status, and any required handover summary. A successful handover is confirmed by persisted backend state, not by a client-side toast alone.

---

## 6. Functional requirements

Priority labels: **P0** = release blocker; **P1** = important; **P2** = later enhancement.

### 6.1 Authentication and workspace shell

- **CC-AUTH-01 (P0):** Only authenticated, authorized Customer Care staff can open protected screens.
- **CC-AUTH-02 (P0):** Role and session are rechecked before protected operations.
- **CC-AUTH-03 (P1):** Show the signed-in staff identity and a secure sign-out action.
- **CC-AUTH-04 (P1):** On session expiry, show a clear message and prevent duplicate form submissions.

### 6.2 Dashboard and queue

- **CC-QUEUE-01 (P0):** Load dashboard metrics from backend data, not hard-coded or fabricated values.
- **CC-QUEUE-02 (P0):** Show new, contact-pending, verification-pending, verified/awaiting-handover, handed-over, and active-trip views where supported by the backend status contract.
- **CC-QUEUE-03 (P0):** Every queue item displays booking reference, submission time, intake source, priority, caller/patient summary, route, requested time, and current status where permitted.
- **CC-QUEUE-04 (P1):** Search by booking reference and supported customer/patient/contact/route fields.
- **CC-QUEUE-05 (P1):** Filters must combine predictably and have a clear reset action.
- **CC-QUEUE-06 (P0):** Empty, loading, stale, permission-denied, and recoverable-error states must be visible.
- **CC-QUEUE-07 (P0):** Priority is not derived from recency alone. Urgent cases must follow the approved operational escalation policy.
- **CC-QUEUE-08 (P1):** Preserve the queue/filter context when opening a booking and returning.

### 6.3 Response-time and prioritization

- **CC-SLA-01 (P0):** Calculate waiting time from persisted timestamps, not a local repeating timer.
- **CC-SLA-02 (P1):** Distinguish first contact attempt from successful contact; define which event a KPI measures.
- **CC-SLA-03 (P0):** Priority labels must show their source where available (customer-reported, staff-entered, or qualified clinical source).
- **CC-SLA-04 (P0):** Emergency escalation must be accessible without forcing completion of nonessential fields.
- **CC-SLA-05 (P1):** Do not imply that a priority badge constitutes a clinical assessment.

### 6.4 Booking details

- **CC-DETAIL-01 (P0):** Show canonical booking reference and current status from an authoritative backend response.
- **CC-DETAIL-02 (P0):** Clearly distinguish confirmed, unknown, not applicable, and unverified fields.
- **CC-DETAIL-03 (P1):** Show permitted lifecycle history, call history, verification summary, and handover metadata.
- **CC-DETAIL-04 (P0):** Missing fields must not be silently replaced with false, zero, empty-but-confirmed, or invented values.
- **CC-DETAIL-05 (P1):** Show stale-data indicators when a refresh fails or the current view may no longer be current.

### 6.5 Contact and call logging

- **CC-CALL-01 (P0):** Staff can record a call/contact attempt against the selected booking.
- **CC-CALL-02 (P0):** Supported outcomes include reached, no answer, busy/unavailable, wrong number, customer requests cancellation, details changed, escalation required, and reached-but-unverified, subject to backend enum contract.
- **CC-CALL-03 (P0):** Saving a call log does not automatically verify or hand over the booking.
- **CC-CALL-04 (P0):** Record actor and trustworthy event timestamps server-side wherever possible.
- **CC-CALL-05 (P1):** Allow a safe retry after a network failure; avoid duplicate call logs when the backend supports idempotency keys.
- **CC-CALL-06 (P0):** Notes must be operationally relevant, respectful, and limited to necessary personal/medical data.
- **CC-CALL-07 (P1):** Provide a visible call-history timeline.

### 6.6 Verification

The source Flutter module references four business confirmations and six safety handover checklist items. Preserve this business concept in React, but verify the exact labels and backend contract before implementation.

**Four business confirmations (target):**
1. Patient condition as reported has been reviewed/confirmed with the requester.
2. Relevant medical/transport support requirements have been reviewed.
3. Pickup and destination details have been confirmed.
4. Requested date/time and immediate-versus-scheduled intent have been confirmed.

**Six checklist items referenced by the existing model (target labels to verify):**
1. Patient condition.
2. Oxygen therapy.
3. Ventilator readiness.
4. Doctor designation/requirement.
5. Receiving bed secured, where applicable.
6. Route priority cleared, where applicable.

These are operational confirmations, not proof of clinical assessment or hospital acceptance. Each item should support confirmed, pending, not applicable, or unable-to-confirm states where the business process permits them. Do not mark a checklist item complete unless the underlying fact/action has actually been confirmed.

- **CC-VERIFY-01 (P0):** Validate required fields before submit and explain each missing requirement.
- **CC-VERIFY-02 (P0):** The backend independently validates all mandatory conditions and permitted status transitions.
- **CC-VERIFY-03 (P0):** Store verifier identity and verification time.
- **CC-VERIFY-04 (P0):** Do not verify a request when required details are unresolved.
- **CC-VERIFY-05 (P0):** If the patient's condition worsens, provide the approved escalation path rather than blocking on routine form completion.
- **CC-VERIFY-06 (P0):** On submit, confirm the canonical persisted status; do not trust a local optimistic status as final.
- **CC-VERIFY-07 (P1):** If relevant details change after verification, require re-verification or a defined amendment process.

### 6.7 Team Lead handover

- **CC-HANDOFF-01 (P0):** Only eligible verified bookings can be handed over.
- **CC-HANDOFF-02 (P0):** The handover payload contains the information authorized and required for operations: booking identity, confirmed route/timing, service type, applicable support requirements, verification summary, and relevant notes.
- **CC-HANDOFF-03 (P0):** Backend checks actor role, canonical current status, required data, and destination status.
- **CC-HANDOFF-04 (P0):** Confirm success by reloading canonical booking state and expecting the documented handover status.
- **CC-HANDOFF-05 (P0):** Retries must be safe and must not create duplicate bookings or duplicate handover events.
- **CC-HANDOFF-06 (P1):** Show a confirmation dialog summarizing the booking and action before handover.
- **CC-HANDOFF-07 (P1):** If already handed over, show current state and do not repeat the mutation unnecessarily.
- **CC-HANDOFF-08 (P1):** Show a clear recovery action when the backend rejects or cannot confirm the handover.

### 6.8 Downstream monitoring and active trips

- **CC-OPS-01 (P1):** Show quotation, customer decision, allocation, and trip stages only when supplied by an authorized backend contract.
- **CC-OPS-02 (P1):** Customer Care may provide updates but cannot author quotes or allocate resources without explicit permission.
- **CC-OPS-03 (P1):** Active-trip information and driver location must be sourced from authorized, current records.
- **CC-OPS-04 (P0):** Never tell a customer a vehicle is dispatched or en route unless the authoritative trip state supports that claim.
- **CC-OPS-05 (P1):** Show last-updated time for live or semi-live information.

### 6.9 Notifications and lifecycle history

- **CC-NOTIFY-01 (P1):** Load notifications from backend data.
- **CC-NOTIFY-02 (P1):** Mark-as-read actions must be authorized and retry-safe.
- **CC-HISTORY-01 (P1):** Display important lifecycle events in persisted chronological order.
- **CC-HISTORY-02 (P0):** Audit records must not be editable from the normal Customer Care UI.

### 6.10 Error, offline, and duplicate handling

- **CC-ERR-01 (P0):** Distinguish validation errors, permission errors, stale state, network errors, and server errors.
- **CC-ERR-02 (P0):** Do not show success until a mutation is confirmed by the backend.
- **CC-ERR-03 (P0):** Disable repeated submission while a request is in progress, while still supporting safe retry after a confirmed failure.
- **CC-ERR-04 (P0):** If status changed concurrently, refresh the booking and explain the conflict.
- **CC-ERR-05 (P1):** Realtime events are hints to refresh; correctness must not depend on never missing an event.

---

## 7. Status model and transition rules

The supplied client references statuses such as `NEW`, `CUSTOMER_CARE_CONTACT_PENDING`, `CUSTOMER_CARE_CONTACTED`, `VERIFICATION_PENDING`, `VERIFIED`, `SENT_TO_TEAM_LEAD`, `ALLOCATION_PENDING`, `QUOTATION_SENT`, `CUSTOMER_ACCEPTED`, and `ASSIGNED`/`DRIVER_ASSIGNED`.

**These values are reference evidence, not a guaranteed complete production enum.** Inspect the deployed schema and RPC implementations and define one canonical status contract before building the React UI.

Recommended high-level transition policy:

| Current business state | Action | Expected next state | Rule |
|---|---|---|---|
| New / contact pending | Record contact attempt | Contacted or remains pending according to outcome | Call log alone does not imply verification |
| Contacted / verification pending | Submit verification | Verified | All mandatory server-side conditions pass |
| Verified | Send to Team Lead | Sent to Team Lead | Canonical current status must be eligible |
| Sent to Team Lead | Team Lead prepares quotation | Quotation sent | Team Lead owns the operation |
| Quotation sent | Customer accepts | Customer accepted | Customer decision must be recorded by customer workflow |
| Customer accepted | Allocate resources | Assigned / allocation state | Team Lead/dispatch owns this operation |
| Any eligible state | Cancel / resolve | Supported terminal or resolution state | Authorized cancellation policy applies |

Do not invent status transitions in the React client. Map internal backend states to clear labels using an explicit, reviewed mapping. Unknown statuses must display a safe fallback and should not enable workflow actions.

---

## 8. React implementation requirements

### Recommended stack

- React with TypeScript.
- Vite for development/build tooling.
- React Router for routes and nested layouts.
- Supabase JavaScript client for authentication and backend access.
- TanStack Query (recommended) for server-state caching, invalidation, and retries.
- React Hook Form + Zod (recommended) for complex forms and validation.
- A consistent accessible component system (existing project choice preferred; otherwise choose one deliberately).
- Vitest + React Testing Library for component/unit tests.
- Playwright for end-to-end workflow tests.

If the existing repository is JavaScript-only, the same architecture can be implemented in JavaScript; TypeScript is the recommended option for preventing mistakes in status and payload contracts.

### Suggested folder structure

```text
src/
  app/
    App.tsx
    router.tsx
    providers.tsx
    auth/
      AuthProvider.tsx
      RequireAuth.tsx
      RequireRole.tsx
  components/
    layout/
      CustomerCareLayout.tsx
      Sidebar.tsx
      Topbar.tsx
    feedback/
      LoadingState.tsx
      EmptyState.tsx
      ErrorState.tsx
      StaleDataBanner.tsx
    data-display/
      StatusBadge.tsx
      PriorityBadge.tsx
      BookingTable.tsx
  features/
    customer-care/
      api/
        customerCareApi.ts
        customerCareQueries.ts
      components/
        BookingFilters.tsx
        BookingSummaryCard.tsx
        CallOutcomeForm.tsx
        VerificationChecklist.tsx
        HandoverConfirmDialog.tsx
        LifecycleTimeline.tsx
      hooks/
        useCustomerCareDashboard.ts
        useCustomerCareBookings.ts
        useBookingDetails.ts
        useSaveCallLog.ts
        useVerifyBooking.ts
        useHandoverBooking.ts
      pages/
        DashboardPage.tsx
        IntakeQueuePage.tsx
        BookingDetailsPage.tsx
        VerificationPage.tsx
        VerifiedBookingsPage.tsx
        HandoverMonitorPage.tsx
        ActiveTripsPage.tsx
        NotificationsPage.tsx
        NotFoundPage.tsx
      domain/
        bookingStatus.ts
        callOutcomes.ts
        verificationRules.ts
        types.ts
  lib/
    supabaseClient.ts
    errors.ts
    logger.ts
  styles/
    tokens.css
    global.css
  tests/
```

This is a target layout, not a claim that these files already exist. Reuse existing app conventions where possible.

---

## 9. Non-functional requirements

### Security and privacy
- Apply Supabase RLS to all relevant tables and enforce authorization in RPCs.
- Never expose service-role keys in browser code.
- Do not store access tokens, patient medical data, or secrets in localStorage without a reviewed security design.
- Avoid logging phone numbers, detailed clinical notes, access tokens, or full request payloads to browser console/analytics.
- Use HTTPS in deployed environments.
- Limit patient information to the minimum needed for the employee's task.
- Audit privileged operations and important state changes.

### Reliability
- Use server-authoritative state.
- Make important mutations idempotent where supported.
- Refresh canonical data after successful state changes.
- Treat realtime as a refresh signal, not a source of truth.
- Preserve form input on recoverable errors where safe.
- Never silently fall back to mock data in production.

### Accessibility and usability
- Keyboard navigable forms, tables, menus, and dialogs.
- Visible focus indicators and labels.
- Status and priority not conveyed by color alone.
- Responsive layout for desktop and tablet.
- Clear text for loading, empty, conflict, permission, and error states.
- Large actionable controls for time-sensitive operations.

### Performance
- Paginate large queues.
- Debounce search.
- Avoid refetching the entire dashboard on every keystroke.
- Invalidate only affected query keys after a mutation.
- Cancel or ignore stale requests when switching booking records.

---

## 10. Success metrics

Set targets after measuring a baseline. Recommended measures:
- Median and 90th-percentile time to first contact attempt.
- Median and 90th-percentile verification time.
- Contact success rate.
- Count and age of pending verification cases.
- Time from verification to Team Lead handover.
- Failed and retried handovers.
- Duplicate call-log/handover incidence.
- Percentage of records with required information complete.
- Workflow error rate by category.
- Accessibility and end-to-end test pass rate.

Metrics must be based on persisted events with clearly defined timestamps. First attempt and successful contact must not be conflated.

---

## 11. Dependencies and open decisions

Before production, confirm:
1. The canonical deployed booking status enum and permitted transitions.
2. The exact RPC signatures, return types, and error codes.
3. Which call outcomes are supported by the backend.
4. Whether the six checklist fields are required for every transport category or conditional.
5. The authoritative source and confirmation policy for receiving-bed and route-priority items.
6. The role/permission model for agents and supervisors.
7. Whether direct telephone intake is already implemented and how it avoids duplicate canonical bookings.
8. The policy for abandoned drafts and follow-up.
9. Whether active-trip location is available to Customer Care and at what freshness/permission level.
10. The service-level target and its definition (first attempt vs successful contact).
11. The final UI library, design tokens, and localization requirements.
12. The deployment environment and production API configuration.

---

## 12. Release acceptance criteria

The React Customer Care module is not ready for release until:
- An unauthorized user cannot access protected data or invoke protected actions.
- Queue counts and rows come from real backend records.
- Call logging persists correctly and does not change booking status implicitly.
- Incomplete verification is rejected by both UI and backend.
- Successful verification is confirmed from canonical persisted state.
- Only eligible verified bookings can be handed over.
- A failed/retried handover does not create duplicates.
- Concurrent status changes are handled with refresh and a clear message.
- Cancellation, no-answer, and escalation paths are tested.
- No false claims are displayed about quotation, assignment, dispatch, or hospital acceptance.
- Loading, empty, stale, offline, permission, and error states are tested.
- Core flows pass automated and manual acceptance testing.
