-- Ambulance First: third migration (15 Dec 2026). Run AFTER 002_connect_everything.sql.
-- Adds no tables. Three nullable columns on af_service_requests for the road distance and drive time
-- from pickup to destination, which the API works out from the coordinates when a booking is saved.
-- Additive and idempotent: safe to re-run. One transaction: if any statement fails, nothing changes.

BEGIN;
SET search_path = public;

ALTER TABLE af_service_requests ADD COLUMN IF NOT EXISTS route_distance_km numeric(10,2);
ALTER TABLE af_service_requests ADD COLUMN IF NOT EXISTS route_duration_minutes integer;
ALTER TABLE af_service_requests ADD COLUMN IF NOT EXISTS route_source varchar(20);
ALTER TABLE af_service_requests ADD COLUMN IF NOT EXISTS route_computed_at timestamptz;

ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_service_requests_route_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_service_requests_route_check CHECK (
    (route_distance_km IS NULL OR route_distance_km >= 0)
    AND (route_duration_minutes IS NULL OR route_duration_minutes >= 0)
    AND (route_source IS NULL OR route_source IN ('GOOGLE', 'OSRM', 'STRAIGHT_LINE')));

COMMENT ON COLUMN af_service_requests.route_distance_km IS
    'Road distance pickup -> destination in km, worked out by the API from the coordinates (route_source says how)';
COMMENT ON COLUMN af_service_requests.route_duration_minutes IS 'Expected drive time for route_distance_km';
COMMENT ON COLUMN af_service_requests.route_source IS 'GOOGLE | OSRM (road routing) | STRAIGHT_LINE (fallback estimate)';

COMMIT;
