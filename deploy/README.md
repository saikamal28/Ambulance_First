# Deploying Ambulance First

**First launch on one server: use `deploy/server/` (`server/README.md`).** The rest of this page is for several servers.

Tested on 16 Dec 2026 on one machine in this shape: fresh database from the DB team's schema + migrations 001-006,
the API's limited database role `af_backend`, PgBouncer (transaction pooling), Redis, two API servers with two workers
each, nginx in front serving the production dashboard and spreading API calls. Script: `qa/deploytest.sh`
(project files). Result: 166/166 end-to-end steps, 22/22 security checks, live updates reach a WebSocket on another
server in 34 ms, a rolling restart of both servers under load lost 1 request of 7,154.

## Pieces

| Piece | What | Size for launch | Grows with |
|---|---|---|---|
| Load balancer | nginx (`nginx.conf`) or your cloud's, with TLS | 1 small | - |
| API servers | `backend/` (Dockerfile), stateless, `--workers <cores>` | 2 x 4 vCPU | active users: add servers |
| PgBouncer | `pgbouncer.ini`, transaction mode | 1 small (or with the DB) | - |
| PostgreSQL 16 | DB team's database, migrations 001-006 | 4-8 vCPU, 16-32 GB, SSD | data: read replica, then partitions |
| Redis 7 | live GPS, sign-in limit, live fan-out | 1-2 GB | - |
| File storage | `AF_STORAGE_BACKEND=s3` (needed with 2+ API servers) | S3 / R2 / GCS bucket | - |
| Dashboard | `apps/dashboard`: `VITE_AF_API_BASE_URL=/ npm run build`, serve `dist/` | static | - |

## API settings for several servers
```
AF_DATABASE_URL=postgresql+asyncpg://af_backend:<pw>@<pgbouncer>:6432/ambulance_first
AF_DB_PGBOUNCER=true
AF_DB_LISTEN_URL=postgresql://af_backend:<pw>@<postgres>:5432/ambulance_first   # realtime, direct
AF_REDIS_URL=redis://<redis>:6379/0
AF_STORAGE_BACKEND=s3        # every server must see the same uploaded documents
AF_JWT_SECRET=<same on every server>
AF_DASHBOARD_URL=https://<your domain>   # e-mail links + /privacy, /terms, /delete-account for the stores
AF_API_DOCS=false            # no /docs or /openapi.json on the public server
```
Errors: users only ever see a short message with a reference (for example "quote 3F9A1C0B2D"). The full error is in
the API log under that reference. Errors from the apps and the dashboard arrive in the same log as `af.client`
(release builds print nothing to the browser console).
Behind PgBouncer the API cannot set per-connection limits, so set them once on the role:
`ALTER ROLE af_backend SET statement_timeout = '15s'; ALTER ROLE af_backend SET jit = off;
ALTER ROLE af_backend SET idle_in_transaction_session_timeout = '60s';`

## Release steps
1. DB team runs any new migration. For 006 pick one: `migrations/006_scale_indexes.sql` runs anywhere, including the pgAdmin Query Tool, but briefly blocks writes on each table while its index is built (run it in a quiet hour on a big database); `migrations/online/006_scale_indexes_concurrently.sql` builds the same indexes without blocking writes, but only with psql (`psql -d <db> -f ...`), never pgAdmin.
2. Build and roll out API servers one at a time (nginx skips a server that is restarting).
3. Build the dashboard and copy `dist/`.
4. Smoke check: `curl https://<domain>/health`, sign in on the dashboard, one test booking.

## Watch
`/health` from the load balancer; PostgreSQL `pg_stat_statements` (slowest queries); API error logs;
CPU per API server (add a server above 70%); database connections (`SELECT count(*) FROM pg_stat_activity`).
