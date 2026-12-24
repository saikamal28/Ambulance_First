-- Ambulance First: fourth migration (16 Dec 2026). Run AFTER 003_route_distance.sql.
-- Adds no tables. Additive and idempotent: safe to re-run. One transaction: if any statement fails, nothing changes.
--
-- What it is for:
--   1. Home visits remember WHICH doctor or nurse the customer chose (or who accepted), not only their
--      provider organisation, so Operations, the customer and the provider all see the clinician's name,
--      and one clinician cannot be booked twice for the same visit slot.
--   2. Refunds use the existing af_refunds table; these columns record who approved them and the method.
--   3. Provider payouts (money Ambulance First passes on to a home-care provider for completed visits) are
--      kept as Operations records of the new kind PROVIDER_PAYOUT.

BEGIN;
SET search_path = public;

-- 1. The clinician chosen for a home visit --------------------------------------------------------
ALTER TABLE af_care_requests
    ADD COLUMN IF NOT EXISTS selected_professional_id uuid REFERENCES af_healthcare_professionals(id);
CREATE INDEX IF NOT EXISTS idx_af_care_requests_professional_slot
    ON af_care_requests (selected_professional_id, visit_date, visit_slot)
    WHERE selected_professional_id IS NOT NULL;
COMMENT ON COLUMN af_care_requests.selected_professional_id IS
    'The doctor/nurse the customer chose (Home Services), or the clinician who accepted a pool request';

-- 2. Refunds -------------------------------------------------------------------------------------
ALTER TABLE af_refunds
    ADD COLUMN IF NOT EXISTS approved_by   uuid REFERENCES af_users(id),
    ADD COLUMN IF NOT EXISTS refund_method varchar(30),   -- razorpay | cash | upi | bank_transfer | other
    ADD COLUMN IF NOT EXISTS notes         text;
CREATE INDEX IF NOT EXISTS idx_af_refunds_payment ON af_refunds (payment_id, created_at DESC);

-- 3. Operations record kinds (adds PROVIDER_PAYOUT) -----------------------------------------------
ALTER TABLE af_ops_records DROP CONSTRAINT IF EXISTS af_ops_records_kind_check;
ALTER TABLE af_ops_records ADD CONSTRAINT af_ops_records_kind_check CHECK (kind IN ('BOOKING_OPS', 'CALL_LOG', 'QUOTE',
    'ALLOCATION', 'PROVIDER_OFFER', 'EXCEPTION', 'FLEET_CASE', 'TIMELINE_EVENT', 'NOTIFICATION', 'DRAFT',
    'VERIFICATION_APPLICATION', 'MEDICINE_AUDIT', 'PRICING_VERSION', 'PROVIDER_PROFILE', 'VERIFICATION_SUBJECT',
    'SOS', 'VEHICLE_CHECK', 'PROVIDER_PAYOUT'));

-- 4. Rights for the API's database user (same as 001 section 10) -----------------------------------
DO $grants$
DECLARE
    app_role text := 'af_backend';
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
        RAISE NOTICE 'Role % does not exist: create it, then re-run this file.', app_role;
        RETURN;
    END IF;
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO %I', app_role);
    EXECUTE format('GRANT DELETE ON af_customer_addresses, af_ops_records TO %I', app_role);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', app_role);
END
$grants$;

COMMIT;
