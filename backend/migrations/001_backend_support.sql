-- Ambulance First: schema additions needed by the FastAPI backend (v5, 14 Dec 2026).
-- v5 keeps new tables to 6 (35 -> 41): password-reset links share af_refresh_tokens, the booking timeline uses
-- af_audit_logs, driver ratings and the latest driver position are columns on af_trips and af_drivers, exceptions are
-- af_ops_records rows, and three tables nothing used yet are left out (quote items, rehab appointments, push devices).
-- Applies on top of Ambulance_First_Schema.sql. Additive only: no existing column is dropped or renamed.
-- Each statement is idempotent (IF NOT EXISTS / DROP CONSTRAINT IF EXISTS), so the file can be re-run.
-- Priorities: P0 = needed for sign-in and the booking flow; P1 = needed for full app parity; P2 = recommended.

BEGIN;
SET search_path = public;

-- =====================================================================
-- 1. AUTHENTICATION (P0)
-- =====================================================================

-- 1.1 Password hashes. Kept out of af_users so profile queries never touch them.
CREATE TABLE IF NOT EXISTS af_user_credentials (
    user_id             uuid PRIMARY KEY REFERENCES af_users(id) ON DELETE CASCADE,
    password_hash       text NOT NULL,                       -- bcrypt / argon2id string, never plain text
    password_algo       varchar(20) NOT NULL DEFAULT 'bcrypt',
    password_updated_at timestamptz NOT NULL DEFAULT now(),
    failed_login_count  integer NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
    locked_until        timestamptz,
    last_login_at       timestamptz,
    must_change_password boolean NOT NULL DEFAULT false,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

-- 1.2 Sign-in sessions and password-reset links (P0). Only a SHA-256 hash of each token is stored.
--     token_type 'refresh': a signed-in session (rotated on every use). 'reset': an e-mailed password-reset link,
--     valid once (revoked_at is set when used) and for 30 minutes.
CREATE TABLE IF NOT EXISTS af_refresh_tokens (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES af_users(id) ON DELETE CASCADE,
    token_type   varchar(10) NOT NULL DEFAULT 'refresh' CHECK (token_type IN ('refresh', 'reset')),
    token_hash   text NOT NULL UNIQUE,
    surface      varchar(20) CHECK (surface IS NULL OR surface IN ('mobile', 'dashboard')),
    issued_at    timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL,
    revoked_at   timestamptz,
    replaced_by  uuid REFERENCES af_refresh_tokens(id),
    user_agent   text,
    ip_address   inet,
    CONSTRAINT af_refresh_expiry_check CHECK (expires_at > issued_at),
    CONSTRAINT af_refresh_surface_check CHECK (token_type = 'reset' OR surface IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_af_refresh_tokens_user ON af_refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_af_refresh_tokens_reset ON af_refresh_tokens (user_id, issued_at DESC) WHERE token_type = 'reset';

-- 1.3 Case-insensitive unique e-mail (af_users_email_key is case-sensitive: A@x.com and a@x.com could both exist).
CREATE UNIQUE INDEX IF NOT EXISTS idx_af_users_email_lower ON af_users (lower(email)) WHERE email IS NOT NULL;

-- 1.4 Password reset links: rows of af_refresh_tokens with token_type 'reset' (see 1.2).

-- =====================================================================
-- 2. PEOPLE AND ORGANISATIONS
-- =====================================================================

-- 2.1 Which users act for which provider (P0). Today only doctors/nurses can be linked
--     (af_healthcare_professionals.user_id); lab, attendant, dietitian, equipment, rehab-centre
--     and organisation staff accounts have no link to af_providers at all.
CREATE TABLE IF NOT EXISTS af_provider_members (
    provider_id  uuid NOT NULL REFERENCES af_providers(id) ON DELETE CASCADE,
    user_id      uuid NOT NULL REFERENCES af_users(id) ON DELETE CASCADE,
    member_role  varchar(30) NOT NULL DEFAULT 'staff'
                 CHECK (member_role IN ('owner', 'manager', 'staff', 'practitioner')),
    is_active    boolean NOT NULL DEFAULT true,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (provider_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_af_provider_members_user ON af_provider_members (user_id);

-- 2.2 Provider group used by the Provider app to decide who sees a home-care request (P0).
ALTER TABLE af_providers ADD COLUMN IF NOT EXISTS provider_group varchar(30);
ALTER TABLE af_providers DROP CONSTRAINT IF EXISTS af_provider_group_check;
ALTER TABLE af_providers ADD CONSTRAINT af_provider_group_check CHECK (provider_group IS NULL OR provider_group IN
    ('doctor', 'nurse', 'lab', 'attendant', 'dietitian', 'equipment', 'rehabilitation', 'ambulance_fleet', 'operations'));

-- 2.3 Professional types the apps use but the CHECK refuses (P1).
ALTER TABLE af_healthcare_professionals DROP CONSTRAINT IF EXISTS af_professional_type_check;
ALTER TABLE af_healthcare_professionals ADD CONSTRAINT af_professional_type_check CHECK (professional_type IN
    ('doctor', 'nurse', 'physiotherapist', 'caregiver', 'lab_technician', 'attendant', 'dietitian', 'equipment_technician', 'other'));

-- 2.4 Human-readable codes shown in every app (P1): AF-DRV-049, VEH-049, CUS-1001, provider slugs.
ALTER TABLE af_drivers            ADD COLUMN IF NOT EXISTS driver_code   varchar(30);
ALTER TABLE af_ambulances         ADD COLUMN IF NOT EXISTS vehicle_code  varchar(30);
ALTER TABLE af_customer_profiles  ADD COLUMN IF NOT EXISTS customer_code varchar(30);
ALTER TABLE af_providers          ADD COLUMN IF NOT EXISTS provider_code varchar(80);
CREATE UNIQUE INDEX IF NOT EXISTS idx_af_drivers_code    ON af_drivers (driver_code)             WHERE driver_code IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_af_ambulances_code ON af_ambulances (vehicle_code)         WHERE vehicle_code IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_af_customers_code  ON af_customer_profiles (customer_code) WHERE customer_code IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_af_providers_code  ON af_providers (provider_code)         WHERE provider_code IS NOT NULL;

-- 2.5 Ambulance display data used by Operations' fleet board (P1).
--     Oxygen / ventilator / cardiac-monitor flags go in the existing equipment_details jsonb:
--     {"oxygen": true, "ventilator": true, "cardiac_monitor": true}
ALTER TABLE af_ambulances ADD COLUMN IF NOT EXISTS display_name  varchar(120);   -- "Ambulance Unit 4 (ALS)"
ALTER TABLE af_ambulances ADD COLUMN IF NOT EXISTS base_location varchar(150);   -- "Banjara Hills"
ALTER TABLE af_ambulances ADD COLUMN IF NOT EXISTS base_city     varchar(100);   -- "Hyderabad"
ALTER TABLE af_ambulances DROP CONSTRAINT IF EXISTS af_ambulance_type_check;
ALTER TABLE af_ambulances ADD CONSTRAINT af_ambulance_type_check CHECK (ambulance_type IN
    ('BASIC', 'BLS', 'ALS', 'ICU', 'VENTILATOR', 'NEONATAL', 'MORTUARY', 'AIR', 'TRAIN'));

-- =====================================================================
-- 3. SERVICE REQUESTS = the booking the apps share (P0)
-- =====================================================================

-- 3.1 Service line on the service type (TRANSPORT / HOME_CARE / REHABILITATION).
ALTER TABLE af_service_types ADD COLUMN IF NOT EXISTS service_line varchar(20);
ALTER TABLE af_service_types DROP CONSTRAINT IF EXISTS af_service_line_check;
ALTER TABLE af_service_types ADD CONSTRAINT af_service_line_check CHECK (service_line IS NULL OR service_line IN
    ('TRANSPORT', 'HOME_CARE', 'REHABILITATION'));

-- 3.2 Intake, priority, tier, caller, fuller addresses, cancellation, escalation, optimistic locking.
ALTER TABLE af_service_requests
    ADD COLUMN IF NOT EXISTS workflow_status            varchar(40) NOT NULL DEFAULT 'NEW',
    ADD COLUMN IF NOT EXISTS priority                   varchar(10) NOT NULL DEFAULT 'MEDIUM',
    ADD COLUMN IF NOT EXISTS is_urgent                  boolean     NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS requested_tier             varchar(20),
    ADD COLUMN IF NOT EXISTS confirmed_tier             varchar(20),
    ADD COLUMN IF NOT EXISTS intake_source              varchar(30) NOT NULL DEFAULT 'CUSTOMER_APP',
    ADD COLUMN IF NOT EXISTS created_by                 uuid REFERENCES af_users(id),
    ADD COLUMN IF NOT EXISTS caller_name                varchar(150),
    ADD COLUMN IF NOT EXISTS caller_phone               varchar(20),
    ADD COLUMN IF NOT EXISTS caller_relationship        varchar(60),
    ADD COLUMN IF NOT EXISTS pickup_name                varchar(200),
    ADD COLUMN IF NOT EXISTS pickup_city                varchar(100),
    ADD COLUMN IF NOT EXISTS pickup_pincode             varchar(15),
    ADD COLUMN IF NOT EXISTS pickup_landmark            varchar(255),
    ADD COLUMN IF NOT EXISTS pickup_contact_phone       varchar(20),
    ADD COLUMN IF NOT EXISTS destination_name           varchar(200),
    ADD COLUMN IF NOT EXISTS destination_city           varchar(100),
    ADD COLUMN IF NOT EXISTS destination_pincode        varchar(15),
    ADD COLUMN IF NOT EXISTS destination_landmark       varchar(255),
    ADD COLUMN IF NOT EXISTS destination_contact_phone  varchar(20),
    ADD COLUMN IF NOT EXISTS coordinates_source         varchar(20),
    ADD COLUMN IF NOT EXISTS estimated_distance_km      numeric(10,2),
    ADD COLUMN IF NOT EXISTS cancellation_requested_at  timestamptz,
    ADD COLUMN IF NOT EXISTS cancellation_reason        text,
    ADD COLUMN IF NOT EXISTS cancelled_at               timestamptz,
    ADD COLUMN IF NOT EXISTS cancelled_by               uuid REFERENCES af_users(id),
    ADD COLUMN IF NOT EXISTS escalated_at               timestamptz,
    ADD COLUMN IF NOT EXISTS escalation_reason          text,
    ADD COLUMN IF NOT EXISTS revision                   integer NOT NULL DEFAULT 1;

ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_request_workflow_status_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_request_workflow_status_check CHECK (workflow_status IN (
    'NEW', 'CUSTOMER_CARE_CONTACT_PENDING', 'CUSTOMER_CARE_CONTACTED', 'VERIFICATION_PENDING', 'READY_FOR_QUOTE',
    'QUOTE_DRAFT', 'QUOTE_SENT', 'CUSTOMER_ACCEPTED', 'CUSTOMER_REJECTED', 'EXPIRED', 'ALLOCATION_PENDING',
    'ALLOCATED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION', 'COMPLETED',
    'CANCELLED', 'ESCALATED', 'CARE_COORDINATION_PENDING', 'CARE_OFFERED', 'CARE_SCHEDULED',
    'CARE_VISIT_IN_PROGRESS', 'CARE_COMPLETED', 'CARE_EXCEPTION'));
ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_request_priority_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_request_priority_check CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'));
ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_request_tier_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_request_tier_check CHECK (
    (requested_tier IS NULL OR requested_tier IN ('BLS', 'ALS', 'ICU', 'NEONATAL', 'UNSURE')) AND
    (confirmed_tier IS NULL OR confirmed_tier IN ('BASIC', 'BLS', 'ALS', 'ICU', 'VENTILATOR', 'NEONATAL')));
ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_request_intake_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_request_intake_check CHECK (intake_source IN
    ('CUSTOMER_APP', 'PHONE_CALL', 'CHAT', 'HOSPITAL_PORTAL', 'TELEPHONE_INTAKE'));
ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_request_coords_source_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_request_coords_source_check CHECK (coordinates_source IS NULL OR
    coordinates_source IN ('MAP_PIN', 'GEOCODED', 'ESTIMATED', 'OPS_CONFIRMED'));
ALTER TABLE af_service_requests DROP CONSTRAINT IF EXISTS af_request_revision_check;
ALTER TABLE af_service_requests ADD CONSTRAINT af_request_revision_check CHECK (revision >= 1);
CREATE INDEX IF NOT EXISTS idx_af_requests_workflow ON af_service_requests (workflow_status);
CREATE INDEX IF NOT EXISTS idx_af_requests_updated  ON af_service_requests (updated_at DESC);

-- 3.3 Reference numbers AF-YYYY-NNNNNN (request_number) without a race between two app servers.
CREATE SEQUENCE IF NOT EXISTS af_request_number_seq START WITH 1;

-- 3.4 Patient and clinical needs: one row per request. Separate table because it is health data
--     (the patient is often not the customer, e.g. a son booking for his father).
CREATE TABLE IF NOT EXISTS af_request_patients (
    request_id               uuid PRIMARY KEY REFERENCES af_service_requests(id) ON DELETE CASCADE,
    patient_name             varchar(150) NOT NULL,
    age_years                integer CHECK (age_years IS NULL OR (age_years >= 0 AND age_years <= 130)),
    gender                   varchar(10) CHECK (gender IS NULL OR gender IN ('Male', 'Female', 'Other')),
    relationship_to_customer varchar(60),
    condition_summary        text,
    mobility                 varchar(30) CHECK (mobility IS NULL OR mobility IN
                             ('Walking', 'Wheelchair', 'Bedridden', 'Stretcher Required', 'UNKNOWN')),
    conscious_state          varchar(20) CHECK (conscious_state IS NULL OR conscious_state IN
                             ('Alert', 'Drowsy', 'Unconscious', 'Unknown')),
    breathing_difficulty     boolean,
    oxygen_required          boolean NOT NULL DEFAULT false,
    oxygen_method            varchar(10) CHECK (oxygen_method IS NULL OR oxygen_method IN ('NASAL', 'MASK', 'UNSURE')),
    ventilator_required      boolean NOT NULL DEFAULT false,
    doctor_required          boolean NOT NULL DEFAULT false,
    paramedic_required       boolean NOT NULL DEFAULT false,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now()
);

-- 3.5 Booking timeline shown in every app (BOOKING_CREATED, QUOTE_ACCEPTED, PAYMENT_CONFIRMED, ...).
--     No new table: rows of af_audit_logs with entity_type = 'booking_timeline', entity_id and request_id = the
--     request's id, action_type = the event, new_data = {actorRole, from, to, note, data}. Read through the existing
--     index idx_af_audit_entity (entity_type, entity_id).

-- =====================================================================
-- 4. QUOTES (P0)
-- =====================================================================
ALTER TABLE af_quotations
    ADD COLUMN IF NOT EXISTS version          integer NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS tier             varchar(20),
    ADD COLUMN IF NOT EXISTS distance_km      numeric(10,2),
    ADD COLUMN IF NOT EXISTS base_fare        numeric(12,2),
    ADD COLUMN IF NOT EXISTS distance_fare    numeric(12,2),
    ADD COLUMN IF NOT EXISTS equipment_fare   numeric(12,2),
    ADD COLUMN IF NOT EXISTS subtotal         numeric(12,2),
    ADD COLUMN IF NOT EXISTS tax_percent      numeric(5,2),
    ADD COLUMN IF NOT EXISTS tax_amount       numeric(12,2),
    ADD COLUMN IF NOT EXISTS sent_at          timestamptz,
    ADD COLUMN IF NOT EXISTS decided_at       timestamptz,
    ADD COLUMN IF NOT EXISTS decided_by       uuid REFERENCES af_users(id),
    ADD COLUMN IF NOT EXISTS rejection_reason text,
    ADD COLUMN IF NOT EXISTS created_by       uuid REFERENCES af_users(id);
-- quoted_amount stays the total payable (subtotal + tax).
ALTER TABLE af_quotations DROP CONSTRAINT IF EXISTS af_quotation_status_check;
ALTER TABLE af_quotations ADD CONSTRAINT af_quotation_status_check CHECK (quotation_status IN
    ('pending', 'submitted', 'accepted', 'rejected', 'expired', 'withdrawn', 'superseded'));
ALTER TABLE af_quotations DROP CONSTRAINT IF EXISTS af_quotation_tier_check;
ALTER TABLE af_quotations ADD CONSTRAINT af_quotation_tier_check CHECK (tier IS NULL OR tier IN
    ('BASIC', 'BLS', 'ALS', 'ICU', 'VENTILATOR', 'NEONATAL'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_af_quotations_request_version ON af_quotations (request_id, provider_id, version);

-- =====================================================================
-- 5. ALLOCATION, TRIP AND LIVE LOCATION
-- =====================================================================

-- 5.1 Driver's answer to an allocation, and the crew on board (P0/P1).
ALTER TABLE af_trip_assignments
    ADD COLUMN IF NOT EXISTS driver_response_at timestamptz,
    ADD COLUMN IF NOT EXISTS decline_reason     text,
    ADD COLUMN IF NOT EXISTS crew_name          varchar(150),
    ADD COLUMN IF NOT EXISTS crew_phone         varchar(20);

-- 5.2 "Arrived at destination" stage and ETA (P0).
ALTER TABLE af_trips
    ADD COLUMN IF NOT EXISTS arrived_at_destination_at timestamptz,
    ADD COLUMN IF NOT EXISTS eta_minutes               integer CHECK (eta_minutes IS NULL OR eta_minutes >= 0),
    ADD COLUMN IF NOT EXISTS eta_updated_at            timestamptz;
ALTER TABLE af_trips DROP CONSTRAINT IF EXISTS af_trip_status_check;
ALTER TABLE af_trips ADD CONSTRAINT af_trip_status_check CHECK (trip_status IN
    ('assigned', 'driver_en_route', 'arrived_at_pickup', 'patient_onboard', 'in_progress',
     'arrived_at_destination', 'completed', 'cancelled'));
ALTER TABLE af_trip_status_history DROP CONSTRAINT IF EXISTS af_trip_history_status_check;
ALTER TABLE af_trip_status_history ADD CONSTRAINT af_trip_history_status_check CHECK (new_status IN
    ('assigned', 'driver_en_route', 'arrived_at_pickup', 'patient_onboard', 'in_progress',
     'arrived_at_destination', 'completed', 'cancelled'));

-- 5.3 Where a GPS fix came from (P1).
ALTER TABLE af_trip_locations ADD COLUMN IF NOT EXISTS location_source varchar(10) NOT NULL DEFAULT 'DEVICE';
ALTER TABLE af_trip_locations DROP CONSTRAINT IF EXISTS af_trip_location_source_check;
ALTER TABLE af_trip_locations ADD CONSTRAINT af_trip_location_source_check CHECK (location_source IN ('DEVICE', 'SIMULATED'));

-- 5.4 Latest position of every driver, on a trip or not, for the Operations fleet map (P1).
--     Overwritten on each fix; the trip breadcrumb stays in af_trip_locations.
ALTER TABLE af_drivers
    ADD COLUMN IF NOT EXISTS last_latitude        numeric(10,7) CHECK (last_latitude IS NULL OR last_latitude BETWEEN -90 AND 90),
    ADD COLUMN IF NOT EXISTS last_longitude       numeric(10,7) CHECK (last_longitude IS NULL OR last_longitude BETWEEN -180 AND 180),
    ADD COLUMN IF NOT EXISTS last_speed_kmh       numeric(8,2)  CHECK (last_speed_kmh IS NULL OR last_speed_kmh >= 0),
    ADD COLUMN IF NOT EXISTS last_heading_degrees numeric(6,2)  CHECK (last_heading_degrees IS NULL OR last_heading_degrees BETWEEN 0 AND 360),
    ADD COLUMN IF NOT EXISTS last_accuracy_meters numeric(10,2) CHECK (last_accuracy_meters IS NULL OR last_accuracy_meters >= 0),
    ADD COLUMN IF NOT EXISTS last_location_source varchar(10)   CHECK (last_location_source IS NULL OR last_location_source IN ('DEVICE', 'SIMULATED')),
    ADD COLUMN IF NOT EXISTS last_ambulance_id    uuid REFERENCES af_ambulances(id),
    ADD COLUMN IF NOT EXISTS last_location_at     timestamptz;

-- 5.5 Customer's rating and review of the driver after a completed trip (P1). One per trip, so it is kept on the trip.
--     The driver sees rating, tags and comment, never the customer's name. Ops can hide an abusive review;
--     a hidden review is left out of the driver's list and average. The driver is af_trip_assignments.driver_id.
ALTER TABLE af_trips
    ADD COLUMN IF NOT EXISTS review_rating        smallint CHECK (review_rating IS NULL OR review_rating BETWEEN 1 AND 5),
    ADD COLUMN IF NOT EXISTS review_tags          text[] NOT NULL DEFAULT '{}',  -- ON_TIME, SAFE_DRIVING, CARING_CREW, ... (see doc)
    ADD COLUMN IF NOT EXISTS review_comment       text CHECK (review_comment IS NULL OR char_length(review_comment) <= 1000),
    ADD COLUMN IF NOT EXISTS review_customer_id   uuid REFERENCES af_users(id),
    ADD COLUMN IF NOT EXISTS reviewed_at          timestamptz,
    ADD COLUMN IF NOT EXISTS review_hidden        boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS review_hidden_by     uuid REFERENCES af_users(id),
    ADD COLUMN IF NOT EXISTS review_hidden_reason text;
CREATE INDEX IF NOT EXISTS idx_af_trips_reviewed ON af_trips (assignment_id) WHERE review_rating IS NOT NULL;

-- =====================================================================
-- 6. HOME CARE AND REHABILITATION REQUESTS (P0)
-- =====================================================================

-- 6.1 What the customer asked for and how the provider answered, before any appointment exists.
--     af_home_care_appointments needs a booking, a service and exact start/end, which only exist after acceptance.
CREATE TABLE IF NOT EXISTS af_care_requests (
    request_id               uuid PRIMARY KEY REFERENCES af_service_requests(id) ON DELETE CASCADE,
    category                 varchar(20) NOT NULL CHECK (category IN ('HOME_SERVICE', 'REHABILITATION')),
    service_name             varchar(200) NOT NULL,
    routing                  varchar(20) NOT NULL CHECK (routing IN ('PROVIDER_POOL', 'CUSTOMER_SELECTED', 'CENTRE_DIRECT')),
    provider_group           varchar(30),
    selected_provider_id     uuid REFERENCES af_providers(id),
    home_care_service_id     uuid REFERENCES af_home_care_services(id),
    rehab_center_id          uuid REFERENCES af_rehabilitation_centers(id),
    rehab_service_id         uuid REFERENCES af_rehabilitation_services(id),
    visit_date               date,
    visit_slot               varchar(40),
    provider_response        varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (provider_response IN ('PENDING', 'ACCEPTED', 'DECLINED')),
    provider_response_at     timestamptz,
    responded_by             uuid REFERENCES af_users(id),
    provider_decline_reason  text,
    customer_visible_summary text,
    fee                      numeric(12,2) CHECK (fee IS NULL OR fee >= 0),
    consent_status           varchar(20) NOT NULL DEFAULT 'NOT_REQUESTED' CHECK (consent_status IN
                             ('NOT_REQUESTED', 'REQUESTED', 'GRANTED', 'DECLINED')),
    consent_version          varchar(20),
    consent_scope            text[],
    consent_recorded_at      timestamptz,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_af_care_requests_pool ON af_care_requests (provider_group) WHERE provider_response = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_af_care_requests_provider ON af_care_requests (selected_provider_id);

-- =====================================================================
-- 7. OPERATIONS RECORDS
-- =====================================================================
-- 7.1 Operations and Admin working records (P0). What the dashboards record while they work:
--     call logs, verification checklists, quote versions, allocation notes, provider offers, the exceptions queue
--     (the API also raises exceptions here, e.g. a customer's cancellation request), and "no vehicle available" cases. Each record is a JSON document owned by the dashboard,
--     keyed by (kind, record_id), and linked to the request when there is one. Shared by every operator,
--     so two people on the same booking see the same calls and quotes.
CREATE TABLE IF NOT EXISTS af_ops_records (
    kind        varchar(30) NOT NULL CHECK (kind IN ('BOOKING_OPS', 'CALL_LOG', 'QUOTE', 'ALLOCATION', 'PROVIDER_OFFER',
                    'EXCEPTION', 'FLEET_CASE', 'TIMELINE_EVENT', 'NOTIFICATION', 'DRAFT',
                    -- Admin dashboard: verification files, medicine audits, rate-card versions, provider listing details
                    'VERIFICATION_APPLICATION', 'MEDICINE_AUDIT', 'PRICING_VERSION', 'PROVIDER_PROFILE', 'VERIFICATION_SUBJECT')),
    record_id   varchar(80) NOT NULL,
    request_id  uuid REFERENCES af_service_requests(id) ON DELETE CASCADE,
    data        jsonb NOT NULL,
    created_by  uuid REFERENCES af_users(id) ON DELETE SET NULL,
    updated_by  uuid REFERENCES af_users(id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (kind, record_id)
);
-- Re-running this file widens the list of kinds on a database that already has the table.
ALTER TABLE af_ops_records DROP CONSTRAINT IF EXISTS af_ops_records_kind_check;
CREATE INDEX IF NOT EXISTS idx_af_ops_records_kind ON af_ops_records (kind, updated_at DESC);
ALTER TABLE af_ops_records ADD CONSTRAINT af_ops_records_kind_check CHECK (kind IN ('BOOKING_OPS', 'CALL_LOG', 'QUOTE',
    'ALLOCATION', 'PROVIDER_OFFER', 'EXCEPTION', 'FLEET_CASE', 'TIMELINE_EVENT', 'NOTIFICATION', 'DRAFT',
    'VERIFICATION_APPLICATION', 'MEDICINE_AUDIT', 'PRICING_VERSION', 'PROVIDER_PROFILE', 'VERIFICATION_SUBJECT'));
CREATE INDEX IF NOT EXISTS idx_af_ops_records_request ON af_ops_records (request_id);
CREATE INDEX IF NOT EXISTS idx_af_ops_records_updated ON af_ops_records (updated_at DESC);

-- 8. (Push notification devices: left out until push notifications are built.)

-- =====================================================================
-- 9. REFERENCE DATA (P0) - the backend looks these up by code.
-- =====================================================================
INSERT INTO af_roles (role_code, role_name) VALUES
    ('customer',   'Customer'),
    ('driver',     'Driver'),
    ('provider',   'Provider'),
    ('operator',   'Operations operator'),
    ('supervisor', 'Operations supervisor'),
    ('admin',      'Administrator'),
    ('registrar',  'Registrar')
ON CONFLICT (role_code) DO NOTHING;

INSERT INTO af_service_types (service_code, service_name, service_line) VALUES
    ('ROAD',           'Road ambulance',        'TRANSPORT'),
    ('AIR',            'Air ambulance',         'TRANSPORT'),
    ('TRAIN',          'Train ambulance',       'TRANSPORT'),
    ('PEDIATRIC',      'Paediatric / neonatal', 'TRANSPORT'),
    ('MORTUARY',       'Mortuary van',          'TRANSPORT'),
    ('HOME_CARE',      'Home care',             'HOME_CARE'),
    ('REHABILITATION', 'Rehabilitation',        'REHABILITATION')
ON CONFLICT (service_code) DO UPDATE SET service_line = EXCLUDED.service_line;

-- =====================================================================
-- 10. RIGHTS FOR THE API'S DATABASE USER (P0)
--     The API connects as af_backend (change app_role below if yours differs). It needs to read and write the af_
--     tables, delete only saved addresses and its own drafts, and use the sequences. Nothing else: no DDL, no
--     TRUNCATE, no DELETE elsewhere. Skipped with a notice if the role does not exist yet.
-- =====================================================================
DO $grants$
DECLARE
    app_role text := 'af_backend';
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
        RAISE NOTICE 'Role % does not exist: create it, then re-run this file (or just section 10).', app_role;
        RETURN;
    END IF;
    EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', app_role);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO %I', app_role);
    EXECUTE format('GRANT DELETE ON af_customer_addresses, af_ops_records TO %I', app_role);
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', app_role);
END
$grants$;

COMMIT;
