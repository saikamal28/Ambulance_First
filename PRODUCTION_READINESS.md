# Production readiness review (21 Dec 2026)

## Verdict
The core product is solid. Every API route the apps call exists. The booking contract matches end to end: a live run
of customer → Operations → supervisor → driver → review passes for both the dashboard and the Flutter app.
The gaps were in staff tooling, deployment and production safety. They are fixed below.
**Ready for production once the "Before go-live" list is done.** Most of that list is configuration and keys.

## Test results after the fixes
- Backend: 189 tests pass (pytest on real PostgreSQL 16). The only one left out needs an SSL-enabled server.
- Dashboard: `tsc -b` is clean. 29 unit tests and 3 live API tests pass. The production build works.
- Flutter: 83 tests pass, plus the live API test. `flutter analyze` reports no errors or warnings. Its only output is
  91 infos, because Flutter 3.50 deprecates `package:flutter/material.dart`.

## Gaps found and fixed
| # | Gap | Fix |
|---|---|---|
| 1 | Customers, drivers and providers raise support tickets, but staff had no screen for them. Staff could not change a ticket's status, and nobody was notified of new tickets or replies. | API: `GET /api/v1/support-tickets?status=active\|done\|<status>&mine=true`, and `PATCH /api/v1/support-tickets/{id}` to set status or assign to me. Every change is written to `af_support_ticket_history`. Operations is notified of new tickets. The customer is notified of staff replies and of resolution. A customer reply re-opens a resolved ticket. Dashboard: new **Ops → Support Tickets** page. |
| 2 | The README promised that Operations can hide abusive driver reviews, but there was no UI and no way to list reviews across the fleet. | API: `GET /api/v1/reviews` (filters: 1–2 stars, with a comment, hidden). Dashboard: new **Ops → Driver Reviews** page. Hiding needs a reason, and a hidden review can be restored. |
| 3 | Docker compose ran 2+ API replicas that each kept uploads on their own disk. A document uploaded on one replica gave a 404 on the others, and uploads were lost when a container was rebuilt. | Shared `uploads` volume. Use `AF_STORAGE_BACKEND=s3` when you run on more than one host. |
| 4 | nginx passed on the X-Forwarded-For header that the client sent, and uvicorn trusts it. An attacker could bypass the per-IP sign-in throttle by sending a fake IP. | nginx now sets `X-Forwarded-For $remote_addr` in both configs. Behind a cloud load balancer, use nginx `real_ip` with the load balancer's address range. |
| 5 | `.env.example` set `AF_LIVE_LOCATION_TTL_SECONDS=120`. The Driver app sends a fix every 120 s, so drivers kept dropping off the live map. | Set to 300, which matches the code default. |
| 6 | Nothing stopped a server from going live with development settings (any localhost page allowed, API docs public, console e-mail, localhost links in e-mails). | New `AF_ENVIRONMENT=production`. With it, the API refuses to start on unsafe settings and logs warnings for risky ones: public OSM servers, local storage, no Redis. Compose sets it. |
| 7 | AI Studio prompts, PRDs, screenshots and a zip were inside `apps/dashboard/public/`, so they were published on the live site. | Moved to `apps/dashboard/docs/aistudio-source/`. |
| 8 | An unused Supabase client and dependency, plus a dashboard README that still described mock data and demo passwords. | Removed both and rewrote the README. |
| 9 | The pgbouncer image used `:latest`. | Pinned. |

## Before go-live (needs you, not code)
1. Rotate the Google Maps key named in the root README. It was exposed earlier.
2. Server `.env`: set `AF_ENVIRONMENT=production`, a strong `AF_JWT_SECRET`, `AF_CORS_ORIGINS` with your https domains, `AF_DASHBOARD_URL=https://…`, and SMTP settings.
3. Maps: the free OSM servers forbid production use. Set `AF_GEO_PROVIDER=google` with a server key, or point to your own Nominatim/OSRM servers and a paid tile provider.
4. Keys for Razorpay (with webhook secret) and Firebase (FCM), if you want online payments and push notifications.
5. TLS in front of nginx, and daily PostgreSQL backups (plus the uploads volume or S3 bucket).
6. Run migrations 001–006 on the production database, then `scripts/bootstrap.py` once.

## Recommended later (not blocking)
- The dashboard ships as one 1.29 MB JS bundle. Lazy-load the Ops pages to speed up the first load.
- Migrate the Flutter imports off the deprecated `material.dart` when you move to Flutter 3.50+.
- Add a sidebar badge showing the number of open tickets.
