-- Ambulance First: sixth migration (16 Dec 2026). Run AFTER 005_provider_types_visit_fares.sql.
-- Adds indexes only: no tables, no columns, no data change. Idempotent: safe to re-run.
--
-- Why: tested against a copy of the database with 15 lakh customers and 30 lakh bookings. Without these, the
-- Operations booking list read all 30 lakh bookings on every refresh (0.4 s of database CPU each time, which slowed
-- every other user), a phone-number lookup read all 15 lakh users, and every new booking read all 15 lakh user roles to
-- find the operators to notify.
--
-- Runs as one script anywhere, including the pgAdmin Query Tool (it is all one transaction: all indexes or none).
-- Lock: while each index is built, the table it is on can be read but not written (new bookings, sign-ups wait).
-- On today's database that is under a second. With lakhs of bookings it can take minutes, so on a busy live database
-- run it in a quiet hour, or use online/006_scale_indexes_concurrently.sql with psql instead (no write lock).
-- Run ONE of the two files, not both (running both is harmless: IF NOT EXISTS skips what is already there).
BEGIN;
SET LOCAL search_path = public;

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
CREATE INDEX IF NOT EXISTS idx_af_requests_created ON af_service_requests (created_at DESC);
-- A customer's own bookings, newest first.
CREATE INDEX IF NOT EXISTS idx_af_requests_customer_created ON af_service_requests (customer_id, created_at DESC);
-- Booking lists filtered by status (queues), newest first.
CREATE INDEX IF NOT EXISTS idx_af_requests_workflow_created ON af_service_requests (workflow_status, created_at DESC);
-- A driver's own trips.
CREATE INDEX IF NOT EXISTS idx_af_trip_assignments_driver ON af_trip_assignments (driver_id, assignment_status);
-- Telephone booking: find the caller's account by phone.
CREATE INDEX IF NOT EXISTS idx_af_users_phone ON af_users (phone) WHERE phone IS NOT NULL;
-- Staff of one role (who to notify about a new booking): without it every booking read all 15 lakh customer roles.
CREATE INDEX IF NOT EXISTS idx_af_user_roles_role ON af_user_roles (role_id, user_id);

ANALYZE af_service_requests;
ANALYZE af_user_roles;
ANALYZE af_trip_assignments;
ANALYZE af_users;

COMMIT;
