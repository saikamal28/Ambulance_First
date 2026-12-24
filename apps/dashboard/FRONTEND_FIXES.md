# Ambulance First Operations Dashboard — Frontend Update 1.0.1

This update is limited to the Operations frontend and its frontend-side mock/API contract. It does not implement Supabase schema changes, RLS policies, RPCs, Edge Functions, server-side authentication/authorization, or cross-application backend connectivity.

## Frontend corrections applied

- Removed the separate `/integration` simulator and its second in-browser repository. The legacy URL now redirects to the main Operations dashboard.
- Removed the local live-chat copilot, customer-chat preview widget, and browser-persisted chat transcript UI from the Operations release. This remains out of scope until a governed backend, access policy, and retention model exist.
- Removed browser-persisted demo staff sessions. Development login now selects only a named, fixed fixture for the current browser session; it does not create or persist staff accounts.
- Removed the frontend `setMyRole` operation.
- Removed the Operations-side customer quote-decision simulation and the customer-decision write method from the frontend repository contract. Quote decisions must arrive from the Customer application.
- Removed Operations-side Home Care consent updates, provider cancellation reporting, provider response recording, routine visit scheduling, scheduled-visit retrieval, and settlement retrieval from the frontend repository contract.
- Restricted the remaining provider-offer action to an active doctor-cancellation replacement alert with explicit customer approval. Ordinary Home Care provider assignment remains provider-direct.
- Removed the standalone local price editor and its local price-configuration write method. Operations reads the configured price snapshot; tariff publishing belongs to Admin/backend governance.
- Removed typed approver-name entry from fleet compensation discounts. The UI now requires a signed-in supervisor fixture/account and records the current authenticated display identity instead of accepting arbitrary text.
- Updated the booking details view to display service category, requested capability, quote status, allocation status, and trip status separately.
- Normalized legacy `VERIFIED` status display to the canonical `READY_FOR_QUOTE` label while retaining legacy data compatibility in the model.
- Updated ambulance selection UI so ventilator support is an equipment requirement on the ICU level, not a separate selectable ambulance level. The NICU label is also made explicit; legacy values remain readable for compatibility.
- Removed cross-customer identifying details from the possible-duplicate warning.
- Added an explicit demo-data warning to the dashboard when Supabase is not configured.
- Added a readable GPS last-updated timestamp alongside the existing stale-GPS indicator.
- Updated Home Care and Rehab copy to reflect provider-direct routing and Operations' view-only/exception-oversight role.

## Backend / integration work intentionally not included

The issue document also identifies backend-dependent gaps that cannot be safely completed in a frontend-only update. These remain open for the Supabase integration phase:

- Real staff role and permission claims, supervisor authorization, and server-side audit actor identity.
- Shared status enums and independent persisted quote/allocation/trip stages across all applications.
- Canonical service category, ambulance capability, equipment, provider-type, and catalogue enums in the shared database.
- Server-calculated/published versioned pricing and quote calculations.
- Server-side idempotency, standardized error codes, draft/telephone-intake persistence, duplicate detection, call-log and verification persistence.
- Database-backed dashboard metrics and GPS feeds, including coordinates and last-update timestamps.
- A server-supplied late-doctor-cancellation flag. The current frontend can restrict replacement actions to doctor-cancellation alerts, but cannot independently establish whether a cancellation meets the late-cancellation policy without that backend field.
- Supabase client configuration, RLS, RPCs, and live updates.

## Validation

- `tsc --noEmit` completed successfully using TypeScript 5.8.3.
- The packaged `node_modules` contains macOS-specific native bindings, so the Vitest runner could not start in this Linux validation environment. Reinstall dependencies on the target machine with `npm install` before running `npm test` and `npm run build`.

## Run locally

```bash
npm install
npm run dev
```

For the production build:

```bash
npm run build
```
