# Ambulance First API (FastAPI)

The backend for the Customer, Driver and Provider apps (Flutter) and the Operations and Admin dashboards
(React). It runs on the DB team's PostgreSQL schema plus `migrations/001_backend_support.sql` and replaces
the phase-1 localStorage "bus" (`af_bus_bookings_v1`) with real list, create and update calls, plus a WebSocket.

- **Stack:** Python 3.12+, FastAPI, SQLAlchemy 2 (async, plain SQL), asyncpg, PyJWT, bcrypt, jsonschema
- **Booking shape:** `af.booking/v1`, the same contract the apps already use (`app/contract_schema/booking.schema.json`)
- **Realtime:** WebSocket, fed by PostgreSQL `LISTEN/NOTIFY`, so it works with several workers or servers and no Redis

## 1. Set up

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # set AF_DATABASE_URL and AF_JWT_SECRET
```

If start-up stops with "connection was closed in the middle of operation" (WinError 10054), your PostgreSQL
server does not accept SSL. Add `AF_DB_SSL=disable` to `.env`, or end the URL with `?ssl=disable` or
`?sslmode=disable`. Either spelling works for both the API's pool and its realtime LISTEN connection.

The database needs the DB team's schema and this project's migration:

```bash
psql "$DATABASE_URL" -f migrations/001_backend_support.sql
```

Then, **once**, run the bootstrap script. It reads `AF_DATABASE_URL` from `.env` and adds no sample data:

```bash
python -m scripts.bootstrap --admin-email you@yourcompany.com --admin-name "Your Name" --city Hyderabad \
  --ops-phone "+91 ..." --ops-email ops@yourcompany.com --ops-hours "24 x 7"
```

- Creates Ambulance First's own fleet as a provider (`ambulance-first-fleet`) and stores its id in setting
  `house_provider_id` (Ops-issued ambulance quotes need a `provider_id`).
- Saves the Operations desk contact (setting `contact.operations`) if given. Admins can change it later in the dashboard.
- Creates the first admin and prints a one-time password. Sign in at `/staff/sign-in` and change it.
- Safe to run again: existing rows are kept.

The test accounts in `tests/fixtures` (User@123 and so on) are for the automated tests only. Never load them into
a real database.

Run:

```bash
uvicorn app.main:app --reload --reload-dir app --port 8000        # dev
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4 --no-server-header --proxy-headers   # prod, behind TLS
```

Interactive docs: `http://localhost:8000/docs`.

## 2. Sign-in

| Call | Body | Notes |
| --- | --- | --- |
| `POST /api/v1/auth/login` | `{email, password, surface: "mobile" \| "dashboard"}` | Returns `accessToken` (15 min), `refreshToken` (30 days), `user` |
| `POST /api/v1/auth/refresh` | `{refreshToken}` | Rotates the refresh token. Reusing an old one ends every session of that user |
| `POST /api/v1/auth/logout` | `{refreshToken}` | |
| `POST /api/v1/auth/logout-all` | (bearer) | Signs out every device |
| `GET /api/v1/auth/me` | (bearer) | Same `user` object as login |
| `POST /api/v1/auth/register` | `{fullName, email, phone, password}` | Customers only. Staff, drivers and providers are created by an admin |
| `POST /api/v1/auth/change-password` | `{currentPassword, newPassword}` | Ends other sessions |
| `POST /api/v1/auth/forgot-password` | `{email}` | Always **202** `{code: "RESET_SENT"}`, whether or not the e-mail has an account. Sends the reset link |
| `GET /api/v1/auth/reset-password/check?token=` | | `{valid, email}` with the e-mail masked (`ka***@example.com`), so the page can say whose password it sets |
| `POST /api/v1/auth/reset-password` | `{token, newPassword}` | **204**, or **400** `{code: "RESET_LINK_INVALID"}` for a used, expired or unknown link |

`user` = `{id, email, name, phone, role, roles, surface, subjectId, providerRole, providerName}`.
`role` is one of `CUSTOMER, DRIVER, PROVIDER, OPERATOR, SUPERVISOR, ADMIN, REGISTRAR`. `subjectId` is the ID
the apps already use (`CUS-1001`, `AF-DRV-049`, `nurse-sunita-mathew`).

Behaviour the apps rely on:

- One message, `Email or password is incorrect`, for unknown e-mail, wrong password, locked or inactive accounts.
- 5 wrong passwords lock the account for 15 minutes.
- Signing in on the wrong surface returns **403** `{"code": "WRONG_SURFACE", "message": "Please sign in on the mobile app."}`.
- The role always comes from the server token. Every request re-checks that the account is still active.

Registering an e-mail that already has an account returns **409** `ACCOUNT_EXISTS`, or `ACCOUNT_NEEDS_PASSWORD`
when the account was made without a password (a customer Ops booked by phone). The apps tell that customer to use
"Forgot password", which sets the password and activates the account.

### Password reset

1. The app or dashboard posts the e-mail to `/auth/forgot-password`.
2. The server stores only a SHA-256 hash of a random token in `af_refresh_tokens` (`token_type` = `reset`) and e-mails
   `AF_DASHBOARD_URL/reset-password?token=<token>` (the dashboard's page serves staff and mobile-app users alike).
3. The page checks the token, then posts the new password. The link works once and lasts `AF_RESET_TOKEN_MINUTES`
   (30). On success every older link and every signed-in session of that user ends, and a lockout is cleared.
4. At most 3 links per account per hour. Answers never reveal whether an e-mail is registered.

E-mail settings (`.env`): `AF_EMAIL_BACKEND=smtp` with `AF_SMTP_HOST/PORT/USERNAME/PASSWORD/STARTTLS` and
`AF_EMAIL_FROM`; `console` prints e-mails for local development; `disabled` sends nothing. Any SMTP service works
(SES, SendGrid, Gmail with an app password, your own server). Port 465 uses implicit TLS automatically.
Check the settings with `POST /api/v1/admin/email/test {"to": "you@..."}` (admin): it sends one e-mail and returns
the exact SMTP error if it fails, plus the reset and upload link addresses the server will use.

Links in e-mails start with `AF_DASHBOARD_URL` (default `http://localhost:5173`). Placeholder hosts such as
`dashboard.example.com` are ignored. For phones on your Wi-Fi use `http://<PC IP>:5173` and run `npm run dev -- --host`.

**Document upload links.** `POST /api/v1/admin/verification/{applicationId}/send-link` (admin, registrar) e-mails the
person being verified (doctor, nurse, care provider, driver) a private link to `AF_DASHBOARD_URL/verify/<token>`,
valid `AF_VERIFICATION_LINK_DAYS` (14). The dashboard calls it when a doctor, nurse or provider is registered and on
Resend. Uploads land in private storage and appear in Admin > Verification for review.

Send `Authorization: Bearer <accessToken>` on every other call. On **401**, call `/auth/refresh` once, then sign in again.

## 3. Bookings

| Call | Who | What |
| --- | --- | --- |
| `GET /api/v1/bookings?status=&updatedSince=&limit=` | everyone | Bookings this user may see, newest first: `{schema, bookings: [...]}` |
| `GET /api/v1/bookings/{id}` | everyone | One booking, or 404 if not theirs |
| `POST /api/v1/bookings` | Customer, Operator, Supervisor | `{booking, event?}` creates one. The server sets `id`, `reference` (`AF-2026-000123`), `status`, `revision`, timestamps |
| `PATCH /api/v1/bookings/{id}` | depends on the change | `{booking, baseRevision, event?}` applies changed fields |

`booking` in a PATCH can be the whole booking or only the changed fields. Object sections merge field by field,
and `null` removes a field. `event` (`{type, note}`) is added to the timeline, e.g. `QUOTE_ACCEPTED`,
`CANCELLATION_REQUESTED`, `PAYMENT_CONFIRMED`. A status change without an event is logged as `STATUS_CHANGED`.

**Optimistic locking:** send the `revision` you last read as `baseRevision`. If someone else changed the booking
since, you get **409** `{"code": "REVISION_CONFLICT", "currentRevision": n}`: reload, re-apply, retry.

**Who may do what** (enforced by the server, same rules as phase 1):

| Role | Statuses it may set | Fields it may change |
| --- | --- | --- |
| Customer | `CUSTOMER_ACCEPTED`, `CUSTOMER_REJECTED` (from `QUOTE_SENT`) | Patient, places, support, care request while still in intake; quote decision; `cancellationReason`; consent |
| Operator | Intake statuses up to `QUOTE_SENT`, `EXPIRED`, `ALLOCATION_PENDING`, `CANCELLED`, `ESCALATED`, and a customer's phone decision | Everything Ops owns: patient, places, tiers, quote, ETA |
| Supervisor | Operator's list plus `ALLOCATED` | Plus `allocation` (vehicle, driver, crew) |
| Driver (allocated one) | `DRIVER_ASSIGNED` … `COMPLETED`; `ALLOCATION_PENDING` to decline | `allocation.driverResponse`, `trip` |
| Provider (matching one) | `CARE_SCHEDULED`, `CARE_VISIT_IN_PROGRESS`, `CARE_COMPLETED`, `CARE_EXCEPTION` | Their response, visit date and slot, summary, fee |
| Admin, Registrar | none (read-only) | none |

A change outside these rules returns **403** with `{"code": "FIELD_NOT_OWNED", "fields": [...]}` or a status message.
A booking that fails the JSON Schema returns **422** `{"code": "CONTRACT_INVALID", "errors": [...]}`.
`COMPLETED`, `CANCELLED` and `CARE_COMPLETED` are final.

**Privacy views** (from FIELD_MAPPING.md): drivers get no patient name, no customer phone, no quote. Providers see
the broad area only until they accept. Admin and Registrar see city only and no patient or customer details.

**Side effects the server handles:** `af_bookings` row on quote acceptance or provider acceptance; trip
assignment on allocation; trip and status history when the driver accepts and moves stages; driver and ambulance
availability (`on_trip` and back to `available`); an Ops exception when a customer asks to cancel; an audit-log
row for every write.

## 4. Realtime

`wss://<host>/api/v1/realtime?token=<accessToken>`

| Direction | Message |
| --- | --- |
| server → client | `{"type": "hello", "user": {...}}` on connect |
| server → client | `{"type": "booking.changed", "booking": {...}}`: already filtered and redacted for this user |
| server → client | `{"type": "location", "driverId", "bookingId", "lat", "lng", "speedKmh", "headingDegrees", "observedAt", "source"}` to staff, the driver and that trip's customer |
| client → server | `{"type": "ping"}` → `{"type": "pong"}`. Send one at least every 2 minutes |

### Live driver GPS: Redis plus PostgreSQL

Set `AF_REDIS_URL` (for example `redis://localhost:6379/0`) and driver GPS moves to Redis; everything else stays in
PostgreSQL. Leave it empty and every fix is written to PostgreSQL, as before. No table changes either way.

| Where | What |
| --- | --- |
| Redis `af:loc:{driverId}` | Latest fix, expires after `AF_LIVE_LOCATION_TTL_SECONDS` (120). A quiet driver drops off the live map |
| Redis `af:loc:trip:{tripId}` | Same fix keyed by the active trip, so booking views show the live position |
| Redis `af:geo:drivers` | GEO index for `GET /fleet/nearest`; stale drivers are pruned on search |
| Redis channel `af:locations` | Pub/sub; every API process forwards fixes to its WebSocket clients |
| PostgreSQL `af_drivers.last_*`, `af_trip_locations` | One fix per driver every `AF_LOCATION_PERSIST_SECONDS` (30), the first fix of each trip, and the latest fix at every trip stage change, completion and cancellation |

The API checks Redis at start-up and refuses to start when `AF_REDIS_URL` is set but Redis is down. Redis holds only
the last two minutes of positions, so it needs no backup; use a password and TLS (`rediss://`) when it is not on
the same machine.

A bad or expired token closes the socket with code **4401**: refresh the token and reconnect. After a reconnect,
call `GET /bookings?updatedSince=<last seen updatedAt>` to catch up.

## 5. Drivers, fleet, directory, admin

| Call | Who | What |
| --- | --- | --- |
| `POST /api/v1/drivers/me/location` | Driver | `{lat, lng, speedKmh?, headingDegrees?, accuracyMeters?, observedAt?, source?}`. Kept as the latest fix and, during a trip, on the trip's breadcrumb (throttled when Redis is on, see section 4) |
| `PUT /api/v1/drivers/me/availability` | Driver | `{status: available \| offline \| unavailable}`; refused while on a trip |
| `GET /api/v1/fleet/locations` | Staff | Latest fix per driver; `live: true` when it came from Redis |
| `GET /api/v1/fleet/nearest?lat=&lng=&radiusKm=15&limit=5&availableOnly=true` | Staff | Nearest ambulances first, with `distanceKm`. `source` is `redis` (live GEO index) or `postgres` (fixes from the last `AF_NEAREST_MAX_AGE_MINUTES`, 5) |
| `GET /api/v1/directory` | everyone | Drivers, vehicles and providers; drivers and vehicles for staff only |
| `POST /api/v1/bookings/{id}/review` | Customer | `{rating: 1-5, tags?: [...], comment?}` once the trip is `COMPLETED`; **409** `TRIP_NOT_COMPLETED` or `REVIEW_EXISTS`. The booking then carries `review` |
| `GET /api/v1/drivers/me/reviews` | Driver | `{summary: {averageRating, ratingCount, completedTrips, distribution, topTags}, reviews: [...]}`, newest first, no customer names, hidden ones left out. `?limit=&before=` to page |
| `GET /api/v1/drivers/{AF-DRV-…}/reviews` | Staff | Same, plus `customerName`, `hidden`, `hiddenReason` |
| `PUT /api/v1/reviews/{id}/hidden` | Operator, supervisor, admin | `{hidden, reason?}`: hides a review from the driver and the average (or restores it) |
| `GET/POST /api/v1/admin/users`, `PUT …/{id}/status`, `PUT …/{id}/password` | Admin | Create staff, driver (link `driverId`) and provider (link `providerId`) accounts with a one-time password (returned once in `credentials`) |
| `POST /api/v1/admin/users/{id}/reset-credentials` | Admin; Registrar for drivers and providers | Reset password / resend credentials: new one-time password, sessions ended, lockout cleared |

### App data (every screen reads these; empty database = zeros and empty lists)

| Call | Who | What |
| --- | --- | --- |
| `GET /api/v1/public/config` | anyone | Operations phone, email, hours (setting `contact.operations`) and the rate card |
| `GET/PUT /api/v1/settings/contact.operations` | read: signed in; write: admin, supervisor | `{phone, email, hours}`; Admin edits it under Settings → System status |
| `GET/POST /api/v1/me/addresses`, `DELETE …/{id}` | Customer | Saved places (`af_customer_addresses`) |
| `GET/PUT /api/v1/me/customer-profile` | Customer | Date of birth, gender, emergency contact (`af_customer_profiles`) |
| `GET/POST /api/v1/me/support-tickets`, `POST …/{id}/messages` | Customer, driver, provider | Help tickets and replies (`af_support_tickets`) |
| `GET /api/v1/support-tickets` | Staff | Every ticket |
| `GET /api/v1/me/payments`, `GET /api/v1/me/invoices` | Customer | From `af_payments` and `af_invoices` (drafts left out) |
| `GET /api/v1/catalog/home-care-services`, `GET /api/v1/catalog/rehab-centres` | everyone | From `af_home_care_services` and verified rehab providers |
| `GET /api/v1/drivers/me` | Driver | Profile, vehicle, rating, completed trips |
| `GET /api/v1/providers/me` | Provider | Organisation, professional record, request counts |

## 6. Wiring the apps

Done: both `af_bus.dart` (mobile) and `afBus.ts` (dashboard) switch to these calls when the app is built with the
API URL and signed in through it. Screens did not change.

The phase-1 bus has three calls plus a subscription. Each maps to one API call:

| Phase-1 (`afBus.ts` / `af_bus.dart`) | API |
| --- | --- |
| `readBus()` / `AfBus.bookings` | `GET /api/v1/bookings` |
| `upsertBusBooking(b)` / `AfBus.upsert(b)` for a new booking | `POST /api/v1/bookings` with `{booking: b}`; keep the returned `id` and `reference` |
| `updateBusBooking(id, mutate, event)` / `AfBus.update(...)` | Apply `mutate` to a copy, then `PATCH /api/v1/bookings/{id}` with `{booking: <only the changed fields>, baseRevision: original.revision, event}`. On 409, reload and run `mutate` again. Send only changed fields: a role's copy is redacted (a driver sees `patient.name` as `(hidden)`), and every field sent is checked against what that role may change |
| customer's driver review | `POST /api/v1/bookings/{id}/review` |
| `subscribeBus(onChange)` / 2-second polling | WebSocket `booking.changed` messages |
| phase-1 account list sign-in | `POST /api/v1/auth/login` |
| phase-1 directory | `GET /api/v1/directory` |

The server ignores `id`, `reference`, `revision`, `createdAt`, `updatedAt`, `events`, `customer`, `serviceLine`,
`trip.lastLocation` and `trip.milestones` in a PATCH: it owns them. Positions go through `/drivers/me/location`.

### Accounts made by an admin (drivers, staff, doctors, nurses, providers)

Every registration that gives an email creates the sign-in: `POST /admin/users` (operators, supervisors),
`POST /admin/drivers` and the fleet wizard (drivers), `POST /admin/professionals` (doctors, nurses),
`POST /admin/providers` with `createLogin: true` (provider contact). `PUT /admin/drivers/{id}` or
`PUT /admin/professionals/{id}` with an `email` gives an existing person their first login.

The server makes the one-time password, stores only its hash, returns it **once** in the response as
`credentials: {email, temporaryPassword, emailed, signInAt}` and e-mails it when `AF_EMAIL_BACKEND` is not
`disabled`. Until the person chooses their own password, every API call except `/auth/me`, `/auth/change-password`
and sign-out answers **403** `PASSWORD_CHANGE_REQUIRED`; the apps and dashboards open a "Choose your password" screen
straight after sign-in. The bootstrap admin works the same way.

### Start-up schema check

At start-up the API checks that migrations 001 and 002 have been run and that its database user can use the new
columns. If not, it stops with a message naming the missing file (for example `003_route_distance.sql`)
instead of failing later with "column ... does not exist". Run the named file as the database owner and start again.

## 7. Tests

The tests run against a real, throwaway PostgreSQL database: schema dump, migration, test-only seed (`tests/seed_test_data.py`, `tests/fixtures`).

```bash
pip install -r requirements-dev.txt
AF_TEST_PG=postgresql://postgres@localhost:5432/postgres \
AF_TEST_SCHEMA=tests/Ambulance_First_Schema.sql \
pytest      # AF_TEST_FIXTURES defaults to tests/fixtures
```

Add `AF_TEST_REDIS=redis://localhost:6379/15` to run the same tests with live GPS in Redis (that Redis database
is emptied first). Without it, GPS runs on PostgreSQL only and the Redis-only test is skipped.

They cover sign-in, lockout, token rotation, password reset, the full ambulance flow from request to handover, driver decline and
reallocation, customer cancellation, Ops phone intake, the home-care pool, role privacy views and the WebSocket.

## 8. Production notes

- Secrets only in the environment. `AF_JWT_SECRET` needs at least 32 random characters.
- Put the API behind TLS (`wss://`). Strip query strings from access logs, since the WebSocket token travels there.
- Give the app's database user `SELECT, INSERT, UPDATE` on the `af_` tables and `USAGE` on `af_request_number_seq`, and nothing else.
- Several workers or servers are fine: realtime uses `LISTEN/NOTIFY` on channel `af_events`.

## 9. SOS, crew reports, uploads, payments, push (migration 002)

Run `migrations/002_connect_everything.sql` after 001. It adds columns only (no tables).

| Feature | Endpoints | Stored in |
|---|---|---|
| Driver SOS | `POST/GET /drivers/me/sos`, `GET /sos`, `PUT /sos/{id}` (acknowledge, resolve) | `af_ops_records` kind `SOS`, notifications to operators, supervisors, admins |
| Vehicle readiness check | `POST /drivers/me/vehicle-checks`, `GET /drivers/me/reports` | `af_ops_records` kind `VEHICLE_CHECK` |
| ALS medicine audit | `POST /drivers/me/medicine-audits` | `af_ops_records` kind `MEDICINE_AUDIT` (the Admin audit pages read it) |
| Rehab transfer steps | booking `PATCH` with events `REHAB_CENTRE_CONNECTED/ACCEPTED/DECLINED`, `REHAB_CUSTOMER_CONFIRMED/DECLINED` | booking timeline |
| Provider reschedule | `POST /bookings/{id}/reschedule`, `GET` it, customer `POST /bookings/{id}/reschedule/answer` | timeline, then `af_care_requests.visit_*` |
| Doctor cancels a visit | `POST /bookings/{id}/provider-cancel` (refused inside 2 hours of the start, India time) | `CARE_EXCEPTION`, exception in the Ops queue |
| Provider team | `GET /providers/me/team` | `af_provider_members`, `af_healthcare_professionals` |
| Verification uploads | public `GET /public/verification/{token}`, `POST .../documents` (multipart), `POST .../submit`; staff `GET /documents/{id}/file` | file in private storage + `af_documents` row |
| Payments | `GET /bookings/{id}/payments`, `POST /bookings/{id}/payment-link`, `POST /bookings/{id}/payments` (offline, Ops), `POST /payments/razorpay/webhook` | `af_payments`, `af_invoices` |
| Push | `PUT /auth/push-token` | `af_refresh_tokens.push_token` (per signed-in phone) |

### Switching them on

- **Uploads** work out of the box: files go under `AF_STORAGE_DIR` (default `./storage`; back this folder up).
  For S3 set `AF_STORAGE_BACKEND=s3`, `AF_S3_BUCKET`, `AF_S3_REGION` (and `AF_S3_ENDPOINT_URL` for S3-compatible stores).
  Files are never public; staff open them through the API with their sign-in.
- **Online payment (Razorpay payment links).** Without keys the apps say "pay Operations or the crew" and
  Operations records cash, UPI or card payments from the booking page. To switch online payment on:
  1. In the Razorpay dashboard create API keys and set `AF_RAZORPAY_KEY_ID` and `AF_RAZORPAY_KEY_SECRET`.
  2. Add a webhook to `https://<your API>/api/v1/payments/razorpay/webhook` with events
     `payment_link.paid`, `payment_link.expired`, `payment_link.cancelled`, and put its secret in `AF_RAZORPAY_WEBHOOK_SECRET`.
  3. Optional: `AF_PAYMENT_CALLBACK_URL` (page Razorpay returns to) and `AF_PAYMENT_LINK_MINUTES` (default 60).
  Test with Razorpay test-mode keys first. The webhook must reach the API over the internet (a tunnel such as ngrok when local).
- **Push notifications (Firebase Cloud Messaging).** Without it, notifications still appear in the apps' bells.
  1. Create a Firebase project and add an Android app (and iOS if needed) with the app's package name.
  2. API: download a service-account key (Project settings > Service accounts), keep it outside the repo, and set
     `AF_FCM_PROJECT_ID` and `AF_FCM_SERVICE_ACCOUNT_FILE=/path/to/key.json`.
  3. Mobile build: pass the Firebase app values with `--dart-define=AF_FCM_API_KEY=... AF_FCM_APP_ID=...
     AF_FCM_SENDER_ID=... AF_FCM_PROJECT_ID=...` (they are in `google-services.json`). Without them the app skips push.

## 10. Not built yet

- **Refunds** and provider payouts (no payouts table yet).
- **Appointment rows:** home-care and rehab acceptance write `af_care_requests` and `af_bookings`, not `af_home_care_appointments`.
- **Ops screen for driver ratings:** the API is there (list per driver, hide a review); the Operations dashboard shows reviews in the booking history only.
- **Background location:** the driver app sends GPS while it is open; tracking pauses in the background.
- **Pool declines** are kept in the timeline only. If a declining provider should stop seeing the offer, add a per-provider offers table.

## 10. Pickup to destination distance (migration 003)

Run `migrations/003_route_distance.sql` after 002. It adds four columns to `af_service_requests` (no tables).

When a booking is created, or its pickup or destination changes, the API works out the road distance and drive
time from the two sets of coordinates and returns them as the server-owned `route` section
(`{distanceKm, durationMinutes, source}`). Clients cannot set it. A typed address with no coordinates (a phone
booking) is looked up first, using the best match. The customer app picks places from `GET /api/v1/geo/search`
and shows `GET /api/v1/geo/route` before the request is sent. Both are public and rate-limited per IP.

| `AF_GEO_PROVIDER` | Search | Road distance | Use |
|---|---|---|---|
| `osm` (default) | OpenStreetMap Nominatim | OSRM | Development. The public servers are rate-limited and not for production traffic; point `AF_NOMINATIM_URL` / `AF_OSRM_URL` at your own, or use Google |
| `google` | Geocoding API | Routes API | Production. Needs `AF_GOOGLE_MAPS_API_KEY`: a server key, restricted to those two APIs and your server's IP. Keep it in `.env`, never in code |
| `off` | none | straight line x 1.3 | Tests |

Typed addresses are searched as typed and then with the city, so a destination like
"Atmakur, Kurnool, Andhra Pradesh" is found even when the form's city says Hyderabad. `GET /api/v1/geo/reverse`
turns "Use my location" into a street address. Operations can ask again with `POST /api/v1/bookings/{id}/route`
(the quote page does this by itself when a booking has no distance). For bookings saved before 003:

    python -m scripts.backfill_routes

Search works like a maps app on the free setup: Nominatim needs every typed word to match, so when
"Atmakur, Kurnool, Andhra Pradesh" matches nothing (the map data now puts it in Nandyal District), the API widens
the search and lists the places nearest the other words first. Requests to the public server are spaced one second
apart, as its usage policy asks. Open `GET /api/v1/geo/status` in a browser to check search and routing from the
server; it shows the error if a map service refuses, with a plain-words `hint`.

Map tiles for the customer app's "Locate on map" come through the API too
(`GET /api/v1/geo/tiles/{z}/{x}/{y}.png`, cached on the server, `AF_TILE_URL` to point at your own tile server),
so the browser only talks to your backend. Pages on `http://localhost:<any port>` may call the API in development
(`AF_CORS_ALLOW_LOCALHOST=true`, the default; set it to false in production and list real origins in `AF_CORS_ORIGINS`).

**`getaddrinfo failed` (Windows error 11001)** means the backend computer cannot look up internet names (DNS), so
search, routes and tiles all fail. Run `nslookup nominatim.openstreetmap.org` in a terminal. If it fails: in
Tailscale turn off "Use Tailscale DNS" and any exit node (or quit Tailscale), disconnect other VPNs, run
`ipconfig /flushdns`, and if needed set the network adapter's DNS to 1.1.1.1 or 8.8.8.8. Then restart the backend
and reload `/api/v1/geo/status`. If `nslookup` works but the backend still fails, check backend/.env: `AF_NOMINATIM_URL` / `AF_OSRM_URL` must be real servers or left out (README placeholders like `your-server` are now ignored). The status page lists the `servers` and any `proxy` the backend uses; `AF_GEO_USE_SYSTEM_PROXY=false` skips a stale proxy.

If routing fails, the distance falls back to the straight line x 1.3 and `source` is `STRAIGHT_LINE`, so a booking
always has a distance once both places have coordinates.

## 11. Allocation rules

**Readable codes.** New drivers, ambulances and providers get a code (AF-DRV-001, AF-AMB-001, AF-PRV-001), so
no screen shows a database UUID. For records created earlier run `python -m scripts.assign_codes` to preview and
`python -m scripts.assign_codes --apply` to save; signed-in drivers then sign out and back in once.

**Driver duty and GPS.** Signing in to the Driver app starts duty: the app tells the API
(`PUT /api/v1/drivers/me/availability`, reasons `DUTY_ON`, `DUTY_OFF`, `LOCATION_OFF`, `LOCATION_ON`, `SIGN_OUT`),
sends a GPS fix every 120 s and checks every 15 s that location is still on. With location off the app shows only
the location screen, the driver is marked unavailable and every operator and supervisor gets a `DRIVER_ALERT`
notification. Going off duty, signing out or losing location while allocated to a booking also opens a HIGH
exception on that booking. Operations treats a driver with no fix for 5 minutes as not ready.

**Customer live trip map.** While a trip is running (the driver accepted, until handover or cancellation) the
Driver app sends a GPS fix every 3 s (every 10 s off trip), and the API pushes each one over the realtime socket
to Operations and to that booking's customer only (`{"type": "location", "bookingId", "lat", "lng", ...}`).
The customer's Live Trip Tracker draws the road still ahead from `GET /api/v1/geo/route?...&geometry=true`
(adds `points`, the road as `[[lat, lng], ...]`; asked again when the ambulance leaves the drawn road, the
target changes, or every minute) and moves the ambulance smoothly from fix to fix, turned the way it drives.
The time and distance left come from that route. A fix older than 60 s shows as "Last seen", and with no fix yet
the map says it is waiting for the ambulance's GPS. A map opened mid-trip starts from `trip.lastLocation`.
No schema change.

**Nearest driver.** `GET /api/v1/fleet/nearest?lat=&lng=&radiusKm=&shape=square|rhombus|circle` lists on-duty
drivers with live GPS inside a square (box 2 x radius wide, Redis `GEOSEARCH BYBOX`), a rhombus (north-south plus
east-west distance within the radius) or a circle, nearest first. The Allocation page shows it and refreshes every
2 minutes and on every live fix. Redis keeps a fix for `AF_LIVE_LOCATION_TTL_SECONDS` (default 300 s).

The API refuses an allocation unless the driver is linked to that ambulance (Admin > Fleet), has a Driver app
sign-in, is online in the Driver app, and the ambulance is not out of service or in maintenance. The refusal comes
back with a code (`ALLOCATION_INCOMPLETE`, `DRIVER_NOT_ON_VEHICLE`, `DRIVER_HAS_NO_LOGIN`, `DRIVER_OFFLINE`,
`VEHICLE_UNAVAILABLE`) and Operations shows it. A trip appears in Active Trips only after the driver accepts it, and
its position comes only from the driver's GPS.


## 12. Home visit doctors and nurses

A doctor or nurse appears in the customer app's Home Services list (step 3, "Available verified doctors") when:

1. Admin has approved their verification (`af_healthcare_professionals.verification_status = 'verified'`),
2. they have a Provider app login and are not marked `unavailable`,
3. they set **Profile > Home visit hours** in the Provider app (weekly hours and visit length), and
4. the date has a free time in those hours (today: at least 30 minutes ahead), in the customer's chosen city.

`GET/PUT /api/v1/providers/me/visit-hours` (doctor/nurse), `GET /api/v1/public/home-clinicians` (customer app; public so a
guest booking sees it). Hours are stored in `af_ops_records` (kind `PROVIDER_PROFILE`, id `visit-hours:<professional id>`),
so no schema change. A booking for a chosen doctor sends `care.providerId = <professional id>`; the server routes it to
that doctor's provider.

## 11. Chosen clinician, refunds, provider payouts (migration 004)

Run `migrations/004_clinician_refunds_payouts.sql` after 003. It adds columns only (no tables):
`af_care_requests.selected_professional_id`, `af_refunds.approved_by / refund_method / notes`, and the
`PROVIDER_PAYOUT` kind for `af_ops_records`. The API refuses to start until it has been run.

- **Chosen doctor or nurse.** The doctor the customer picked is saved and returned as `care.clinicianId/Name/Type`.
  Only that clinician (and provider logins with no clinician of their own) sees the visit. A clinician cannot be booked
  twice for the same date and slot (409 `SLOT_TAKEN`), and booked slots drop out of `GET /public/home-clinicians`.
- **Refunds.** `GET/POST /api/v1/bookings/{id}/refunds`: an operator's refund is a request; a supervisor or admin
  refunds at once. `PUT /api/v1/refunds/{refundId}` `{decision: approve|reject}` (supervisor/admin).
  `GET /api/v1/admin/refunds`. A paid booking that is cancelled raises a refund request by itself. Razorpay payments
  are refunded through Razorpay (needs `AF_RAZORPAY_*`; webhook `refund.processed/failed` finishes it); cash, UPI and
  card refunds are recorded as paid out by hand.
- **Cash on the spot.** Drivers (their own trip) and clinicians (their accepted visit) can record cash/UPI/card
  payments. The same offline reference twice is refused (409 `DUPLICATE_REFERENCE`).
- **Provider payouts.** `GET/POST /api/v1/admin/payouts` (admin records, supervisor reads), `GET /api/v1/providers/me/payouts`.
  Earnings = completed visits with a fee; home visits keep 10% for the platform, rehab none; Ambulance First's own
  clinicians are not listed. A visit can be paid out once (409 `ALREADY_PAID_OUT`).
- **Driver rating.** `allocation.driverRating / driverRatingCount` come from visible customer reviews.

## 12. Six provider types and per-visit fares (migration 005)

Run `migrations/005_provider_types_visit_fares.sql` after 004. It widens the professional-type check (adds
`lab_technician`, `dietitian`, `equipment_delivery`; `caregiver` is Attendant & Caregiver) and adds
`af_care_requests.visit_hours`. No tables.

- Every Home Care provider is paid per visit: **first-hour fare + each extra hour** (extra defaults to half the first
  hour). Fares are kept with the visit hours (`af_ops_records` `PROVIDER_PROFILE`, `feeRupees` / `extraHourRupees`).
- Who sets the fare: the admin at registration (`POST/PUT /api/v1/admin/professionals` `firstHourRupees`,
  `extraHourRupees`), the person on their upload page (`PUT /api/v1/public/verification/{token}/fare`; submitting
  documents is refused with `FARE_MISSING` until a fare is set), or later in the Provider app (Home visit hours).
- `GET /api/v1/public/home-clinicians` lists all six types (`group`: doctor, nurse, lab, attendant, dietitian,
  equipment_delivery) with `firstHourRupees` / `extraHourRupees`, cheapest first. Someone with no fare is not listed.
- A booking for a chosen provider sends `care.visitHours`; the server sets `care.fee` from that provider's fares.
- `PUT /api/v1/admin/users/{id}/contact` saves a staff account's phone (Admin > Staff > Edit).
- Payouts now include Ambulance First's own clinicians; the payout notice goes to the clinicians paid.

## 13. Many users at once, security, account deletion (no migration)

**Sign-in under load.** Password checks (bcrypt) run off the request loop, at most `AF_HASH_CONCURRENCY` (default 2)
at a time per worker, and no database connection is held while one runs. Cost is `AF_BCRYPT_ROUNDS` (default 10);
older hashes are upgraded at the next sign-in. Measured on 4 cores, 4 workers: 200 people signing in at the same
second all get in within 4.7 s (was 17 s), 500 within 11.5 s, no errors. Sign-in speed grows with CPU cores.

**Database connections.** Each worker opens up to `AF_DB_POOL_SIZE` (10) + `AF_DB_MAX_OVERFLOW` (5) connections, plus
one for realtime. Keep `workers x 16` below PostgreSQL `max_connections` (default 100), or put PgBouncer in front.

**Workers.** One per CPU core: `--workers <cores> --no-server-header --proxy-headers`, behind HTTPS. Set
`AF_REDIS_URL` when running more than one worker or server (GPS and the sign-in limit are then shared).

**Failed sign-ins.** Besides the per-account lockout, one network address gets `429 TOO_MANY_ATTEMPTS` after
`AF_LOGIN_IP_MAX_FAILURES` (30) failures in `AF_LOGIN_IP_WINDOW_MINUTES` (10). Correct sign-ins never count. Set it to 0
for a load test that uses wrong passwords.

**Security headers.** Every answer carries nosniff, frame DENY, no-referrer and a permissions policy; HSTS when the
request came over HTTPS.

**Account deletion and export (store requirement).** `POST /api/v1/me/delete-account {password, confirm: "DELETE"}`:
a customer is erased at once (name, e-mail, phone, addresses, profile, sign-in; sessions end; bookings, payments and
invoices stay without their details). Refused with 409 `ACTIVE_BOOKING` while a booking is open. Drivers and
providers get a request in Operations > Unified Exceptions (category `ACCOUNT_DELETION`); an admin closes the account.
`GET /api/v1/me/export` returns everything stored about the signed-in person.
