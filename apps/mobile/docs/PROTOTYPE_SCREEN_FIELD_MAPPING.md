# Prototype-to-Flutter screen and field coverage

This project is a Flutter/Dart conversion of the uploaded Ambulance First Driver App prototype. It intentionally follows the prototype's screen set and operational fields rather than adding new business modules from separate documentation.

## Screens
1. Staff Sign-In — Driver Email / Staff ID, Secure Password, sign-in action, support link.
2. Location Gate — live dispatch pairing, crew safety/SOS gateway, location permission, simulated GPS demo continuation.
3. Home — duty status, shift telemetry, current assignment/trip, location sharing, GPS freshness, vehicle readiness, quick actions, SOS.
4. Assignments — Pending/Accepted/All filters, search by booking ref/clinic, assignment list, pickup/destination and assigned/requested times.
5. Assignment Detail — booking reference, service type, priority, pickup and destination names/sublabels/addresses/contacts, patient name/age/mobility/precautions/equipment, vehicle/crew, special dispatch note, requested time, decline reason and optional note, accept/decline actions.
6. Active Trip — trip stage progression, route/map view, pickup/destination, patient/crew, timeline, voice guidance, quick contacts and SOS warning.
7. Clinical Handover — receiving staff name, handover note, patient transfer, vitals/telemetry, equipment retrieval, linen/vehicle checks, completion action.
8. Trip History — history list, search, trip log detail, route, patient, duration, milestones and customer feedback state.
9. Driver Profile — driver ID/contact/licence/expiry/experience, ambulance/plate/crew, supported service/ratings, preferences, inventory shortcut, help, sign out/delete account UI.
10. Vehicle Inventory — equipment and medicine availability checklist, inspection state, quantities/serial/expiry/notes, ALS drug formulary audit, unavailable-item review description and local-only submission.
11. Location Status — GPS freshness, hardware accuracy, speed, latitude/longitude, provider mode, refresh and simulated GPS.
12. Help & Dispatch Protocols — dispatch support and driver guidance.

## Prototype-only behaviour
Login, assignment decisions, trip state, checklist and SOS are prototype/local interactions unless connected to a real backend. The SOS UI is not an emergency alert service. Location permission alone does not publish background GPS. No Supabase or dispatch integration is claimed.
