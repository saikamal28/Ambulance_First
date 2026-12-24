-- Ambulance First: fifth migration (16 Dec 2026). Run AFTER 004_clinician_refunds_payouts.sql.
-- Adds no tables. Additive and idempotent: safe to re-run. One transaction: if any statement fails, nothing changes.
--
-- What it is for:
--   1. All six Home Care provider types can be registered as professionals: doctor, nurse, lab technician
--      (Lab & Samples), caregiver (Attendant & Caregiver), dietitian, and equipment/medicine delivery.
--      The old values (doctor, nurse, physiotherapist, caregiver, other) all stay allowed.
--   2. A home visit records how many hours the customer booked, so the fare is
--      first-hour fare + (hours - 1) x extra-hour fare.

BEGIN;
SET search_path = public;

-- 1. Professional types --------------------------------------------------------------------------
ALTER TABLE af_healthcare_professionals DROP CONSTRAINT IF EXISTS af_professional_type_check;
ALTER TABLE af_healthcare_professionals ADD CONSTRAINT af_professional_type_check CHECK (professional_type IN (
    'doctor', 'nurse', 'physiotherapist', 'caregiver', 'other', 'lab_technician', 'dietitian', 'equipment_delivery'));

-- 2. Hours booked for a home visit ----------------------------------------------------------------
ALTER TABLE af_care_requests ADD COLUMN IF NOT EXISTS visit_hours smallint;
ALTER TABLE af_care_requests DROP CONSTRAINT IF EXISTS af_care_requests_visit_hours_check;
ALTER TABLE af_care_requests ADD CONSTRAINT af_care_requests_visit_hours_check
    CHECK (visit_hours IS NULL OR visit_hours BETWEEN 1 AND 24);
COMMENT ON COLUMN af_care_requests.visit_hours IS
    'Hours booked; fare = first-hour fare + (visit_hours - 1) x extra-hour fare of the chosen professional';

-- 3. Rights for the API's database user (same as 001 section 10) -----------------------------------
DO $grants$
DECLARE
    app_role text := 'af_backend';
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
        RAISE NOTICE 'Role % does not exist: create it, then re-run this file.', app_role;
        RETURN;
    END IF;
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO %I', app_role);
END
$grants$;

COMMIT;
