# Ambulance First: gap analysis and field mapping (phase 1)

> **Phase-1 record.** Since 14 Dec 2026 every app and dashboard reads the API only, with no demo data; the accounts below exist only in the automated tests (`backend/tests/fixtures`). See `README.md` and `backend/README.md` for the current setup.

This is the summary of how the five frontends were connected: what was missing or mismatched, what was changed, and how every field of a booking maps from one app to the next.

- **Apps:** Customer, Driver, Provider (Flutter, `apps/mobile`)
- **Dashboards:** Operations, Admin (React, `apps/dashboard`)
- **One booking contract:** `shared/contracts/booking.schema.json`, mirrored in `apps/mobile/lib/shared/af_contract.dart` and `apps/dashboard/src/shared/afContract.ts`
- **One directory of people, vehicles and accounts:** now the API (`GET /api/v1/directory`, `POST /api/v1/auth/login`); the phase-1 files are test fixtures in `backend/tests/fixtures`

---

## 1. Sign-in

| Surface | Sign-in page | Who can sign in | Where they land |
|---|---|---|---|
| Mobile (Flutter) | One email + password screen (`lib/main.dart`) | Customer, Driver, Provider | The matching app, already bound to that person's ID |
| Dashboard (React) | One email + password screen (`/staff/sign-in`) | Operator, Supervisor, Admin, Registrar | Operators and supervisors go to Operations; Admin and Registrar go to Admin |

**Why two sign-in pages and not one:** the three apps are phone apps and the two dashboards are desktop web apps, so they are different builds. Both pages use the **same accounts** (now `POST /api/v1/auth/login`) and each recognises the other's accounts. A driver who tries the dashboard is told to use the app, and an operator who tries the app is told to use the dashboard. When the backend arrives, both pages call the same auth endpoint and the role comes from the server token.

### Phase-1 demo accounts (tests only now)

| Email | Password | Opens |
|---|---|---|
| customer@ambulancefirst.com | User@123 | Customer app (Ashok Kumar, `CUS-1001`) |
| driver@ambulancefirst.com | Driver@123 | Driver app as Liam Scott (`AF-DRV-049`, ALS unit DEMO-049) |
| maya.driver@ambulancefirst.com | Driver@123 | Driver app as Maya Patel (`AF-DRV-072`, BLS unit DEMO-072) |
| arjun.driver@ambulancefirst.com | Driver@123 | Driver app as Arjun Rao (`AF-DRV-108`, ALS unit DEMO-108) |
| provider@ambulancefirst.com | Provider@123 | Provider app as a doctor (Dr. Arun Kumar) |
| nurse@ / lab@ / attendant@ / dietitian@ / equipment@ambulancefirst.com | Provider@123 | Provider app as that provider type |
| rehab@ambulancefirst.com | Provider@123 | Provider app as Revive Physio & Rehab Centre |
| provider.ops@ambulancefirst.com | Provider@123 | Provider app, organisation staff view |
| ops@ / lahari@ambulancefirst.com | Ops@123 | Operations (operator) |
| supervisor@ambulancefirst.com | Ops@123 | Operations (supervisor: can allocate and approve discounts) |
| admin@ambulancefirst.com | Admin@123 | Admin (Administrator) |
| registrar@ambulancefirst.com | Admin@123 | Admin (Registrar permissions) |

The old dashboard usernames (`ops.agent`, `supervisor`, `admin`, `lahari`) still work with the new passwords.

### Sign-in gaps fixed

1. **The driver opened with nobody signed in.** The old unified login opened the Driver app without choosing a driver, so it had no profile and no assignments. Sign-in now opens the app as the driver behind that email.
2. **There was only one Provider account, always "doctor".** Provider sub-roles (doctor, nurse, lab, attendant, dietitian, equipment, rehab centre, organisation staff) could only be switched in debug builds. Each now has its own account and opens in its own view.
3. **The Customer opened as "Customer" with sample identity.** The app now uses the signed-in customer's name, email, phone and ID, and only shows that customer's shared bookings.
4. **Sign-out went nowhere useful.** Each app's Sign out returned to its own old screen, such as the driver picker or the provider's "session ended" page. All three now return to the shared sign-in page.
5. **The dashboard used usernames, not email, and only worked in `npm run dev`.** A built or previewed dashboard refused every login. It now takes email + password, works in dev and in builds (switch off with `VITE_DEMO_AUTH=false`), and survives a page refresh for the browser session.
6. **Admin had a second login and its own account list.** `/admin/login` used a separate directory (meera.nair@…), and signing out of Admin did not sign out of the staff session. Admin now uses the shared staff sign-in, its Registrar role is reachable, and Admin sign-out ends the shared session.
7. **Wrong-password and unknown-email errors differed** in some places, which reveals which emails exist. Both surfaces now give one message.

---

## 2. How a booking moves between apps

```
Customer app ──creates──▶ NEW ──Ops verifies──▶ READY_FOR_QUOTE ──Ops sends quote──▶ QUOTE_SENT
   ▲                                                                                   │
   │                                              Customer accepts in app ◀────────────┘
   │                                                     │
   │                                          CUSTOMER_ACCEPTED ──Ops allocates vehicle──▶ ALLOCATED
   │                                                                                       │
   │                                                 Driver accepts in app ◀───────────────┘
   │                                                     │
   └──── status, quote, crew, ETA ◀──── DRIVER_ASSIGNED ▶ EN_ROUTE_PICKUP ▶ PATIENT_ON_BOARD ▶ ARRIVED_DESTINATION ▶ COMPLETED
                                         (each stage + GPS written by the Driver app; Ops Active Trips and Admin follow it)

Home Care:   Customer ──▶ CARE_OFFERED ──matching provider accepts──▶ CARE_SCHEDULED   (Ops view-only, as designed)
Rehab:       Customer ──▶ CARE_COORDINATION_PENDING ──centre responds──▶ CARE_SCHEDULED / CARE_EXCEPTION
```

**Who owns each status.** Operations sets everything up to `ALLOCATED`, plus `CANCELLED` and `ESCALATED`. Only the Customer sets `CUSTOMER_ACCEPTED`/`REJECTED`. Only the Driver sets `DRIVER_ASSIGNED` through `COMPLETED`. Only the Provider sets `CARE_SCHEDULED`. The adapters enforce this, so no app can overwrite another app's decision.

### Status as each app shows it

| Canonical (Ops) | Customer app | Driver app | Provider app | Admin |
|---|---|---|---|---|
| NEW, CONTACT_PENDING, CONTACTED | Request received | – | – | Submitted |
| VERIFICATION_PENDING, READY_FOR_QUOTE, QUOTE_DRAFT | In review | – | – | Submitted / Verified |
| QUOTE_SENT | Quote ready | – | – | Verified, quote Issued |
| CUSTOMER_ACCEPTED, ALLOCATION_PENDING | Quote accepted | – | – | Verified, quote Accepted |
| CUSTOMER_REJECTED | Request received (Ops reviews alternatives) | – | – | Submitted, quote Rejected |
| ALLOCATED | Scheduled (crew + plate shown) | New assignment (accept / decline) | – | Handed over, trip Assigned |
| DRIVER_ASSIGNED | Scheduled | Accepted | – | Handed over, trip Assigned |
| EN_ROUTE_PICKUP (trip AT_PICKUP) | En route (At pickup) | En route to pickup (Arrived at pickup) | – | Pickup started |
| PATIENT_ON_BOARD (trip IN_TRANSIT) | Picked up (In transit) | Patient loaded (In transit) | – | Patient picked up / In transit |
| ARRIVED_DESTINATION | In transit | Arrived at hospital | – | Arrived |
| COMPLETED | Completed (payment) | Handover completed | – | Completed |
| CANCELLED | Cancelled | Cancelled | Cancelled | Cancelled |
| CARE_OFFERED | Awaiting acceptance | – | New request | Submitted, offer Offered |
| CARE_SCHEDULED | Scheduled | – | Accepted / Upcoming | Handed over, visit Scheduled |
| CARE_EXCEPTION | In review | – | – | Exception |

---

## 3. Field mapping

`→` means the app writes the field, `←` means it reads it, and **bold** marks a gap that this phase filled.

### Booking core

| Canonical field | Customer | Operations | Driver | Provider | Admin |
|---|---|---|---|---|---|
| `reference` (AF-YYYY-NNNNNN) | → **was TR-/HS-/RB-2026-0xxx** | ← `reference` | ← `bookingRef` | ← `bookingReference` | ← `id` |
| `serviceLine` / `serviceType` | → `ServiceId` | ← `serviceType` (BLS/ALS/…/HOME_SERVICE) | ← `serviceType` label | ← `type` + `group` | ← `serviceLine`, `serviceCategory` |
| `requestedTier` / `confirmedTier` | → `capabilityRequested` (nicu → NEONATAL) | ← flags, quote `ambulanceType` | ← in service label | – | – |
| `priority`, `isUrgent` | → `isUrgent` → **priority HIGH/MEDIUM** | ← `priority`, `flags.isUrgent`, `timing.isImmediate` | ← `priority` (Urgent/Standard) | – | – |
| `scheduledAt` | → planned date/time **(was not sent)** | ← `timing.scheduledTime` | – | ← time window | – |
| `intakeSource` | → CUSTOMER_APP | ← `intakeSource` | – | – | – |
| `customer.id/name/phone/email` | → **signed-in account (was hard-coded)** | ← `caller.alternatePhone` | – | – | – (privacy) |
| `caller.name/phone/relationship` | → split from "emergency contact" text **(was one string)** | ← `caller` | ← pickup `contactPhone` | – | – |

### Patient

| Canonical | Customer | Operations | Driver | Provider | Admin |
|---|---|---|---|---|---|
| `patient.name` | → | ← | – (privacy) | – until accepted | – (privacy) |
| `patient.age` (number) | → **"68 Years" parsed to 68** | ← `age: number` | – | – | – |
| `patient.gender` | → **normalised to Male/Female/Other** | ← | – | – | – |
| `patient.conditionSummary` | → **wizard "medical needs" + intake answers (was sent empty)** | ← `conditionSummary` | – | ← special instructions after acceptance | – |
| `patient.mobility` | → **from intake "mobility status"** | ← `mobilityStatus` (**added "Unknown"**) | ← in service label (Wheelchair, Stretcher…) | – | – |
| `patient.breathingDifficulty` | → **from "breathing normal?" answer (was dropped)** | ← | – | – | – |
| `patient.consciousState` | – (Ops confirms on call) | ← default Unknown | – | – | – |

### Locations

| Canonical | Customer | Operations | Driver | Provider | Admin |
|---|---|---|---|---|---|
| `pickup.address/city/pincode/landmark` | → | ← `route.pickupAddress/City/Landmark` | ← `pickup.address` (+ landmark) | ← broad area only, full address after acceptance | ← city only |
| `pickup.lat/lng` | → **estimated from the address (was missing)** | ← used for distance | ← **required to start a trip** | – | – |
| `pickup.contactPhone` | → **added** | – | ← `contactPhone` (call patient) | – | – |
| `destination.name` (facility) | → **split from address** | ← `destinationHospital` | ← `destination.name` | – | ← city only |
| `destination.lat/lng` | → **estimated (was missing)** | ← distance | ← navigation | – | – |
| distance | – | ← **calculated from coordinates (was 0 for app bookings)** | – | – | – |

### Clinical support

| Canonical | Customer | Operations | Driver | Admin |
|---|---|---|---|---|
| `support.oxygenRequired`, `oxygenMethod` | → oxygen-throughout + "on oxygen now" | ← `requirements.oxygenRequired`, `flags.oxygenRequired` | ← "O2" in service label | – |
| `support.ventilatorRequired` | → ICU + on oxygen/ventilator now | ← | ← "Ventilator" in label | – |
| `support.paramedicRequired` | → ALS/ICU | ← | – | – |
| `support.doctorRequired` | – (Ops decides) | ← | – | – |

### Quote

| Canonical | Operations (writes) | Customer (reads, decides) | Admin |
|---|---|---|---|
| `quote.id/version/status` | ← `Quote` | `QuoteData`, status pending/accepted/declined | `quotationStatus` |
| `baseFare/distanceFare/equipmentFare` | **summed from line items by category** | fare breakdown | – |
| `subtotal/taxPercent/taxAmount/total` | ← | ← | `quotationAmount` |
| `validUntil/sentAt` | ← `expiresAt`, `sentAt` | ← | – |
| `decision/decisionAt/rejectionReason` | **updated from the customer's tap (was phone-only)** | → Accept / Decline | `quotationDecision` |

### Allocation and trip

| Canonical | Operations (writes) | Driver | Customer | Admin |
|---|---|---|---|---|
| `allocation.vehicleId/vehicleNumber/tier` | ← fleet resource | ← `allocatedVehicleId/Name` | ← `vehiclePlate`, `supportType` | ← `assignedAmbulanceId` |
| `allocation.driverId` | **directory ID `AF-DRV-xxx` (Ops used `drv-01…`, Driver used `liam/maya/arjun`)** | ← matched to the signed-in driver | – | ← `assignedDriverId` |
| `allocation.driverName/phone/crewName` | ← | ← crew | ← `driverName` | ← `assignedDriverName` |
| `allocation.driverResponse/At` | ← **was invented by Ops (+60 s); now waits for the driver** | → Accept / Decline | – | – |
| `trip.stage` | ← Active Trips **(was always DISPATCHED)** | → each stage | ← En route / At pickup / … | ← `tripStatus` |
| `trip.lastLocation` + source | ← Active Trips location (GPS / simulated) | → GPS fixes | ← tracker | – |
| `trip.etaMinutes` | → from fleet ETA | – | ← ETA | – |

### Home Care and Rehabilitation

| Canonical | Customer (writes) | Provider (reads, responds) | Operations | Admin |
|---|---|---|---|---|
| `care.category/serviceName` | → | ← `type`, `serviceName` | ← `careRequest.category`, `preferredSpecialty` | ← `serviceLine` |
| `care.routing` | → PROVIDER_POOL / CUSTOMER_SELECTED / CENTRE_DIRECT | ← `routingType` | – | – |
| `care.providerGroup` | → **derived from care type (nurse, doctor, lab, …)** | ← decides which provider type sees it | – | – |
| `care.providerId/Name` | → if the customer chose one | → **set on acceptance** | ← `selectedProviderId/Name` | – |
| `care.rehabCentreId/Name` | → | ← target centre | ← | – |
| `care.visitDate/visitSlot` | → | ← time window; centre can propose a slot | ← | – |
| `care.consent.*` | → requested / granted | – | ← `consent` | ← `consentStatus` |
| `care.providerResponse/At/DeclineReason` | ← shown as Scheduled | → Accept / Decline | ← care status | ← `providerOfferStatus` |
| `care.customerVisibleSummary` | → | ← summary | ← | ← |

### People and places: one ID per thing

| Thing | Before | Now |
|---|---|---|
| Drivers | Driver app `liam/maya/arjun`, Ops `drv-01…07`, Admin `STF-1xx` | `AF-DRV-049/072/108` in `directory.json`, with each app's old ID kept as an alias |
| Vehicles | Driver plate only, Ops `amb-101…`, Admin `AMB-007…` | `VEH-049/072/108` in the Ops fleet and Admin registry, plate = what the driver sees |
| Providers | Customer `dr-arun-kumar-geriatric…`, Provider app `prov-doc-01…`, Ops `prv-01…`, Admin `PRV-1001…` | Customer catalogue IDs are canonical; the Provider app's eight test identities now **are** those people |
| City | Customer + Driver in Hyderabad; Provider, Ops and Admin fixtures in Bengaluru/Mumbai/Delhi | Provider app moved to Hyderabad; directory fleet is Hyderabad. Older Ops/Admin demo rows keep their cities as history. |

---

## 4. Other gaps fixed

- **The Driver could not start an app-created trip.** Trips need pickup and destination coordinates, and the Customer app sent text addresses only. Coordinates are now estimated from Hyderabad localities, and the booking log says so (`COORDINATES_APPROXIMATED`) so Operations can confirm them. Wiring the customer map pin or server geocoding is a next-phase item.
- **Customer cancellation reached nobody.** It now raises a `CUSTOMER_CANCELLATION` exception in the Operations Exceptions queue.
- **Payment confirmation stayed inside the Customer app.** It is now an event on the booking, and Operations' completion details show PAID or DUE.
- **A driver's decline was lost.** It now returns the booking to `ALLOCATION_PENDING`, frees the vehicle, and Operations allocates again.
- **Booking history showed only Operations' own events.** It now also shows customer, driver and provider events.
- **Admin could not see live bookings or the drivers' vehicles.** Admin's registry and fleet now include them, projected without patient name, address or phone (Admin's existing privacy rule).
- **Provider "accept" only worked in debug builds** and the Provider app was blocked in release builds. A shared sign-in session now counts as a valid phase-1 session.
- **Admin pages all showed "Page Not Found" after sign-in** (this was already the case in the upload). Admin's routes were written as full `/admin/...` paths inside a route tree that is already mounted at `/admin/*`, so none of them matched. They are now relative, and the staff sign-in also opens Admin's own session.
- **A real Google Maps API key** was in `web/maps_api_key.local.js` in the upload. It is **not** included in this project. Rotate that key in Google Cloud.

---

## 5. What was still mock in phase 1 (all replaced by the API since)

- **Storage.** Bookings live in browser/device storage (`AfBus` / `afBus.ts`). With everything served from one origin they are shared between apps; on separate phones they are not. The backend replaces exactly three calls: list, upsert and update (plus a realtime subscription).
- **Passwords.** These are fixtures. Move sign-in to the auth service, put the role and subject ID in the token, and enforce the same status-ownership rules on the server.
- **Older demo data.** Each app's original sample bookings are still there for demos. Only bookings created after sign-in travel between apps.
- **Coordinates** are estimated, and **distance and ETA** are approximate.
- **The Ops repository** is wrapped, not rewritten (`opsBusAdapter.ts`). When the API exists, implement `CustomerCareApi` against it and delete the adapter.
