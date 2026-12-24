# Where every screen reads and saves its data

Checked on 23 December 2026. All addresses below are on the backend (`/api/v1/...`), which reads and writes PostgreSQL.
Every save waits for the server's answer. If the server refuses or cannot be reached, the screen says so and does not
pretend the change was saved. Uploaded files are kept in the backend's storage folder (or S3 when it is set up), and
the database holds their records. A driver's newest GPS position can also sit in Redis (see "Not in PostgreSQL").

## Customer app
| Screen, card or form | Reads from | Saves to |
|---|---|---|
| Sign in, create account, forgot password | `auth/login`, `auth/register` | the same, `auth/forgot-password` |
| Home, active booking card, bookings, booking details, tracking | `bookings`, live updates | `bookings` |
| Ambulance, air and train booking forms | `directory`, `geo/*` | `bookings` (every answer on the form) |
| Home care and rehabilitation forms | `catalog/*`, `public/home-clinicians` | `bookings` (every answer on the form) |
| Accept or decline a quote, consent, cancel, reschedule, review | `bookings` | `bookings/...` |
| Payments and invoices | `me/payments`, `me/invoices` | `bookings/.../payment-link` |
| Saved patients | `me/patients` | `me/patients` |
| Saved places | `me/addresses` | `me/addresses` |
| Notifications | `notifications` | `notifications/.../read` |
| Help and complaints | `me/support-tickets` | `me/support-tickets` |
| Profile, display and alert settings | `me/customer-profile` | `auth/me` |

## Driver app
| Screen, card or form | Reads from | Saves to |
|---|---|---|
| Home, duty switch | `drivers/me` | `drivers/me/availability` |
| New trip, accept or decline, trip stages, handover | `bookings` | `bookings` |
| Live location | phone GPS | `drivers/me/location` |
| Trip history, ratings | `bookings`, `drivers/me/reviews` | |
| Vehicle check, medicine audit, reports, SOS | `drivers/me/...` | `drivers/me/vehicle-checks`, `medicine-audits`, `reports`, `sos` |
| Notifications, help, profile | `notifications`, `me/support-tickets`, `drivers/me` | the same, `auth/me` |

## Provider app (doctor, nurse, centre)
| Screen, card or form | Reads from | Saves to |
|---|---|---|
| Home, requests, appointments, visit, summary | `bookings` | `bookings` |
| Accept, decline, cancel, propose another time | `bookings` | `bookings/.../provider-cancel`, `.../reschedule` |
| Working hours, team, payouts, profile | `providers/me/...` | `providers/me/...` |
| Notifications, help | `notifications`, `me/support-tickets` | the same |

## Operations dashboard
| Page | Reads from | Saves to |
|---|---|---|
| Dashboard, all booking lists, booking details, reports, active trips | `bookings`, `ops/records`, `fleet/locations` | `bookings` |
| Phone intake, drafts | `directory`, `ops/records` | `bookings`, `ops/records` |
| Verification, call log, review checklist, readiness, escalation, exceptions | `bookings`, `ops/records` | `bookings`, `ops/records` |
| Quotes, reminders, cancellation | `bookings`, `settings/pricing.ambulance` | `bookings` |
| Allocation, affected bookings | `directory`, `fleet/nearest`, `ops/records` | `bookings`, `ops/records` |
| Payments and refunds on a booking | `bookings/.../payments` | `bookings/.../payment-link`, `.../refunds` |
| Care bookings and provider offers | `bookings`, `directory`, `ops/records` | `bookings`, `ops/records` |
| Crew reports, SOS, support tickets, driver reviews | `sos`, `support-tickets`, `reviews` | the same |
| Notifications, profile, online status, dashboard period | `notifications`, `auth/me` | the same |

## Admin dashboard
| Page | Reads from | Saves to |
|---|---|---|
| Dashboard, figures, reports, finance | worked out from `bookings`, `admin/payments`, `admin/payouts`, `admin/*` | |
| Bookings, quotations, exceptions | `bookings`, `ops/records` | `ops/records` (escalation) |
| Staff, drivers, ambulances, providers | `admin/users`, `admin/professionals`, `admin/drivers`, `admin/ambulances`, `admin/providers` | the same |
| Verification and the upload link page | `ops/records`, `public/verification/...` | the same, `admin/verification/.../send-link` |
| Medicine audits | `ops/records` | `ops/records` (escalation) |
| Payments, refunds, settlements | `admin/payments`, `admin/refunds`, `admin/payouts` | `refunds/...`, `admin/payouts` |
| Rate card and price drafts | `settings/pricing.ambulance`, `ops/records` | the same |
| Audit log | `admin/audit-logs` | written by the server for every change |
| Operations contact, profile, notifications | `settings/contact.operations`, `auth/me`, `notifications` | the same |

## Not in PostgreSQL, on purpose
| What | Where | Why |
|---|---|---|
| Your sign-in on this device | browser tab / phone | needed to stay signed in |
| Dashboard light or dark theme | browser | belongs to the screen, not the person |
| Server address typed in the app | phone | the app needs it before it can reach the database |
| Booking number and stage of the trip a driver is on | phone | a pointer only; the trip itself always comes from the server |
| Newest GPS position, when Redis is on | Redis, plus one fix every 30 seconds in PostgreSQL | speed |
| Service descriptions, pictures, document checklists, medicine reference list, help text | in the app itself | fixed text, not records |
