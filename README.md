# Ambulance First

One project for the five frontends and the API:

| Surface | Users | Where |
|---|---|---|
| Customer app | Patients and families | `apps/mobile` (Flutter) |
| Driver app | Ambulance drivers | `apps/mobile` (Flutter) |
| Provider app | Doctors, nurses, labs, rehab and other home-care providers | `apps/mobile` (Flutter) |
| Operations dashboard | Operators and supervisors | `apps/dashboard` (React + Vite) |
| Admin dashboard | Administrators and registrars | `apps/dashboard` (React + Vite) |
| API | All of the above | `backend` (FastAPI on the DB team's PostgreSQL) |

```
apps/mobile      Flutter: Customer, Driver and Provider apps
apps/dashboard   React + Vite: Operations and Admin dashboards, plus the /reset-password page
backend          FastAPI: sign-in, password reset, bookings, realtime (see backend/README.md)
  migrations/    001_backend_support.sql, the additive changes for the DB team
  scripts/       bootstrap.py: first admin, Ambulance First's own fleet, Operations contact
  tests/fixtures test-only accounts and directory (never loaded into a real database)
shared           the af.booking/v1 contract, used by all three
docs             field mapping and source notes
```

Shared between them:

- `shared/contracts/booking.schema.json`: the booking record every app reads and writes (`af.booking/v1`).
- `docs/FIELD_MAPPING.md`: the gap analysis, field mapping and status table.
- `docs/WHERE_DATA_IS_STORED.md`: where every screen and form reads and saves its data.

## Sign-in

- **Mobile (`/mobile/`)**: one email and password screen. The account's role opens the Customer, Driver or Provider app.
- **Dashboards (`/staff/sign-in`)**: one email and password screen. Operators and supervisors open Operations; admins and registrars open Admin.

Staff accounts are refused on the mobile screen and mobile accounts are refused on the dashboard screen, each with a message saying where to sign in.

### New customers, forgotten passwords

- **Book without an account.** On the mobile sign-in screen, "Book an ambulance" opens the Customer app straight away.
  When the customer sends their first request, the app asks them to create an account (name, email, mobile,
  password) or sign in, and then sends the request under that account. Backing out keeps the request filled in.
  "Create a customer account" does the same up front.
- **Forgot password.** Both sign-in screens have "Forgot password?". It e-mails a link to
  `/reset-password?token=...` on the dashboard, where the person sets a new password (8+ characters, a letter and a
  number). The link works once and expires in 30 minutes. This needs the API and an e-mail service
  (`backend/README.md`, "Password reset").
- A customer Ops booked by phone has an account but no password. They use "Forgot password" to set one.

### Real data only

There is no demo or sample data in any app or dashboard. Every screen reads the API, and an empty database shows
zeros and empty lists. Accounts are real: the first admin comes from the bootstrap script below; the admin then
creates staff, driver and provider accounts in the Admin dashboard, and customers register themselves.
The apps refuse to sign in when they were built without the API address.

## Run it on Windows (local development)

Needs Python 3.12+, Node 20+, Flutter and your PostgreSQL with migrations 001 (and later ones) applied.
In PowerShell, from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\start-all.ps1          # API :8000, dashboards :5173, mobile apps :5500
powershell -ExecutionPolicy Bypass -File scripts\windows\create-first-admin.ps1 # once, for the first admin account
```

The first start asks for your database address and writes `backend\.env` (kept on your PC only).
Everything is already pointed at the API (`http://127.0.0.1:8000`), and
the API allows those two origins (`AF_CORS_ORIGINS` in `backend/.env`). If you made `backend\.env` before,
copy the `AF_CORS_ORIGINS` line from `backend/.env.example` into it.

Open http://localhost:5173/staff/sign-in (Operations and Admin) and http://localhost:5500 (Customer, Driver, Provider).

**Faster sign-in on the laptop.** `start-all.ps1` serves the built dashboards and runs the mobile apps in release
mode, which open much faster than the development versions. While editing the dashboard code, use
`scripts\windows\start-dashboard.ps1 -Dev`. In `backend\.env`, if `AF_DATABASE_URL` or `AF_REDIS_URL` says `localhost`,
change that word to `127.0.0.1`: Windows can try another address first for `localhost`, which adds a delay. If the
database is on another machine, every page also waits for the network between the two.

**Phones over mobile data.** See `docs/PHONE_TEST_WITH_CLOUDFLARE.md`: tunnel, server address in the app and the moving driver test.

**How drivers and staff sign in.** An admin registers them with their email (Admin > Fleet for drivers, Admin >
Staff for operators, doctors and nurses). After saving, the Admin screen shows a one-time password with a Copy
button, and it is e-mailed too when e-mail (SMTP) is set up. Drivers, doctors and nurses sign in on the mobile app;
operators and supervisors on the staff dashboard. At first sign-in they must choose their own password. If someone
forgets it or never got it, open their page in Admin and use "Reset password / resend credentials".

**Redis for live driver GPS (recommended).** Install either Memurai Developer edition (Redis for Windows,
https://www.memurai.com/get-memurai) or Docker Desktop. `start-all.ps1` then starts it (Docker runs a container
named `af-redis`) and puts `AF_REDIS_URL=redis://127.0.0.1:6379/0` in `backend\.env`. You can also run
`scripts\windows\start-redis.ps1` on its own. Without Redis the API still works and stores every GPS fix in
PostgreSQL. With Redis, live positions stay in Redis and PostgreSQL gets one fix per driver every 30 seconds plus
one at every trip milestone (see `backend/README.md` section 4).


Requirements: Flutter 3.47 or later, Node 20 or later, Python 3.12 or later, PostgreSQL with the DB team's schema.

**1. API** (see `backend/README.md` for the database steps)

```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt
cp .env.example .env            # AF_DATABASE_URL, AF_JWT_SECRET, AF_PASSWORD_RESET_URL, AF_EMAIL_*/AF_SMTP_*
psql "$DATABASE_URL" -f migrations/001_backend_support.sql
python -m scripts.bootstrap --admin-email you@yourcompany.com --admin-name "Your Name" \
  --ops-phone "+91 ..." --ops-email ops@yourcompany.com --ops-hours "24 x 7"   # once; prints a one-time password
uvicorn app.main:app --reload --reload-dir app --port 8000
```

**2. Apps**, pointed at the API:

```bash
cd apps/mobile && flutter pub get && cd ../dashboard && npm install
echo 'VITE_AF_API_BASE_URL=http://localhost:8000' > .env.local
npm run build:mobile -- --dart-define=AF_API_BASE_URL=http://localhost:8000
npm run dev            # http://localhost:5173/mobile/  and  http://localhost:5173/staff/sign-in
# or run the mobile app on a device:
cd ../mobile && flutter run --dart-define=AF_API_BASE_URL=http://<your-machine>:8000
```

With `AF_API_BASE_URL` (mobile) or `VITE_AF_API_BASE_URL` (dashboard) set, everything goes through the API:
sign-in, registration, password reset, and every booking (list, create, update, live changes over the WebSocket).
The apps open on your own machine with any browser or phone; they no longer need to share one origin.

Both variables are required. The Operations phone, email and hours shown in the apps come from the database:
edit them in Admin under **Settings → System status → Operations desk contact**.

### Driver ratings

After a completed ambulance trip the Customer app asks the customer to rate the driver: 1 to 5 stars, quick tags
(On time, Safe driving, Arrived late, ...) and an optional comment. One review per trip, final once sent.
The driver sees their average, the star breakdown and every review under **Profile → My ratings** (also the
rating circle on Home), without the customer's name. Operations sees the review, with the customer, in the
booking history and can hide an abusive one (`PUT /api/v1/reviews/{id}/hidden`), which also drops it from the
driver's average. Data: `review_*` columns on `af_trips` (migration section 5.5).

## SOS, payments, uploads and push

Run `backend/migrations/002_connect_everything.sql` on the database after 001 (columns only, no new tables).
Then everything in the apps and dashboards talks to the API: driver SOS (pinned alert bar in Operations), vehicle
readiness and ALS medicine audits, rehab transfer steps, provider reschedule / cancel / team, verification
document uploads at `/verify/<token>`, and payments.

Two outside services are switched off until you add their keys (see `backend/README.md`, section 9):
- **Razorpay** for online payment links. Until then customers pay Operations or the crew, and Operations records it.
- **Firebase Cloud Messaging** for push notifications. Until then notifications show in the app bells only.

## Distance and allocation

Run `backend/migrations/003_route_distance.sql` after 002 (four columns, no tables). The customer picks the pickup and
destination from place suggestions and sees the road distance before sending; Operations gets the same distance,
read-only, in the booking and the quote. Set `AF_GEO_PROVIDER` (see `backend/README.md`, section 10).

Operations can only allocate an ambulance whose linked driver has a Driver app sign-in and is online. Each fleet card
says why a vehicle is not ready.

## Tests

```bash
cd apps/mobile && flutter analyze && flutter test
cd apps/dashboard && npx tsc -b && npx vitest run
cd backend && pip install -r requirements-dev.txt && AF_TEST_PG=postgresql://postgres@localhost:5432/postgres \
  AF_TEST_SCHEMA=tests/Ambulance_First_Schema.sql pytest
# whole flow through the real API (a test server seeded with backend/tests/seed_test_data.py, never production):
cd apps/mobile && AF_LIVE_API=http://localhost:8000 flutter test test/live_api_test.dart
cd apps/dashboard && AF_LIVE_API=http://localhost:8000 npx vitest run src/shared/afBusLive.test.ts
```

## Google Maps key

The uploaded project contained a real Google Maps API key in `apps/mobile/web/maps_api_key.local.js`. That file is **not** in this project. Rotate the key in Google Cloud and keep the new one out of the repository (the file name is now git-ignored). The backend phase should serve the key from configuration, restricted to your domains.
