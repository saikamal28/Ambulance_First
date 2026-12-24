# Ambulance First — Driver Module: Included Screens (Flutter + Dart)

**Purpose:** Proposed complete screen inventory for the Driver Flutter module. Screen names and widgets below are target specifications, aligned to the supplied Flutter/Dart source. Reuse existing screens where possible and verify backend contracts before implementation.

## Flutter implementation mapping

Existing source files identified in the supplied archive:
- `lib/roles/driver/screens/driver_app.dart` — driver entry, session/role validation and data bootstrap.
- `lib/features/driver/presentation/screens/driver_dashboard_screen.dart` — dashboard and duty/readiness overview.
- `lib/features/driver/presentation/screens/driver_assignments_screen.dart` — pending/active assignments.
- `lib/features/driver/presentation/screens/driver_active_trip_screen.dart` — trip progress, navigation and telemetry.
- `lib/features/driver/presentation/screens/driver_trip_history_screen.dart` — completed/cancelled history.
- `lib/features/driver/presentation/screens/driver_profile_screen.dart` — profile.
- `lib/features/driver/presentation/widgets/driver_duty_switcher.dart` — duty-state control.
- `lib/core/services/driver_location_service.dart` and `driver_navigation_service.dart` — location/navigation services.
- `lib/core/models/driver_models.dart` — driver-facing models.

The inventory includes current screens and proposed supporting screens, dialogs, sheets, and states. Implement them as Dart classes extending `StatelessWidget`/`StatefulWidget` or the project's established state-management convention. Do not duplicate existing screens just to match these descriptive names.

## Screen conventions
- **Page:** full screen/navigation/screen.
- **Dialog/Sheet:** modal or side panel.
- **Conditional:** shown only when the relevant state/permission exists.
- Every protected screen requires a valid session and trusted `DRIVER` role. RLS/RPC authorization remains the security boundary.
- Shared states for every data screen: initial loading, refreshing, empty, stale, error, session expired, and permission denied where applicable.
- Do not display mock bookings, invented coordinates, fake ETA, or fabricated SOS success.

## 1. Access and application shell

### DR-S01 — Staff sign-in / session restore
**Navigation:** `DriverApp` sign-in/session entry  
**Purpose:** Authenticate staff and restore session.  
**Elements:** Email/username as supported by existing auth, password, submit, loading, invalid-credential feedback, session recovery if policy supports it.  
**Rules:** No public self-registration or self-assigned roles; do not disclose whether an account exists. Redirect only after trusted role resolution.

### DR-S02 — Access denied
**Navigation:** `AccessDeniedScreen`  
**Purpose:** Safely handle a non-driver account or missing driver profile.  
**Elements:** Plain-language message, permitted return screen/navigation, sign-out, support guidance.  
**Rules:** Do not expose protected booking or profile data.

### DR-S03 — Driver application shell
**Screen/navigation prefix:** `/driver/*`  
**Purpose:** Shared layout for protected driver screens.  
**Elements:** Responsive navigation, driver identity, duty badge, active assignment indicator, location-sharing indicator, refresh/freshness indicator, notification/contact entry where supported, sign-out.  
**Rules:** Navigation visibility is not authorization. If session expires, stop protected mutations and location publishing.

### DR-S04 — Location and operational readiness gate
**Navigation:** `/driver/readiness`  
**Purpose:** Resolve GPS permission/service readiness before operational actions when required by policy.  
**Elements:** Permission state, location-services state, current fix accuracy/time, retry, device-settings guidance, network/publish state.  
**States:** Checking, ready, permission denied, permanently denied, location services disabled, fix timeout, network unavailable, backend publish failure.  
**Rules:** Do not fabricate a location or claim that publishing succeeded when it did not. Web background limitations must be explicit.

## 2. Dashboard and duty

### DR-S05 — Driver dashboard
**Navigation:** `/driver/dashboard`  
**Purpose:** Operational home page.  
**Elements:** Current duty status, assigned ambulance/primary pairing, location readiness and freshness, active trip summary, incoming assignments count, next permitted action, recent trip summary, equipment/medicine readiness summary, quick contact/SOS entry if supported.  
**Rules:** All counts and statuses come from backend data; no mock fallback. Hide operational actions when readiness or authorization requirements are unmet.

### DR-S06 — Duty status control
**Navigation:** `/driver/duty` or dashboard section  
**Purpose:** View/change duty status.  
**Elements:** Current status, allowed status options, reason if required, confirmation, pending/error/success states.  
**Rules:** Values must match the deployed enum. Backend rejects off-duty/leave if an active trip or other policy condition prevents it. Do not treat `AVAILABLE` and `ON_DUTY` as equivalent without a confirmed rule.

### DR-S07 — Readiness checklist
**Navigation:** `/driver/readiness-checklist`  
**Purpose:** Review pre-shift and vehicle readiness requirements where the business requires them.  
**Elements:** Required checks, result, notes, time, submit/continue.  
**Rules:** Only include approved checks and fields; do not invent a regulatory checklist. Failed mandatory checks must be visible to authorized operations.

## 3. Assignment queue and detail

### DR-S08 — Assignment inbox
**Navigation:** `/driver/assignments`  
**Purpose:** List assignments associated with the authenticated driver.  
**Elements:** Assigned/pending filter, search, booking reference, service category, pickup/destination summary, assignment age, required next action, refresh.  
**States:** Loading, empty, stale, failed fetch, assignment changed elsewhere.  
**Rules:** Only authorized driver assignments; no global bookings list.

### DR-S09 — Assignment detail
**Navigation:** `/driver/assignments/:assignmentId` or `/driver/bookings/:bookingId`  
**Purpose:** Review the job before responding.  
**Elements:** Booking reference, patient/transport information permitted for driver, pickup and destination, requested time, service type, vehicle, required equipment/medical crew, instructions, assignment state, accept and decline actions.  
**Rules:** Use canonical IDs; show only fields needed for operations. Acceptance only when assignment is still valid and driver is eligible.

### DR-S10 — Accept assignment confirmation
**Type:** Dialog  
**Purpose:** Confirm that the driver intends to take responsibility for the assignment.  
**Elements:** Booking summary, confirm/cancel, pending state.  
**Rules:** Submit through the approved backend operation; disable repeat submission; show success only after server confirmation.

### DR-S11 — Decline assignment and reason
**Type:** Dialog/page  
**Navigation:** `/driver/assignments/:assignmentId/decline` (optional)  
**Purpose:** Record a decline and initiate authorized reassignment.  
**Elements:** Approved decline reasons, optional note if policy permits, confirm/cancel.  
**Rules:** Do not cancel the customer's canonical booking. Do not claim reassignment succeeded unless the backend confirms it.

### DR-S12 — Assignment action result
**Type:** Conditional result page/dialog  
**Purpose:** Explain success, conflict, or uncertain outcome.  
**Elements:** Result message, refresh/reconcile, return to assignment list.  
**Rules:** On timeout, re-fetch canonical state before retrying.

## 4. Active trip and navigation

### DR-S13 — Active trip workspace
**Navigation:** `/driver/trips/:bookingId`  
**Purpose:** Single workspace for the active assignment and trip.  
**Elements:** Booking summary, current trip stage, next valid action, pickup/destination cards, vehicle and authorized contact details, requirements, location telemetry, screen/navigation/map area, SOS/contact actions, timeline.  
**Rules:** Render the action based on persisted server state; never permit arbitrary status selection.

### DR-S14 — Pickup leg navigation
**Type:** Active-trip section or external map handoff  
**Purpose:** Navigate from current location to pickup.  
**Elements:** Pickup address/coordinates, open navigation, current location freshness, retry if origin unavailable.  
**Rules:** Only available at allowed pre-pickup stages; validate coordinates; no silent origin substitution.

### DR-S15 — Patient pickup confirmation
**Type:** Dialog  
**Purpose:** Explicitly record that the patient has been collected.  
**Elements:** Pickup confirmation, optional approved note, confirm/cancel.  
**Rules:** GPS proximity alone is not pickup confirmation. Backend validates the current stage and assigned driver.

### DR-S16 — Patient-onboard confirmation
**Type:** Conditional dialog/section  
**Purpose:** Record required patient-onboard acknowledgement.  
**Elements:** Confirmation and relevant safety prompt if approved.  
**Rules:** Do not invent clinical or legal attestation language; use approved operational policy. Prevent transition to transit if this confirmation is mandatory and absent.

### DR-S17 — Destination transit/navigation
**Type:** Active-trip section or external map handoff  
**Purpose:** Navigate from current location to destination after pickup.  
**Elements:** Destination details, navigation action, live location freshness, screen/navigation/ETA if supported.  
**Rules:** Use destination coordinates; distinguish initial estimate from live ETA; hide unsupported values.

### DR-S18 — Arrival confirmation
**Type:** Dialog  
**Purpose:** Explicitly record arrival at the destination.  
**Elements:** Destination summary, confirm/cancel.  
**Rules:** Backend validates the current state; arrival alone must not silently complete the service.

### DR-S19 — Handover and service completion
**Navigation:** `/driver/trips/:bookingId/complete` or active-trip panel  
**Purpose:** Complete the transport after required handover steps.  
**Elements:** Completion checklist/confirmation only where approved, final note if allowed, confirm/cancel.  
**Rules:** The completion operation must be retry-safe, persist final state/history, and release the active assignment/resource relationships atomically where supported.

### DR-S20 — Trip timeline
**Navigation:** `/driver/trips/:bookingId/timeline` or active-trip tab  
**Purpose:** Show persisted trip milestones.  
**Elements:** Timestamped assignment and trip events, actor if permitted, current state, stale/refresh state.  
**Rules:** Timeline is read-only for the driver unless an explicit workflow action exists.

### DR-S21 — Navigation unavailable / coordinate error
**Type:** Conditional dialog/panel  
**Purpose:** Explain missing/invalid origin or destination and screen/navigation-provider failures.  
**Elements:** Safe error, retry, permitted address review/contact path.  
**Rules:** Never create a misleading screen/navigation using placeholder coordinates.

## 5. GPS, map, and telemetry

### DR-S22 — Live location status
**Navigation:** `/driver/location` or dashboard panel  
**Purpose:** Show location permission, last fix, last successful publish, accuracy, and tracking state.  
**Elements:** Current coordinate only where appropriate, freshness label, retry, settings guidance.  
**Rules:** Stale is not live; distinguish device GPS from backend publishing.

### DR-S23 — Live map viewport
**Type:** Active-trip/dashboard widget  
**Purpose:** Show the driver's position and screen/navigation when map data is available.  
**Elements:** Current location, pickup/destination markers, screen/navigation line if provided, last-update time, legend.  
**Rules:** Respect location privacy and role permissions. Avoid showing a stale marker as current.

### DR-S24 — Telemetry details
**Type:** Conditional panel  
**Purpose:** Explain GPS/network freshness and screen/navigation telemetry.  
**Elements:** Accuracy, last ping, speed/heading only if supported, publish/network status, estimated remaining time only if calculated from a valid source.  
**Rules:** Do not show fake speed, ETA, or network state.

### DR-S25 — Location permission recovery
**Type:** Conditional page/dialog  
**Purpose:** Help recover from denied permission, disabled services, timeout, or stale fix.  
**Elements:** Specific error cause, retry, device settings instructions.  
**Rules:** Respect platform permission semantics and do not loop permission prompts.

## 6. Equipment and medicine inventory

### DR-S26 — Equipment and medicine inventory
**Navigation:** `/driver/inventory`  
**Purpose:** View permitted inventory associated with driver/ambulance.  
**Elements:** Equipment and medicine lists, availability, quantity, functional condition, inspection status, last updated time.  
**Rules:** Match fields to the verified schema; distinguish missing, unavailable, defective, and not inspected.

### DR-S27 — Equipment inspection detail
**Type:** Dialog/side panel  
**Purpose:** Review/update a supported equipment inspection.  
**Elements:** Item, availability, quantity, functional condition, required device checks, inspection status, notes if allowed.  
**Rules:** A passed inspection requires mandatory checks; backend validates permitted writes.

### DR-S28 — Save inventory confirmation/result
**Type:** Conditional result state  
**Purpose:** Report persisted inventory update.  
**Elements:** Saving state, success/failure, retry/reload.  
**Rules:** Update local cache only after successful persistence or clearly mark pending; reconcile uncertain timeout before retry.

## 7. Communication and emergency

### DR-S29 — Quick contact
**Type:** Dialog/sheet  
**Purpose:** Provide approved contacts for the current booking or operational support.  
**Elements:** Contact role, name, masked/authorized number, call/message action as supported.  
**Rules:** Use trusted contact data; avoid exposing unrelated customer numbers.

### DR-S30 — Emergency SOS confirmation
**Type:** Dialog/flow  
**Purpose:** Start the configured SOS action.  
**Elements:** Emergency context, confirm/cancel where appropriate, visible action outcome.  
**Rules:** The exact recipients/action must be approved. Do not imply emergency services were contacted without confirmation.

### DR-S31 — SOS outcome and fallback
**Type:** Conditional page/dialog  
**Purpose:** Show alert delivery status or failure.  
**Elements:** Confirmed outcome, retry if safe, approved fallback contact instructions.  
**Rules:** Record/audit the event where supported; no false success.

### DR-S32 — Report trip exception
**Navigation:** `/driver/trips/:bookingId/exception` (conditional; only if backend supports it)  
**Purpose:** Escalate breakdown, inaccessible pickup, patient absent, screen/navigation blockage, or other approved exception.  
**Elements:** Exception category, description, contact/escalation action, submit/result.  
**Rules:** Do not invent a status or silently cancel a booking; use a defined backend workflow.

## 8. Profile, history, notifications, and help

### DR-S33 — Driver profile
**Navigation:** `/driver/profile`  
**Purpose:** View the operational driver profile.  
**Elements:** Name/contact, licence/expiry, experience, supported services, duty state, ambulance association, relevant readiness summary.  
**Rules:** Sensitive fields are minimized; editing is limited to authorized fields.

### DR-S34 — Trip history
**Navigation:** `/driver/history`  
**Purpose:** Review completed/cancelled trips available to the driver.  
**Elements:** Search, date/status filters if supported, booking reference, service category, screen/navigation summary, final status/time.  
**Rules:** Server-persisted records only; history is not an active mutation surface.

### DR-S35 — Trip history detail
**Navigation:** `/driver/history/:bookingId`  
**Purpose:** Read a past trip's permitted summary and milestones.  
**Elements:** Final status, timeline, screen/navigation/service summary, permitted notes.  
**Rules:** No editing completed records through the history screen.

### DR-S36 — Notifications
**Navigation:** `/driver/notifications`  
**Purpose:** Display supported assignment and operational notifications.  
**Elements:** Unread/read state, timestamp, relevant booking reference, open action.  
**Rules:** Only if a real notification source exists; no mock notifications.

### DR-S37 — Help and operational guidance
**Navigation:** `/driver/help`  
**Purpose:** Explain common app and GPS issues and supported escalation paths.  
**Elements:** Short guides, contact support, permission instructions.  
**Rules:** Use approved operational instructions and emergency contacts.

### DR-S38 — Session expired / reauthentication
**Type:** Global state or screen/navigation  
**Purpose:** Safely recover when authentication expires.  
**Elements:** Session-expired message, sign-in action.  
**Rules:** Stop protected mutations and location publishing until session is restored and authorization revalidated.

## 9. Global states and reusable widgets

The following are required across relevant screens, not independent screen/navigations:
- Loading skeleton/spinner and disabled mutation controls.
- Empty assignment/history state.
- Network-offline banner and last-synced time.
- Stale-data indicator and refresh.
- Permission denied/permanently denied states.
- Assignment conflict and invalid transition feedback.
- Retry-safe mutation result.
- Accessible confirmation dialog.
- Duty badge and active-trip status badge.
- Location freshness badge.
- Error boundary and safe fallback.
- Responsive navigation/sidebar and accessible focus management.

## 10. Screen-level definition of done

A screen is complete only when:
1. Its screen/navigation and role access are defined.
2. It reads the canonical persisted data through an approved repository contract.
3. It has loading, empty, error, stale, and session-expired states as applicable.
4. Every mutation is server-authorized and duplicate-safe.
5. It does not use production mock data or fake success.
6. It handles keyboard, focus, responsive layout, and accessible labels.
7. It is tested with correct, unauthorized, stale, offline, and conflicting states.


## Flutter-specific UI and lifecycle requirements
- Prefer accessible `Scaffold`, `SafeArea`, `ListView`, `Form`, `AlertDialog`/modal bottom sheets and reusable design-system widgets.
- Use `PopScope` or the project's equivalent to prevent accidental loss of an active, unsaved operational action where appropriate.
- Every asynchronous screen must handle `mounted`/lifecycle safety before updating state.
- Dispose controllers, timers, streams, realtime subscriptions, and GPS subscriptions.
- Request location permission in context, explain why it is needed, and provide a recovery path for denied/restricted permissions.
- Do not rely on a backgrounded Flutter widget to keep GPS alive. If required, implement and test an Android foreground service/background-location configuration and comply with platform permission requirements.
- Use semantic labels, large touch targets, readable contrast, and confirmation dialogs for high-impact actions.
