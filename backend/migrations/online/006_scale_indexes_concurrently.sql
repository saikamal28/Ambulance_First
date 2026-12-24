-- Ambulance First: sixth migration, ONLINE variant for a live production database (16 Dec 2026).
-- Same indexes as ../006_scale_indexes.sql; run ONE of the two, not both.
-- Run it with psql only:  psql -d <database> -f migrations/online/006_scale_indexes_concurrently.sql
-- It does NOT work in the pgAdmin Query Tool (pgAdmin wraps the script in a transaction: SQL state 25001).
-- Adds indexes only: no tables, no columns, no data change. Idempotent: safe to re-run.
--
-- Why: tested against a copy of the database with 15 lakh customers and 30 lakh bookings. Without these, the
-- Operations booking list read all 30 lakh bookings on every refresh (0.4 s of database CPU each time, which slowed
-- every other user), a phone-number lookup read all 15 lakh users, and every new booking read all 15 lakh user roles to
-- find the operators to notify.
--
-- Uses CREATE INDEX CONCURRENTLY so the live tables stay readable and writable while it runs. That cannot run inside
-- a transaction, so this file has no BEGIN/COMMIT. On a large database each index can take a few minutes. If one is
-- interrupted it is left "invalid"; re-running this file drops and rebuilds it.
SET search_path = public;

DO $fix$
DECLARE r record;
BEGIN
    FOR r IN SELECT c.relname FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
             WHERE NOT i.indisvalid AND c.relname IN ('idx_af_requests_created', 'idx_af_requests_customer_created',
                   'idx_af_requests_workflow_created', 'idx_af_trip_assignments_driver', 'idx_af_users_phone', 'idx_af_user_roles_role')
    LOOP
        EXECUTE format('DROP INDEX IF EXISTS %I', r.relname);
    END LOOP;
END
$fix$;

-- Operations and Admin booking lists: newest first.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_af_requests_created ON af_service_requests (created_at DESC);
-- A customer's own bookings, newest first.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_af_requests_customer_created ON af_service_requests (customer_id, created_at DESC);
-- Booking lists filtered by status (queues), newest first.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_af_requests_workflow_created ON af_service_requests (workflow_status, created_at DESC);
-- A driver's own trips.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_af_trip_assignments_driver ON af_trip_assignments (driver_id, assignment_status);
-- Telephone booking: find the caller's account by phone.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_af_users_phone ON af_users (phone) WHERE phone IS NOT NULL;
-- Staff of one role (who to notify about a new booking): without it every booking read all 15 lakh customer roles.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_af_user_roles_role ON af_user_roles (role_id, user_id);

ANALYZE af_service_requests;
ANALYZE af_user_roles;
ANALYZE af_trip_assignments;
ANALYZE af_users;
