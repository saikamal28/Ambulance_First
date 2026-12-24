# Ambulance First — Customer Care Module: React Architecture

**Version:** 1.0  
**Target:** React + TypeScript + Vite web module  
**Backend:** Existing Supabase project; validate deployed schema and contracts  
**Status:** Target architecture, not a completed code conversion

---

## 1. Architecture summary

The supplied Ambulance First archive contains a Flutter/Dart implementation and Customer Care documentation. This document defines how to implement the Customer Care workspace in React. It does not assert that the existing Flutter files have been converted.

The React module must reuse the shared Supabase backend and the canonical booking lifecycle. It must not create a second source of truth for bookings, verification, handover, quotation, or trip status.

### Architectural principles

1. **Canonical state lives on the server.** React state is a view/cache, not the authority for booking status.
2. **Backend-enforced permissions.** Route guards improve UX; RLS and RPC authorization protect data.
3. **One booking identity.** Customer Care, Team Lead, and Driver modules operate on the same canonical booking.
4. **Explicit workflow transitions.** Verification and handover are server-validated mutations.
5. **Retry safety.** Important mutations are idempotent where possible; timeout outcomes are reconciled before retry.
6. **No fabricated data.** Production UI must not fall back to mock rows or invented ETA, fare, allocation, hospital acceptance, or trip status.
7. **Traceability.** Call attempts, verification, handover, and important status changes have a persisted audit trail.
8. **Progressive enhancement.** Realtime can improve freshness, but refetching the canonical state recovers from missed events.

---

## 2. System context

```mermaid
flowchart LR
  Staff[Customer Care agent] --> Web[React Customer Care Web]
  Web --> Auth[Supabase Auth / session]
  Web --> API[Supabase JS client]
  API --> RPC[Authorized RPCs / PostgREST]
  RPC --> DB[(Postgres canonical bookings and related records)]
  DB --> Audit[Status history / audit events]
  DB <--> TL[Team Lead module]
  DB <--> Driver[Driver / dispatch workflows]
  DB <--> Customer[Customer module]
  API <-->|Optional change notifications| RT[Supabase Realtime]
```

The diagram is the target integration model. Confirm actual deployed tables, functions, permissions, and data flows before implementation.

### Module boundaries

- **Customer Care:** intake monitoring, contact logging, verification, handover initiation, authorized downstream visibility.
- **Team Lead:** quotation and resource coordination.
- **Customer:** request submission, quotation decision, customer-side cancellation and booking views.
- **Driver/dispatch:** assignment and trip execution/status.
- **Admin:** staff provisioning, fleet/configuration, and privileged administration.
- **Supabase:** shared persistence, identity, policy enforcement, and server-controlled transitions.

---

## 3. Recommended frontend stack

| Concern | Recommendation | Notes |
|---|---|---|
| UI | React + TypeScript | Use JavaScript if repository constraints require it, but TypeScript is preferred for workflow contracts. |
| Tooling | Vite | Fast local development and production build. |
| Routing | React Router | Nested layouts, route guards, deep links. |
| Backend client | `@supabase/supabase-js` | Use the public anon/publishable key in browser; never expose service-role credentials. |
| Server state | TanStack Query | Cache, refetch, invalidation, stale-state management. |
| Forms | React Hook Form + Zod | Recommended for call/verification forms and typed validation. |
| UI components | Existing project system, or a deliberately selected accessible library | Avoid mixing multiple design systems. |
| Unit/component tests | Vitest + React Testing Library | Test behavior and state transitions. |
| E2E | Playwright | Test complete queue → call → verify → handover flows. |
| Styling | CSS modules, Tailwind, or existing conventions | Choose one primary approach and define tokens. |

These are recommendations. If the existing React repository already has a standard stack, follow it unless there is a clear technical reason to change.

---

## 4. React application layering

```mermaid
flowchart TB
  Pages[Route pages] --> Components[Reusable UI components]
  Pages --> Hooks[Feature hooks / use cases]
  Hooks --> Queries[Query and mutation layer]
  Queries --> Repo[Customer Care API repository]
  Repo --> Supabase[Supabase client]
  Supabase --> Backend[RPC / PostgREST / Postgres]
  Domain[Types, status mapping, validation rules] --> Hooks
  Domain --> Repo
```

### Layer responsibilities

**Pages**
- Compose screen layout.
- Read route parameters.
- Coordinate user actions.
- Render loading, empty, stale, permission, and error states.
- Do not embed raw SQL/RPC details throughout JSX.

**Components**
- Reusable status badges, filters, tables, checklists, timelines, and dialogs.
- Receive typed props.
- Do not directly mutate canonical booking status.

**Feature hooks/use cases**
- `useCustomerCareDashboard`
- `useCustomerCareBookings`
- `useBookingDetails`
- `useSaveCallLog`
- `useVerifyBooking`
- `useHandoverBooking`
- `useCustomerCareNotifications`
- `useActiveTrips`

Hooks coordinate queries and mutations. They must not replace backend authorization.

**Repository/API layer**
- Centralizes RPC names and arguments.
- Maps responses into typed domain models.
- Normalizes errors.
- Refreshes canonical data after mutations.
- Avoids duplicating booking lifecycle rules in each screen.

**Domain layer**
- Defines booking/status/call-outcome/verification types.
- Maps known internal statuses to display labels.
- Defines client-side validation for usability.
- Treats unknown backend values safely.
- Client validation is not the security boundary.

---

## 5. Suggested project structure

```text
customer-care-web/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  .env.example
  src/
    main.tsx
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
        PermissionDenied.tsx
      booking/
        StatusBadge.tsx
        PriorityBadge.tsx
        BookingSummary.tsx
        BookingTable.tsx
        LifecycleTimeline.tsx
    features/
      customer-care/
        api/
          customerCareApi.ts
          customerCareQueries.ts
          queryKeys.ts
        domain/
          types.ts
          statusMapping.ts
          callOutcomes.ts
          verificationRules.ts
        hooks/
          useDashboard.ts
          useBookings.ts
          useBookingDetails.ts
          useCallLogs.ts
          useVerifyBooking.ts
          useHandoverBooking.ts
          useNotifications.ts
          useActiveTrips.ts
        components/
          BookingFilters.tsx
          CallOutcomeForm.tsx
          VerificationChecklist.tsx
          HandoverReview.tsx
          HandoverConfirmDialog.tsx
        pages/
          DashboardPage.tsx
          IntakeQueuePage.tsx
          ContactPendingPage.tsx
          VerificationPendingPage.tsx
          BookingDetailsPage.tsx
          VerificationPage.tsx
          VerifiedBookingsPage.tsx
          HandoverMonitorPage.tsx
          ActiveTripsPage.tsx
          ResolvedBookingsPage.tsx
          NotificationsPage.tsx
          NotFoundPage.tsx
    lib/
      supabaseClient.ts
      errors.ts
      safeLogger.ts
    styles/
      tokens.css
      global.css
    test/
      setup.ts
```

This structure is a starting point. Do not create duplicate layers or files if the current React repository already has an equivalent structure.

---

## 6. Supabase client and environment

Example `.env.example`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Create one browser client in `src/lib/supabaseClient.ts`. Read environment variables from `import.meta.env`. Fail fast with a clear configuration error when required variables are missing.

Security rules:
- Never place `service_role` keys or other secrets in `VITE_*` variables.
- Do not hard-code production credentials in source control.
- Restrict production origins and configure auth redirects.
- Treat all browser inputs as untrusted.
- Enforce RLS and RPC permissions in Supabase.
- Avoid putting patient medical details in URLs, browser logs, analytics, or error telemetry.

---

## 7. API and repository contract

The supplied Customer Care repository references these RPC names. They are **client-side references that require deployment verification**; the archive alone does not prove that each function exists, has the expected signature, or is granted to the correct role.

| RPC reference | Target React use | Required behavior |
|---|---|---|
| `get_customer_care_dashboard` | Dashboard query | Return documented, role-scoped KPI values. |
| `get_customer_care_bookings` | Queue query | Return permitted booking fields and canonical status. |
| `get_customer_care_notifications` | Notifications query | Return role/actor-scoped notifications. |
| `get_customer_care_active_trips` | Active-trip query | Return authorized trip information and freshness metadata. |
| `get_customer_care_booking_details` | Booking detail query | Return a documented detail shape; do not assume status is canonical if omitted. |
| `get_customer_care_booking_history` | Timeline query | Return persisted ordered events. |
| `get_customer_care_call_logs` | Call history query | Return permitted call-log fields. |
| `save_customer_care_call_log` | Call-log mutation | Validate actor, outcome, timestamps, booking eligibility, and retry safety. |
| `verify_customer_care_booking` | Verification mutation | Validate required checks, role, current status, and audit metadata. |
| `send_customer_care_to_team_lead` | Handover mutation | Validate canonical verified state, required handover data, role, and idempotency. |
| `mark_customer_care_notification_read` | Notification mutation | Enforce permission and safe repeat behavior. |

### Repository API (suggested)

```ts
export interface CustomerCareApi {
  getDashboard(): Promise<CustomerCareDashboard>;
  getBookings(filters: BookingFilters): Promise<BookingPage>;
  getBookingDetails(bookingId: string): Promise<CustomerCareBooking>;
  getCallLogs(bookingId: string): Promise<CallLog[]>;
  saveCallLog(input: SaveCallLogInput): Promise<CallLog>;
  verifyBooking(input: VerifyBookingInput): Promise<MutationResult>;
  handoverToTeamLead(input: HandoverInput): Promise<MutationResult>;
  getActiveTrips(filters?: ActiveTripFilters): Promise<ActiveTrip[]>;
  getNotifications(): Promise<Notification[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  getBookingHistory(bookingId: string): Promise<BookingHistoryEvent[]>;
}
```

This interface is illustrative; align types and method signatures with the actual backend contracts.

### Error normalization

Normalize known backend errors into categories:
- `UNAUTHENTICATED`
- `FORBIDDEN`
- `VALIDATION_FAILED`
- `INVALID_STATE_TRANSITION`
- `NOT_FOUND`
- `CONFLICT`
- `RATE_LIMITED`
- `NETWORK_ERROR`
- `SERVER_ERROR`
- `UNKNOWN`

Display useful messages without leaking SQL, stack traces, sensitive payloads, or internal secrets.

---

## 8. Data models and status mapping

Use typed models for:
- `CustomerCareBooking`
- `BookingFilters`
- `BookingPage`
- `CustomerCareDashboard`
- `CallLog`
- `SaveCallLogInput`
- `VerificationChecklist`
- `VerifyBookingInput`
- `HandoverInput`
- `BookingHistoryEvent`
- `CustomerCareNotification`
- `ActiveTrip`

Important mapping rules:
1. Preserve `null`/unknown separately from `false`, zero, or empty string.
2. Do not infer canonical status from a screen label.
3. Keep internal status values separate from customer-friendly display labels.
4. Unknown statuses render as “Status requires review” (or equivalent safe fallback) and do not enable mutations.
5. Treat a booking reference as a display identifier, not an authorization token.
6. Include the booking ID and expected/current status in mutation context so stale UI actions can be detected.
7. Do not assume details RPC and list RPC return identical shapes.

The source project documented a previous mismatch where a details response did not reliably expose canonical `bookings.status`. The React module should resolve the status from the documented authoritative contract and verify post-mutation state from canonical booking data.

---

## 9. Query and mutation lifecycle

### 9.1 Query keys

Use stable query keys, for example:
- `['cc', 'dashboard']`
- `['cc', 'bookings', filters]`
- `['cc', 'booking', bookingId]`
- `['cc', 'calls', bookingId]`
- `['cc', 'history', bookingId]`
- `['cc', 'handover-monitor', filters]`
- `['cc', 'active-trips', filters]`
- `['cc', 'notifications']`

After saving a call log, invalidate the relevant call-history and booking-detail queries. After verification or handover, invalidate the booking detail, affected queues, dashboard counts, and history as appropriate.

### 9.2 Verification mutation

Recommended sequence:
1. Validate the form for immediate user feedback.
2. Disable duplicate submit while pending.
3. Send a typed payload to the authorized RPC.
4. Treat server validation and state as authoritative.
5. Refetch canonical booking status and relevant queue data.
6. Show success only when the persisted state matches the expected verified state.
7. If timeout leaves outcome uncertain, refetch before offering retry.

### 9.3 Handover mutation

Recommended sequence:
1. Confirm the booking is currently eligible using fresh data.
2. Show a handover summary.
3. Submit to `send_customer_care_to_team_lead`.
4. Let the backend validate role, current canonical state, required information, and duplicate/idempotency conditions.
5. Refetch the canonical booking.
6. Show success only if the backend confirms the expected handover state.
7. If already handed over, show the existing state rather than issuing a second handover.
8. On conflict, refresh and explain the current status.

### 9.4 No optimistic workflow status

Do not optimistically change a booking to `VERIFIED` or `SENT_TO_TEAM_LEAD` before server confirmation. Optimistic updates may be used for noncritical cosmetic behavior only when they cannot misrepresent the actual operational state.

---

## 10. Realtime and freshness

The Flutter reference subscribes to some booking status changes and refreshes its queue. In React:
- Subscribe only to the minimum tables/events required and authorized.
- Scope subscriptions appropriately.
- Debounce bursty updates.
- Invalidate/refetch queries when a relevant event arrives.
- Unsubscribe when the workspace/session is disposed.
- Recover from missed events by fetching canonical state on focus, manual refresh, and after mutations.
- Display the last successful update time for active trip/telemetry data.
- Do not label stale coordinates or delayed statuses as live.

Do not assume that a subscription filtering only `NEW` and `VERIFIED` covers all relevant transitions. Confirm the exact deployed realtime behavior and test handover, cancellation, and assignment transitions.

---

## 11. Security and privacy

### Authentication
- Resolve session state before rendering protected routes.
- Require the Customer Care role for the workspace.
- Revalidate session/role on protected mutations.
- Handle sign-out and session expiry without leaving actionable stale forms.

### Database access
- Use RLS for every protected table.
- Verify `EXECUTE` grants and actor checks for every RPC.
- Prevent role escalation through client-editable profile fields.
- Limit query return fields to the minimum needed.
- Avoid broad direct table access if a controlled RPC is the intended boundary.

### Data minimization
- Do not place phone numbers, patient details, or medical notes in query strings.
- Redact logs and telemetry.
- Avoid persisting sensitive form data in browser storage unless a reviewed requirement justifies it.
- Apply retention policy to call logs and medical/operational records.
- Ensure notifications do not reveal protected patient information unnecessarily.

### Audit
Important actions should record authenticated actor, server-side time, booking ID, previous/new state, action result, and correlation/idempotency key where supported. Audit records should be append-only or otherwise protected from normal user edits.

---

## 12. Failure and concurrency handling

| Scenario | Required behavior |
|---|---|
| Network failure before request | Show recoverable error; preserve safe form data. |
| Timeout after mutation request | Outcome is unknown; refetch canonical state before retry. |
| Backend rejects verification | Display unresolved conditions or invalid-state reason. |
| Booking changed by another staff member | Refetch; show conflict and current status; do not overwrite silently. |
| Handover already completed | Show existing handover state; do not duplicate. |
| Session expired | Block write; re-authenticate. |
| Permission denied | Show safe access message; do not retry automatically. |
| Realtime disconnect | Show stale/freshness warning if relevant; support manual refresh. |
| Details RPC lacks status | Use canonical status contract; do not infer from a display field. |
| Unknown status value | Read-only safe fallback; report telemetry without sensitive details. |

---

## 13. Accessibility and responsive design

- Semantic headings, landmarks, table captions, form labels, and button names.
- Keyboard-operable menus, dialogs, tables, and filters.
- Focus trapping and focus return in dialogs.
- Announce mutation results/errors with an accessible live region.
- Do not communicate status only by color.
- Ensure usable layout at tablet and desktop widths.
- Provide table alternatives or responsive cards on narrow viewports.
- Respect reduced-motion preferences.
- Maintain visible focus and adequate contrast.

---

## 14. Testing strategy

### Unit tests
- Status mapping for known and unknown statuses.
- Call outcome validation.
- Verification form rules.
- Query-key construction and error normalization.
- Formatting of elapsed time from server timestamps.

### Component tests
- Dashboard loading/empty/error states.
- Filter combinations and reset.
- Call log form validation.
- Verification checklist missing-item behavior.
- Handover confirmation and pending-submit lock.
- Accessible dialog behavior.
- Unknown-status safe fallback.

### Integration tests
- Repository request arguments and response mapping.
- RPC errors mapped to actionable UI messages.
- Query invalidation after call log, verification, and handover.
- Session and role guard behavior.
- Concurrent status change refresh.

### End-to-end tests (Playwright)
1. Authorized staff signs in and opens the intake queue.
2. Staff records a no-answer call; booking remains unverified.
3. Staff completes verification and backend persists `VERIFIED`.
4. Staff hands over and backend persists `SENT_TO_TEAM_LEAD`.
5. Duplicate click/retry does not create duplicate booking/handover events.
6. A stale/ineligible booking cannot be handed over.
7. Unauthorized role cannot load protected records or invoke mutations.
8. Cancellation and escalation routes behave according to policy.
9. Network/server errors do not show false success.
10. Refreshing a deep route preserves the correct screen and access control.

Use a test Supabase project or controlled fixtures. Never run destructive tests against production data.

---

## 15. Deployment

- Build with the configured Vite production command.
- Set `VITE_SUPABASE_URL` and the public anon/publishable key in the deployment environment.
- Configure SPA fallback/rewrite so nested React Router paths work after refresh.
- Configure Supabase Auth redirect URLs for the deployed domain.
- Use HTTPS.
- Keep service-role credentials exclusively in trusted server environments.
- Confirm RLS, RPC grants, CORS, allowed origins, and production error reporting.
- Run smoke tests for login, queue, booking details, call log, verification, handover, and sign-out after deployment.

---

## 16. Implementation checklist

### Phase A — Backend contract verification
- [ ] Inspect canonical booking table and status enum.
- [ ] Inspect RPC signatures and deployed versions.
- [ ] Verify role checks, RLS, grants, and returned fields.
- [ ] Confirm call outcome enum and checklist semantics.
- [ ] Confirm idempotency/concurrency handling.
- [ ] Confirm policy for direct phone intake and abandoned drafts.

### Phase B — React foundation
- [ ] Create Vite React project and TypeScript configuration.
- [ ] Add Supabase client and environment validation.
- [ ] Add auth provider and role guards.
- [ ] Add app shell and routes.
- [ ] Add error boundary and common loading/empty/error components.

### Phase C — Core workflows
- [ ] Implement dashboard and queues.
- [ ] Implement booking details and history.
- [ ] Implement call log creation and history.
- [ ] Implement verification console.
- [ ] Implement verified queue and handover review/result.
- [ ] Implement active trips and notifications if backend contracts are confirmed.

### Phase D — Quality and release
- [ ] Add unit/component/integration/E2E tests.
- [ ] Verify responsive and keyboard accessibility.
- [ ] Verify no mock fallback in production.
- [ ] Verify no sensitive data in logs or URLs.
- [ ] Verify failure, retry, concurrency, and stale-state behavior.
- [ ] Deploy and run smoke tests.

## 17. Final architecture decision

**Use React + TypeScript + Vite for the Customer Care frontend, Supabase JS for integration, and the existing canonical Supabase backend for persistence and authorization.** Do not translate Flutter widgets one-to-one. Rebuild the presentation layer as React pages/components while preserving the business workflow and validating every backend contract before depending on it.
