# Ambulance First — Operations and Admin dashboards

React + TypeScript web app for Operations (operators, supervisors) and Admin (administrators, registrars). It also
serves the public pages people open from e-mails and the app stores: `/reset-password`, `/verify/<token>`,
`/privacy`, `/terms` and `/delete-account`.

Every screen reads and writes the Ambulance First API (`backend/`). There is no mock data and no local-only mode:
an empty database shows zeros and empty lists.

## Technology

- React 19 + TypeScript, Vite 8, React Router 7, Tailwind CSS 4
- Recharts, Motion, Lucide React

## Configuration

| Variable | Where | Meaning |
|---|---|---|
| `VITE_AF_API_BASE_URL` | `.env.development` (dev), build environment (prod) | Address of the API. Use `/` when nginx serves the dashboard and the API on one domain (see `deploy/`). |

The build refuses to sign anyone in when this variable is missing.

## Run, test, build

```bash
npm ci
npm run dev                       # http://localhost:5173/staff/sign-in
npx tsc -b && npx vitest run      # type check and unit tests
AF_LIVE_API=http://localhost:8000 npx vitest run src/shared/afBusLive.test.ts   # against a seeded test API
VITE_AF_API_BASE_URL=/ npm run build                                            # production build in dist/
```

## Sign-in and roles

Operations and Admin share `/staff/sign-in` (`POST /api/v1/auth/login`, surface `dashboard`). The role comes from the
server token: operators and supervisors open Operations, admins and registrars open Admin. Mobile accounts are refused
with a message pointing to the app. The first admin is created with `backend/scripts/bootstrap.py`; the admin then
creates every other staff account.

## Operations screens added for production

- **Support tickets** (`/ops/support-tickets`): tickets customers, drivers and providers raise in the apps. Reply,
  assign to yourself, escalate, resolve or close. The sender is notified of replies and resolution; a customer reply
  re-opens a resolved ticket.
- **Driver reviews** (`/ops/driver-reviews`): customer ratings across the fleet, filtered to low ratings, comments or
  hidden ones. Hiding needs a reason, is recorded in the booking history and removes the review from the driver's
  average and the Driver app.

## Security notes

- Never put a secret in a `VITE_` variable: everything in it is shipped to the browser.
- Files in `public/` are served to anyone. Design sources and AI Studio prompts live in `docs/`, not `public/`.
