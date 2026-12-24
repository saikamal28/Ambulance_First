-- Ambulance First: second migration (14 Dec 2026). Run AFTER 001_backend_support.sql.
-- Adds no tables. Only new columns on tables that exist, and two more kinds of Operations record.
-- Additive and idempotent: safe to re-run. One transaction: if any statement fails, nothing changes.
--
-- What it is for:
--   1. Driver SOS alerts and vehicle inventory checks reach Operations (af_ops_records kinds SOS, VEHICLE_CHECK).
--   2. Push notifications: the phone's push token is kept on its sign-in session (af_refresh_tokens).
--   3. Document uploads: verification documents are linked to the application and, for doctors and nurses,
--      to the professional (af_documents).
--   4. Online payment: the Razorpay payment link, and who recorded a cash or offline payment (af_payments).

BEGIN;
SET search_path = public;

-- 1. Operations record kinds ------------------------------------------------------------------------
ALTER TABLE af_ops_records DROP CONSTRAINT IF EXISTS af_ops_records_kind_check;
ALTER TABLE af_ops_records ADD CONSTRAINT af_ops_records_kind_check CHECK (kind IN ('BOOKING_OPS', 'CALL_LOG', 'QUOTE',
    'ALLOCATION', 'PROVIDER_OFFER', 'EXCEPTION', 'FLEET_CASE', 'TIMELINE_EVENT', 'NOTIFICATION', 'DRAFT',
    'VERIFICATION_APPLICATION', 'MEDICINE_AUDIT', 'PRICING_VERSION', 'PROVIDER_PROFILE', 'VERIFICATION_SUBJECT',
    'SOS', 'VEHICLE_CHECK'));

-- 2. Push notifications: one push token per signed-in phone ---------------------------------------
--    Signing out (revoked_at) stops pushes to that phone. The token moves to the new row when the session rotates.
ALTER TABLE af_refresh_tokens
    ADD COLUMN IF NOT EXISTS push_token      text,
    ADD COLUMN IF NOT EXISTS push_platform   varchar(10) CHECK (push_platform IS NULL OR push_platform IN ('android', 'ios', 'web')),
    ADD COLUMN IF NOT EXISTS push_updated_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_af_refresh_tokens_push ON af_refresh_tokens (user_id)
    WHERE push_token IS NOT NULL AND revoked_at IS NULL;

-- 3. Documents uploaded through a verification link ------------------------------------------------
--    af_documents keeps exactly one of provider_id / driver_id / ambulance_id (its existing rule). A doctor's or
--    nurse's document is filed under their provider and also names the professional.
ALTER TABLE af_documents
    ADD COLUMN IF NOT EXISTS professional_id  uuid REFERENCES af_healthcare_professionals(id),
    ADD COLUMN IF NOT EXISTS verification_ref varchar(80),   -- the verification application, e.g. APP-2026-00012345
    ADD COLUMN IF NOT EXISTS requirement_key  varchar(80),   -- which required document this file answers
    ADD COLUMN IF NOT EXISTS document_number  varchar(100),
    ADD COLUMN IF NOT EXISTS issuer           varchar(150),
    ADD COLUMN IF NOT EXISTS expiry_date      date;
CREATE INDEX IF NOT EXISTS idx_af_documents_verification ON af_documents (verification_ref);

-- 4. Payments --------------------------------------------------------------------------------------
ALTER TABLE af_payments
    ADD COLUMN IF NOT EXISTS payment_link_url text,          -- Razorpay payment link the customer opens
    ADD COLUMN IF NOT EXISTS recorded_by      uuid REFERENCES af_users(id),  -- staff who recorded a cash/offline payment
    ADD COLUMN IF NOT EXISTS notes            text;
CREATE INDEX IF NOT EXISTS idx_af_payments_booking ON af_payments (booking_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_af_payments_gateway_order ON af_payments (gateway_provider, gateway_order_id);

-- 5. Rights for the API's database user (same as 001 section 10; the new columns are covered by it) --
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
