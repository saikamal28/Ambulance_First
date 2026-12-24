# Conversion notes — Ambulance First Customer Care Hub

## What was retained

- Existing React + TypeScript screens and reusable components.
- Existing Customer Care domain types, repository interface, mock data, and local-storage persistence.
- Existing route tree, layouts, styles, icons, charts, and supplied project documentation.

## What was changed

- Changed the development command to run Vite directly; this is now a browser-only frontend project.
- Removed the Express/Gemini server entry point and server-only dependencies.
- Replaced `/api/chat` and `/api/copilot/suggest` calls with a local deterministic demo assistant. This avoids requiring a backend or exposing an AI API key in browser code.
- Corrected legacy intake routes so they render their dedicated queue pages rather than the generic Requests page.
- Corrected the legacy quote redirect so it carries the actual booking ID.
- Added a local assistant test suite.
- Added a future Supabase environment template without connecting Supabase.

## Current limitations

- All operational records remain mock data stored in the current browser's local storage. They are not shared across staff or devices and are not stored in a server database.
- Authentication and role checks remain prototype-only and are not production security controls.
- Chat assistant and copilot responses are deterministic local demo responses, not Gemini responses.
- No live phone system, realtime messaging, dispatch, GPS feed, or Supabase backend is connected.

## Validation performed

- Transpiled all TypeScript/TSX files to check syntax: no syntax diagnostics found.
- Checked relative imports: no missing relative imports found.
- Full Vite production build and Vitest execution could not be run in this environment because dependency installation timed out. Run the commands below after installing dependencies locally.

## Run locally

```bash
npm install
npm run lint
npm run test
npm run build
npm run dev
```

## Supabase phase (not included in this conversion)

The existing `CustomerCareApi` interface in `src/features/customer-care/api/customerCareApi.ts` is the intended data-access boundary. In the backend phase, implement that interface with Supabase queries/RPCs, add Supabase Auth and row-level security, and replace prototype local-storage persistence. Never expose a Supabase service-role key in frontend environment variables.
