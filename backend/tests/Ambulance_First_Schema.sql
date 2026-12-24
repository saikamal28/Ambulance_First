--
-- PostgreSQL database dump
--

\restrict 4QPCmiKI0B5dYb2RiV16eWQYNjw3l1KjxFcPjFfSwN6m8krFLaCcUZumf1G7cNe

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA public;


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: af_ambulances; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_ambulances (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid NOT NULL,
    registration_number character varying(30) NOT NULL,
    ambulance_type character varying(50) NOT NULL,
    vehicle_make character varying(100),
    vehicle_model character varying(100),
    manufacturing_year integer,
    equipment_details jsonb DEFAULT '{}'::jsonb NOT NULL,
    availability_status character varying(30) DEFAULT 'unavailable'::character varying NOT NULL,
    verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_ambulance_availability_check CHECK (((availability_status)::text = ANY ((ARRAY['available'::character varying, 'unavailable'::character varying, 'on_trip'::character varying, 'maintenance'::character varying])::text[]))),
    CONSTRAINT af_ambulance_verification_check CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'under_review'::character varying, 'verified'::character varying, 'rejected'::character varying, 'suspended'::character varying])::text[])))
);


--
-- Name: af_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_audit_logs (
    id bigint NOT NULL,
    actor_user_id uuid,
    action_type character varying(100) NOT NULL,
    entity_type character varying(100) NOT NULL,
    entity_id text,
    old_data jsonb,
    new_data jsonb,
    ip_address inet,
    request_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.af_audit_logs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.af_audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: af_bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_bookings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    request_id uuid NOT NULL,
    accepted_quotation_id uuid,
    booking_number character varying(40) NOT NULL,
    booking_status character varying(30) DEFAULT 'confirmed'::character varying NOT NULL,
    confirmed_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    cancellation_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_booking_status_check CHECK (((booking_status)::text = ANY ((ARRAY['confirmed'::character varying, 'awaiting_assignment'::character varying, 'assigned'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: af_customer_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_customer_addresses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_id uuid NOT NULL,
    address_label character varying(50),
    address_line1 text NOT NULL,
    address_line2 text,
    landmark character varying(255),
    city character varying(100) NOT NULL,
    state character varying(100),
    postal_code character varying(15),
    country character varying(100) DEFAULT 'India'::character varying NOT NULL,
    latitude numeric(10,7),
    longitude numeric(10,7),
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_customer_address_latitude_check CHECK (((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))),
    CONSTRAINT af_customer_address_longitude_check CHECK (((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric)))
);


--
-- Name: af_customer_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_customer_profiles (
    user_id uuid NOT NULL,
    date_of_birth date,
    gender character varying(30),
    emergency_contact_name character varying(150),
    emergency_contact_phone character varying(20),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_document_verifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_document_verifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    document_id uuid NOT NULL,
    reviewer_id uuid NOT NULL,
    decision character varying(30) NOT NULL,
    review_notes text,
    reviewed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_document_decision_check CHECK (((decision)::text = ANY ((ARRAY['verified'::character varying, 'rejected'::character varying, 'needs_resubmission'::character varying])::text[])))
);


--
-- Name: af_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid,
    driver_id uuid,
    ambulance_id uuid,
    document_type character varying(100) NOT NULL,
    original_filename text NOT NULL,
    storage_key text NOT NULL,
    mime_type character varying(100),
    file_size_bytes bigint,
    uploaded_by uuid,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    CONSTRAINT af_document_one_subject_check CHECK ((num_nonnulls(provider_id, driver_id, ambulance_id) = 1)),
    CONSTRAINT af_document_size_check CHECK (((file_size_bytes IS NULL) OR (file_size_bytes >= 0))),
    CONSTRAINT af_document_status_check CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'under_review'::character varying, 'verified'::character varying, 'rejected'::character varying])::text[])))
);


--
-- Name: af_driver_ambulance_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_driver_ambulance_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    driver_id uuid NOT NULL,
    ambulance_id uuid NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    unassigned_at timestamp with time zone,
    assigned_by uuid,
    CONSTRAINT af_assignment_dates_check CHECK (((unassigned_at IS NULL) OR (unassigned_at >= assigned_at)))
);


--
-- Name: af_drivers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_drivers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    provider_id uuid,
    full_name character varying(150) NOT NULL,
    phone character varying(20) NOT NULL,
    licence_number character varying(100),
    licence_expiry date,
    availability_status character varying(30) DEFAULT 'offline'::character varying NOT NULL,
    verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_driver_availability_check CHECK (((availability_status)::text = ANY ((ARRAY['offline'::character varying, 'available'::character varying, 'on_trip'::character varying, 'unavailable'::character varying])::text[]))),
    CONSTRAINT af_driver_verification_check CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'under_review'::character varying, 'verified'::character varying, 'rejected'::character varying, 'suspended'::character varying])::text[])))
);


--
-- Name: af_healthcare_professionals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_healthcare_professionals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid NOT NULL,
    user_id uuid,
    full_name character varying(150) NOT NULL,
    professional_type character varying(40) NOT NULL,
    qualification character varying(200),
    specialization character varying(150),
    registration_number character varying(100),
    registration_authority character varying(150),
    years_of_experience integer,
    verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    availability_status character varying(30) DEFAULT 'unavailable'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_professional_availability_check CHECK (((availability_status)::text = ANY ((ARRAY['available'::character varying, 'unavailable'::character varying, 'on_appointment'::character varying])::text[]))),
    CONSTRAINT af_professional_experience_check CHECK (((years_of_experience IS NULL) OR (years_of_experience >= 0))),
    CONSTRAINT af_professional_type_check CHECK (((professional_type)::text = ANY ((ARRAY['doctor'::character varying, 'nurse'::character varying, 'physiotherapist'::character varying, 'caregiver'::character varying, 'other'::character varying])::text[]))),
    CONSTRAINT af_professional_verification_check CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'under_review'::character varying, 'verified'::character varying, 'rejected'::character varying, 'suspended'::character varying])::text[])))
);


--
-- Name: af_home_care_appointments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_home_care_appointments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id uuid NOT NULL,
    customer_id uuid NOT NULL,
    provider_id uuid NOT NULL,
    service_id uuid NOT NULL,
    professional_id uuid,
    scheduled_start timestamp with time zone NOT NULL,
    scheduled_end timestamp with time zone NOT NULL,
    appointment_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    visit_address text,
    special_instructions text,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_home_care_appointment_status_check CHECK (((appointment_status)::text = ANY ((ARRAY['pending'::character varying, 'confirmed'::character varying, 'professional_assigned'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'replacement_requested'::character varying])::text[]))),
    CONSTRAINT af_home_care_appointment_time_check CHECK ((scheduled_end > scheduled_start))
);


--
-- Name: af_home_care_services; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_home_care_services (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid NOT NULL,
    service_name character varying(200) NOT NULL,
    service_description text,
    service_category character varying(100),
    duration_minutes integer,
    base_price numeric(12,2),
    currency_code character(3) DEFAULT 'INR'::bpchar NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_home_care_duration_check CHECK (((duration_minutes IS NULL) OR (duration_minutes > 0))),
    CONSTRAINT af_home_care_price_check CHECK (((base_price IS NULL) OR (base_price >= (0)::numeric)))
);


--
-- Name: af_invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_invoices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id uuid NOT NULL,
    invoice_number character varying(100) NOT NULL,
    subtotal numeric(12,2) DEFAULT 0 NOT NULL,
    tax_amount numeric(12,2) DEFAULT 0 NOT NULL,
    discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
    total_amount numeric(12,2) NOT NULL,
    currency_code character(3) DEFAULT 'INR'::bpchar NOT NULL,
    invoice_status character varying(30) DEFAULT 'issued'::character varying NOT NULL,
    issued_at timestamp with time zone DEFAULT now() NOT NULL,
    due_at timestamp with time zone,
    pdf_storage_key text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_invoice_amounts_check CHECK (((subtotal >= (0)::numeric) AND (tax_amount >= (0)::numeric) AND (discount_amount >= (0)::numeric) AND (total_amount >= (0)::numeric) AND (total_amount = ((subtotal + tax_amount) - discount_amount)))),
    CONSTRAINT af_invoice_status_check CHECK (((invoice_status)::text = ANY ((ARRAY['draft'::character varying, 'issued'::character varying, 'paid'::character varying, 'partially_paid'::character varying, 'void'::character varying])::text[])))
);


--
-- Name: af_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    notification_type character varying(60) NOT NULL,
    title character varying(200) NOT NULL,
    message text NOT NULL,
    related_entity_type character varying(60),
    related_entity_id uuid,
    delivery_channel character varying(20) DEFAULT 'in_app'::character varying NOT NULL,
    delivery_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    read_at timestamp with time zone,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_notification_channel_check CHECK (((delivery_channel)::text = ANY ((ARRAY['in_app'::character varying, 'email'::character varying, 'sms'::character varying, 'push'::character varying])::text[]))),
    CONSTRAINT af_notification_status_check CHECK (((delivery_status)::text = ANY ((ARRAY['pending'::character varying, 'sent'::character varying, 'delivered'::character varying, 'failed'::character varying])::text[])))
);


--
-- Name: af_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id uuid NOT NULL,
    payment_reference character varying(100) NOT NULL,
    gateway_provider character varying(50),
    gateway_order_id character varying(150),
    gateway_payment_id character varying(150),
    amount numeric(12,2) NOT NULL,
    currency_code character(3) DEFAULT 'INR'::bpchar NOT NULL,
    payment_method character varying(50),
    payment_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    paid_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_payment_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT af_payment_status_check CHECK (((payment_status)::text = ANY ((ARRAY['pending'::character varying, 'processing'::character varying, 'succeeded'::character varying, 'failed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: af_providers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_providers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_name character varying(200) NOT NULL,
    provider_type character varying(50) NOT NULL,
    contact_name character varying(150),
    contact_email character varying(255),
    contact_phone character varying(20),
    address text,
    city character varying(100),
    state character varying(100),
    registration_number character varying(100),
    verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_provider_verification_check CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'under_review'::character varying, 'verified'::character varying, 'rejected'::character varying, 'suspended'::character varying])::text[])))
);


--
-- Name: af_quotations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_quotations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    request_id uuid NOT NULL,
    provider_id uuid NOT NULL,
    quoted_amount numeric(12,2) NOT NULL,
    currency_code character(3) DEFAULT 'INR'::bpchar NOT NULL,
    quotation_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    valid_until timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_quotation_amount_check CHECK ((quoted_amount >= (0)::numeric)),
    CONSTRAINT af_quotation_status_check CHECK (((quotation_status)::text = ANY ((ARRAY['pending'::character varying, 'submitted'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'expired'::character varying, 'withdrawn'::character varying])::text[]))),
    CONSTRAINT af_quotation_validity_check CHECK (((valid_until IS NULL) OR (valid_until > created_at)))
);


--
-- Name: af_refunds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_refunds (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    payment_id uuid NOT NULL,
    refund_reference character varying(100) NOT NULL,
    gateway_refund_id character varying(150),
    refund_amount numeric(12,2) NOT NULL,
    refund_reason text,
    refund_status character varying(30) DEFAULT 'requested'::character varying NOT NULL,
    requested_by uuid,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_refund_amount_check CHECK ((refund_amount > (0)::numeric)),
    CONSTRAINT af_refund_status_check CHECK (((refund_status)::text = ANY ((ARRAY['requested'::character varying, 'approved'::character varying, 'processing'::character varying, 'completed'::character varying, 'rejected'::character varying, 'failed'::character varying])::text[])))
);


--
-- Name: af_registration_invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_registration_invites (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid,
    driver_id uuid,
    ambulance_id uuid,
    token_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_invite_expiry_check CHECK ((expires_at > created_at)),
    CONSTRAINT af_invite_one_subject_check CHECK ((num_nonnulls(provider_id, driver_id, ambulance_id) = 1))
);


--
-- Name: af_rehabilitation_centers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_rehabilitation_centers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid,
    center_name character varying(200) NOT NULL,
    registration_number character varying(100),
    contact_person character varying(150),
    contact_phone character varying(20),
    contact_email character varying(255),
    address text NOT NULL,
    city character varying(100),
    state character varying(100),
    postal_code character varying(20),
    latitude numeric(10,7),
    longitude numeric(10,7),
    verification_status character varying(30) DEFAULT 'pending'::character varying NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_rehab_latitude_check CHECK (((latitude IS NULL) OR ((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric)))),
    CONSTRAINT af_rehab_longitude_check CHECK (((longitude IS NULL) OR ((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric)))),
    CONSTRAINT af_rehab_published_check CHECK (((is_published = false) OR ((verification_status)::text = 'verified'::text))),
    CONSTRAINT af_rehab_verification_check CHECK (((verification_status)::text = ANY ((ARRAY['pending'::character varying, 'under_review'::character varying, 'verified'::character varying, 'rejected'::character varying, 'suspended'::character varying])::text[])))
);


--
-- Name: af_rehabilitation_services; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_rehabilitation_services (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    center_id uuid NOT NULL,
    service_name character varying(200) NOT NULL,
    description text,
    service_category character varying(100),
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_roles (
    id bigint NOT NULL,
    role_code character varying(50) NOT NULL,
    role_name character varying(100) NOT NULL
);


--
-- Name: af_roles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.af_roles ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.af_roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: af_service_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_service_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_id uuid NOT NULL,
    service_type_id uuid NOT NULL,
    request_number character varying(40) NOT NULL,
    pickup_address text,
    pickup_latitude numeric(10,7),
    pickup_longitude numeric(10,7),
    destination_address text,
    destination_latitude numeric(10,7),
    destination_longitude numeric(10,7),
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    scheduled_for timestamp with time zone,
    request_status character varying(30) DEFAULT 'submitted'::character varying NOT NULL,
    special_requirements text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_destination_lat_check CHECK (((destination_latitude >= ('-90'::integer)::numeric) AND (destination_latitude <= (90)::numeric))),
    CONSTRAINT af_destination_long_check CHECK (((destination_longitude >= ('-180'::integer)::numeric) AND (destination_longitude <= (180)::numeric))),
    CONSTRAINT af_pickup_lat_check CHECK (((pickup_latitude >= ('-90'::integer)::numeric) AND (pickup_latitude <= (90)::numeric))),
    CONSTRAINT af_pickup_long_check CHECK (((pickup_longitude >= ('-180'::integer)::numeric) AND (pickup_longitude <= (180)::numeric))),
    CONSTRAINT af_request_status_check CHECK (((request_status)::text = ANY ((ARRAY['draft'::character varying, 'submitted'::character varying, 'reviewing'::character varying, 'quoted'::character varying, 'confirmed'::character varying, 'assigned'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'rejected'::character varying])::text[])))
);


--
-- Name: af_service_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_service_types (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    service_code character varying(50) NOT NULL,
    service_name character varying(120) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_support_ticket_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_support_ticket_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ticket_id uuid NOT NULL,
    changed_by uuid,
    action_type character varying(60) NOT NULL,
    old_value text,
    new_value text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_support_ticket_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_support_ticket_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ticket_id uuid NOT NULL,
    sender_id uuid NOT NULL,
    message text NOT NULL,
    is_internal_note boolean DEFAULT false NOT NULL,
    attachment_storage_key text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_support_tickets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_support_tickets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ticket_number character varying(40) NOT NULL,
    customer_id uuid NOT NULL,
    booking_id uuid,
    request_id uuid,
    subject character varying(250) NOT NULL,
    description text NOT NULL,
    category character varying(60) DEFAULT 'general'::character varying NOT NULL,
    priority character varying(20) DEFAULT 'medium'::character varying NOT NULL,
    ticket_status character varying(30) DEFAULT 'open'::character varying NOT NULL,
    assigned_to uuid,
    escalated_to uuid,
    resolved_at timestamp with time zone,
    closed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_ticket_priority_check CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'medium'::character varying, 'high'::character varying, 'critical'::character varying])::text[]))),
    CONSTRAINT af_ticket_status_check CHECK (((ticket_status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'escalated'::character varying, 'waiting_for_customer'::character varying, 'resolved'::character varying, 'closed'::character varying, 'reopened'::character varying])::text[])))
);


--
-- Name: af_system_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_system_settings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    setting_key character varying(150) NOT NULL,
    setting_value jsonb NOT NULL,
    description text,
    is_public boolean DEFAULT false NOT NULL,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_trip_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_trip_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id uuid NOT NULL,
    provider_id uuid NOT NULL,
    ambulance_id uuid NOT NULL,
    driver_id uuid NOT NULL,
    assigned_by uuid,
    assignment_status character varying(30) DEFAULT 'assigned'::character varying NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    released_at timestamp with time zone,
    CONSTRAINT af_trip_assignment_dates_check CHECK (((released_at IS NULL) OR (released_at >= assigned_at))),
    CONSTRAINT af_trip_assignment_status_check CHECK (((assignment_status)::text = ANY ((ARRAY['assigned'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'released'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: af_trip_locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_trip_locations (
    id bigint NOT NULL,
    trip_id uuid NOT NULL,
    latitude numeric(10,7) NOT NULL,
    longitude numeric(10,7) NOT NULL,
    speed_kmh numeric(8,2),
    heading_degrees numeric(6,2),
    accuracy_meters numeric(10,2),
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_trip_accuracy_check CHECK (((accuracy_meters IS NULL) OR (accuracy_meters >= (0)::numeric))),
    CONSTRAINT af_trip_heading_check CHECK (((heading_degrees IS NULL) OR ((heading_degrees >= (0)::numeric) AND (heading_degrees <= (360)::numeric)))),
    CONSTRAINT af_trip_location_lat_check CHECK (((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric))),
    CONSTRAINT af_trip_location_long_check CHECK (((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))),
    CONSTRAINT af_trip_speed_check CHECK (((speed_kmh IS NULL) OR (speed_kmh >= (0)::numeric)))
);


--
-- Name: af_trip_locations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.af_trip_locations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.af_trip_locations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: af_trip_status_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_trip_status_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    trip_id uuid NOT NULL,
    previous_status character varying(30),
    new_status character varying(30) NOT NULL,
    changed_by uuid,
    change_reason text,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_trip_history_status_check CHECK (((new_status)::text = ANY ((ARRAY['assigned'::character varying, 'driver_en_route'::character varying, 'arrived_at_pickup'::character varying, 'patient_onboard'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: af_trips; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_trips (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    booking_id uuid NOT NULL,
    assignment_id uuid NOT NULL,
    trip_status character varying(30) DEFAULT 'assigned'::character varying NOT NULL,
    started_at timestamp with time zone,
    arrived_at_pickup_at timestamp with time zone,
    patient_onboard_at timestamp with time zone,
    completed_at timestamp with time zone,
    cancelled_at timestamp with time zone,
    actual_distance_km numeric(10,2),
    trip_notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_trip_distance_check CHECK (((actual_distance_km IS NULL) OR (actual_distance_km >= (0)::numeric))),
    CONSTRAINT af_trip_status_check CHECK (((trip_status)::text = ANY ((ARRAY['assigned'::character varying, 'driver_en_route'::character varying, 'arrived_at_pickup'::character varying, 'patient_onboard'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: af_user_activity_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_user_activity_logs (
    id bigint NOT NULL,
    user_id uuid,
    activity_type character varying(100) NOT NULL,
    activity_description text,
    module_name character varying(100),
    ip_address inet,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_user_activity_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.af_user_activity_logs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.af_user_activity_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: af_user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_user_roles (
    user_id uuid NOT NULL,
    role_id bigint NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: af_users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.af_users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    full_name character varying(150) NOT NULL,
    email character varying(255),
    phone character varying(20),
    account_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT af_users_status_check CHECK (((account_status)::text = ANY ((ARRAY['pending'::character varying, 'active'::character varying, 'suspended'::character varying, 'disabled'::character varying])::text[])))
);


--
-- Name: af_ambulances af_ambulances_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_ambulances
    ADD CONSTRAINT af_ambulances_pkey PRIMARY KEY (id);


--
-- Name: af_ambulances af_ambulances_registration_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_ambulances
    ADD CONSTRAINT af_ambulances_registration_number_key UNIQUE (registration_number);


--
-- Name: af_audit_logs af_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_audit_logs
    ADD CONSTRAINT af_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: af_bookings af_bookings_booking_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_bookings
    ADD CONSTRAINT af_bookings_booking_number_key UNIQUE (booking_number);


--
-- Name: af_bookings af_bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_bookings
    ADD CONSTRAINT af_bookings_pkey PRIMARY KEY (id);


--
-- Name: af_bookings af_bookings_request_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_bookings
    ADD CONSTRAINT af_bookings_request_id_key UNIQUE (request_id);


--
-- Name: af_customer_addresses af_customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_customer_addresses
    ADD CONSTRAINT af_customer_addresses_pkey PRIMARY KEY (id);


--
-- Name: af_customer_profiles af_customer_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_customer_profiles
    ADD CONSTRAINT af_customer_profiles_pkey PRIMARY KEY (user_id);


--
-- Name: af_document_verifications af_document_verifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_document_verifications
    ADD CONSTRAINT af_document_verifications_pkey PRIMARY KEY (id);


--
-- Name: af_documents af_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_documents
    ADD CONSTRAINT af_documents_pkey PRIMARY KEY (id);


--
-- Name: af_documents af_documents_storage_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_documents
    ADD CONSTRAINT af_documents_storage_key_key UNIQUE (storage_key);


--
-- Name: af_driver_ambulance_assignments af_driver_ambulance_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_driver_ambulance_assignments
    ADD CONSTRAINT af_driver_ambulance_assignments_pkey PRIMARY KEY (id);


--
-- Name: af_drivers af_drivers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_drivers
    ADD CONSTRAINT af_drivers_pkey PRIMARY KEY (id);


--
-- Name: af_drivers af_drivers_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_drivers
    ADD CONSTRAINT af_drivers_user_id_key UNIQUE (user_id);


--
-- Name: af_healthcare_professionals af_healthcare_professionals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_healthcare_professionals
    ADD CONSTRAINT af_healthcare_professionals_pkey PRIMARY KEY (id);


--
-- Name: af_healthcare_professionals af_healthcare_professionals_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_healthcare_professionals
    ADD CONSTRAINT af_healthcare_professionals_user_id_key UNIQUE (user_id);


--
-- Name: af_home_care_appointments af_home_care_appointments_booking_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_booking_id_key UNIQUE (booking_id);


--
-- Name: af_home_care_appointments af_home_care_appointments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_pkey PRIMARY KEY (id);


--
-- Name: af_home_care_services af_home_care_services_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_services
    ADD CONSTRAINT af_home_care_services_pkey PRIMARY KEY (id);


--
-- Name: af_invoices af_invoices_invoice_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_invoices
    ADD CONSTRAINT af_invoices_invoice_number_key UNIQUE (invoice_number);


--
-- Name: af_invoices af_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_invoices
    ADD CONSTRAINT af_invoices_pkey PRIMARY KEY (id);


--
-- Name: af_notifications af_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_notifications
    ADD CONSTRAINT af_notifications_pkey PRIMARY KEY (id);


--
-- Name: af_payments af_payments_payment_reference_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_payments
    ADD CONSTRAINT af_payments_payment_reference_key UNIQUE (payment_reference);


--
-- Name: af_payments af_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_payments
    ADD CONSTRAINT af_payments_pkey PRIMARY KEY (id);


--
-- Name: af_providers af_providers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_providers
    ADD CONSTRAINT af_providers_pkey PRIMARY KEY (id);


--
-- Name: af_quotations af_quotations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_quotations
    ADD CONSTRAINT af_quotations_pkey PRIMARY KEY (id);


--
-- Name: af_refunds af_refunds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_refunds
    ADD CONSTRAINT af_refunds_pkey PRIMARY KEY (id);


--
-- Name: af_refunds af_refunds_refund_reference_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_refunds
    ADD CONSTRAINT af_refunds_refund_reference_key UNIQUE (refund_reference);


--
-- Name: af_registration_invites af_registration_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_registration_invites
    ADD CONSTRAINT af_registration_invites_pkey PRIMARY KEY (id);


--
-- Name: af_registration_invites af_registration_invites_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_registration_invites
    ADD CONSTRAINT af_registration_invites_token_hash_key UNIQUE (token_hash);


--
-- Name: af_rehabilitation_centers af_rehabilitation_centers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_rehabilitation_centers
    ADD CONSTRAINT af_rehabilitation_centers_pkey PRIMARY KEY (id);


--
-- Name: af_rehabilitation_services af_rehabilitation_services_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_rehabilitation_services
    ADD CONSTRAINT af_rehabilitation_services_pkey PRIMARY KEY (id);


--
-- Name: af_roles af_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_roles
    ADD CONSTRAINT af_roles_pkey PRIMARY KEY (id);


--
-- Name: af_roles af_roles_role_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_roles
    ADD CONSTRAINT af_roles_role_code_key UNIQUE (role_code);


--
-- Name: af_service_requests af_service_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_service_requests
    ADD CONSTRAINT af_service_requests_pkey PRIMARY KEY (id);


--
-- Name: af_service_requests af_service_requests_request_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_service_requests
    ADD CONSTRAINT af_service_requests_request_number_key UNIQUE (request_number);


--
-- Name: af_service_types af_service_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_service_types
    ADD CONSTRAINT af_service_types_pkey PRIMARY KEY (id);


--
-- Name: af_service_types af_service_types_service_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_service_types
    ADD CONSTRAINT af_service_types_service_code_key UNIQUE (service_code);


--
-- Name: af_support_ticket_history af_support_ticket_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_ticket_history
    ADD CONSTRAINT af_support_ticket_history_pkey PRIMARY KEY (id);


--
-- Name: af_support_ticket_messages af_support_ticket_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_ticket_messages
    ADD CONSTRAINT af_support_ticket_messages_pkey PRIMARY KEY (id);


--
-- Name: af_support_tickets af_support_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_pkey PRIMARY KEY (id);


--
-- Name: af_support_tickets af_support_tickets_ticket_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_ticket_number_key UNIQUE (ticket_number);


--
-- Name: af_system_settings af_system_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_system_settings
    ADD CONSTRAINT af_system_settings_pkey PRIMARY KEY (id);


--
-- Name: af_system_settings af_system_settings_setting_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_system_settings
    ADD CONSTRAINT af_system_settings_setting_key_key UNIQUE (setting_key);


--
-- Name: af_trip_assignments af_trip_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_assignments
    ADD CONSTRAINT af_trip_assignments_pkey PRIMARY KEY (id);


--
-- Name: af_trip_locations af_trip_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_locations
    ADD CONSTRAINT af_trip_locations_pkey PRIMARY KEY (id);


--
-- Name: af_trip_status_history af_trip_status_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_status_history
    ADD CONSTRAINT af_trip_status_history_pkey PRIMARY KEY (id);


--
-- Name: af_trips af_trips_assignment_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trips
    ADD CONSTRAINT af_trips_assignment_id_key UNIQUE (assignment_id);


--
-- Name: af_trips af_trips_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trips
    ADD CONSTRAINT af_trips_pkey PRIMARY KEY (id);


--
-- Name: af_user_activity_logs af_user_activity_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_user_activity_logs
    ADD CONSTRAINT af_user_activity_logs_pkey PRIMARY KEY (id);


--
-- Name: af_user_roles af_user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_user_roles
    ADD CONSTRAINT af_user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: af_users af_users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_users
    ADD CONSTRAINT af_users_email_key UNIQUE (email);


--
-- Name: af_users af_users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_users
    ADD CONSTRAINT af_users_pkey PRIMARY KEY (id);


--
-- Name: idx_af_active_ambulance_assignment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_af_active_ambulance_assignment ON public.af_driver_ambulance_assignments USING btree (ambulance_id) WHERE (unassigned_at IS NULL);


--
-- Name: idx_af_active_booking_assignment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_af_active_booking_assignment ON public.af_trip_assignments USING btree (booking_id) WHERE (released_at IS NULL);


--
-- Name: idx_af_active_driver_assignment; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_af_active_driver_assignment ON public.af_driver_ambulance_assignments USING btree (driver_id) WHERE (unassigned_at IS NULL);


--
-- Name: idx_af_activity_module; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_activity_module ON public.af_user_activity_logs USING btree (module_name);


--
-- Name: idx_af_activity_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_activity_user ON public.af_user_activity_logs USING btree (user_id, created_at DESC);


--
-- Name: idx_af_ambulances_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_ambulances_provider ON public.af_ambulances USING btree (provider_id);


--
-- Name: idx_af_audit_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_audit_actor ON public.af_audit_logs USING btree (actor_user_id);


--
-- Name: idx_af_audit_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_audit_created ON public.af_audit_logs USING btree (created_at DESC);


--
-- Name: idx_af_audit_entity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_audit_entity ON public.af_audit_logs USING btree (entity_type, entity_id);


--
-- Name: idx_af_bookings_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_bookings_status ON public.af_bookings USING btree (booking_status);


--
-- Name: idx_af_customer_addresses_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_customer_addresses_customer ON public.af_customer_addresses USING btree (customer_id);


--
-- Name: idx_af_customer_one_default_address; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_af_customer_one_default_address ON public.af_customer_addresses USING btree (customer_id) WHERE (is_default = true);


--
-- Name: idx_af_documents_ambulance; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_documents_ambulance ON public.af_documents USING btree (ambulance_id);


--
-- Name: idx_af_documents_driver; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_documents_driver ON public.af_documents USING btree (driver_id);


--
-- Name: idx_af_documents_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_documents_provider ON public.af_documents USING btree (provider_id);


--
-- Name: idx_af_drivers_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_drivers_provider ON public.af_drivers USING btree (provider_id);


--
-- Name: idx_af_gateway_payment_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_af_gateway_payment_unique ON public.af_payments USING btree (gateway_provider, gateway_payment_id) WHERE (gateway_payment_id IS NOT NULL);


--
-- Name: idx_af_home_care_appointments_professional; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_home_care_appointments_professional ON public.af_home_care_appointments USING btree (professional_id);


--
-- Name: idx_af_home_care_appointments_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_home_care_appointments_provider ON public.af_home_care_appointments USING btree (provider_id);


--
-- Name: idx_af_home_care_appointments_schedule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_home_care_appointments_schedule ON public.af_home_care_appointments USING btree (scheduled_start);


--
-- Name: idx_af_home_care_services_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_home_care_services_provider ON public.af_home_care_services USING btree (provider_id);


--
-- Name: idx_af_invites_expiry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_invites_expiry ON public.af_registration_invites USING btree (expires_at);


--
-- Name: idx_af_invoices_booking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_invoices_booking ON public.af_invoices USING btree (booking_id);


--
-- Name: idx_af_notifications_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_notifications_unread ON public.af_notifications USING btree (user_id) WHERE (is_read = false);


--
-- Name: idx_af_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_notifications_user ON public.af_notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_af_payments_booking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_payments_booking ON public.af_payments USING btree (booking_id);


--
-- Name: idx_af_payments_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_payments_status ON public.af_payments USING btree (payment_status);


--
-- Name: idx_af_professionals_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_professionals_provider ON public.af_healthcare_professionals USING btree (provider_id);


--
-- Name: idx_af_quotations_provider; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_quotations_provider ON public.af_quotations USING btree (provider_id);


--
-- Name: idx_af_quotations_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_quotations_request ON public.af_quotations USING btree (request_id);


--
-- Name: idx_af_refunds_payment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_refunds_payment ON public.af_refunds USING btree (payment_id);


--
-- Name: idx_af_rehab_centers_city; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_rehab_centers_city ON public.af_rehabilitation_centers USING btree (city);


--
-- Name: idx_af_rehab_services_center; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_rehab_services_center ON public.af_rehabilitation_services USING btree (center_id);


--
-- Name: idx_af_requests_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_requests_customer ON public.af_service_requests USING btree (customer_id);


--
-- Name: idx_af_requests_scheduled; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_requests_scheduled ON public.af_service_requests USING btree (scheduled_for);


--
-- Name: idx_af_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_requests_status ON public.af_service_requests USING btree (request_status);


--
-- Name: idx_af_ticket_history_ticket; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_ticket_history_ticket ON public.af_support_ticket_history USING btree (ticket_id, created_at);


--
-- Name: idx_af_ticket_messages_ticket; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_ticket_messages_ticket ON public.af_support_ticket_messages USING btree (ticket_id, created_at);


--
-- Name: idx_af_tickets_assigned; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_tickets_assigned ON public.af_support_tickets USING btree (assigned_to);


--
-- Name: idx_af_tickets_customer; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_tickets_customer ON public.af_support_tickets USING btree (customer_id);


--
-- Name: idx_af_tickets_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_tickets_status ON public.af_support_tickets USING btree (ticket_status);


--
-- Name: idx_af_trip_assignments_booking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_trip_assignments_booking ON public.af_trip_assignments USING btree (booking_id);


--
-- Name: idx_af_trip_locations_latest; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_trip_locations_latest ON public.af_trip_locations USING btree (trip_id, recorded_at DESC);


--
-- Name: idx_af_trip_status_history_trip; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_trip_status_history_trip ON public.af_trip_status_history USING btree (trip_id, changed_at DESC);


--
-- Name: idx_af_trips_booking; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_trips_booking ON public.af_trips USING btree (booking_id);


--
-- Name: idx_af_trips_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_trips_status ON public.af_trips USING btree (trip_status);


--
-- Name: idx_af_verifications_document; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_af_verifications_document ON public.af_document_verifications USING btree (document_id);


--
-- Name: af_ambulances af_ambulances_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_ambulances
    ADD CONSTRAINT af_ambulances_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_audit_logs af_audit_logs_actor_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_audit_logs
    ADD CONSTRAINT af_audit_logs_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES public.af_users(id) ON DELETE SET NULL;


--
-- Name: af_bookings af_bookings_accepted_quotation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_bookings
    ADD CONSTRAINT af_bookings_accepted_quotation_id_fkey FOREIGN KEY (accepted_quotation_id) REFERENCES public.af_quotations(id);


--
-- Name: af_bookings af_bookings_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_bookings
    ADD CONSTRAINT af_bookings_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.af_service_requests(id);


--
-- Name: af_customer_addresses af_customer_addresses_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_customer_addresses
    ADD CONSTRAINT af_customer_addresses_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.af_customer_profiles(user_id) ON DELETE CASCADE;


--
-- Name: af_customer_profiles af_customer_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_customer_profiles
    ADD CONSTRAINT af_customer_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.af_users(id) ON DELETE CASCADE;


--
-- Name: af_document_verifications af_document_verifications_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_document_verifications
    ADD CONSTRAINT af_document_verifications_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.af_documents(id);


--
-- Name: af_document_verifications af_document_verifications_reviewer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_document_verifications
    ADD CONSTRAINT af_document_verifications_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES public.af_users(id);


--
-- Name: af_documents af_documents_ambulance_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_documents
    ADD CONSTRAINT af_documents_ambulance_id_fkey FOREIGN KEY (ambulance_id) REFERENCES public.af_ambulances(id);


--
-- Name: af_documents af_documents_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_documents
    ADD CONSTRAINT af_documents_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.af_drivers(id);


--
-- Name: af_documents af_documents_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_documents
    ADD CONSTRAINT af_documents_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_documents af_documents_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_documents
    ADD CONSTRAINT af_documents_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.af_users(id);


--
-- Name: af_driver_ambulance_assignments af_driver_ambulance_assignments_ambulance_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_driver_ambulance_assignments
    ADD CONSTRAINT af_driver_ambulance_assignments_ambulance_id_fkey FOREIGN KEY (ambulance_id) REFERENCES public.af_ambulances(id);


--
-- Name: af_driver_ambulance_assignments af_driver_ambulance_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_driver_ambulance_assignments
    ADD CONSTRAINT af_driver_ambulance_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.af_users(id);


--
-- Name: af_driver_ambulance_assignments af_driver_ambulance_assignments_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_driver_ambulance_assignments
    ADD CONSTRAINT af_driver_ambulance_assignments_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.af_drivers(id);


--
-- Name: af_drivers af_drivers_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_drivers
    ADD CONSTRAINT af_drivers_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_drivers af_drivers_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_drivers
    ADD CONSTRAINT af_drivers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.af_users(id);


--
-- Name: af_healthcare_professionals af_healthcare_professionals_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_healthcare_professionals
    ADD CONSTRAINT af_healthcare_professionals_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_healthcare_professionals af_healthcare_professionals_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_healthcare_professionals
    ADD CONSTRAINT af_healthcare_professionals_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.af_users(id);


--
-- Name: af_home_care_appointments af_home_care_appointments_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.af_bookings(id);


--
-- Name: af_home_care_appointments af_home_care_appointments_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.af_customer_profiles(user_id);


--
-- Name: af_home_care_appointments af_home_care_appointments_professional_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_professional_id_fkey FOREIGN KEY (professional_id) REFERENCES public.af_healthcare_professionals(id);


--
-- Name: af_home_care_appointments af_home_care_appointments_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_home_care_appointments af_home_care_appointments_service_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_appointments
    ADD CONSTRAINT af_home_care_appointments_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.af_home_care_services(id);


--
-- Name: af_home_care_services af_home_care_services_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_home_care_services
    ADD CONSTRAINT af_home_care_services_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_invoices af_invoices_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_invoices
    ADD CONSTRAINT af_invoices_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.af_bookings(id);


--
-- Name: af_notifications af_notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_notifications
    ADD CONSTRAINT af_notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.af_users(id);


--
-- Name: af_payments af_payments_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_payments
    ADD CONSTRAINT af_payments_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.af_bookings(id);


--
-- Name: af_quotations af_quotations_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_quotations
    ADD CONSTRAINT af_quotations_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_quotations af_quotations_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_quotations
    ADD CONSTRAINT af_quotations_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.af_service_requests(id);


--
-- Name: af_refunds af_refunds_payment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_refunds
    ADD CONSTRAINT af_refunds_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.af_payments(id);


--
-- Name: af_refunds af_refunds_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_refunds
    ADD CONSTRAINT af_refunds_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.af_users(id);


--
-- Name: af_registration_invites af_registration_invites_ambulance_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_registration_invites
    ADD CONSTRAINT af_registration_invites_ambulance_id_fkey FOREIGN KEY (ambulance_id) REFERENCES public.af_ambulances(id);


--
-- Name: af_registration_invites af_registration_invites_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_registration_invites
    ADD CONSTRAINT af_registration_invites_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.af_users(id);


--
-- Name: af_registration_invites af_registration_invites_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_registration_invites
    ADD CONSTRAINT af_registration_invites_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.af_drivers(id);


--
-- Name: af_registration_invites af_registration_invites_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_registration_invites
    ADD CONSTRAINT af_registration_invites_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_rehabilitation_centers af_rehabilitation_centers_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_rehabilitation_centers
    ADD CONSTRAINT af_rehabilitation_centers_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_rehabilitation_services af_rehabilitation_services_center_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_rehabilitation_services
    ADD CONSTRAINT af_rehabilitation_services_center_id_fkey FOREIGN KEY (center_id) REFERENCES public.af_rehabilitation_centers(id);


--
-- Name: af_service_requests af_service_requests_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_service_requests
    ADD CONSTRAINT af_service_requests_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.af_customer_profiles(user_id);


--
-- Name: af_service_requests af_service_requests_service_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_service_requests
    ADD CONSTRAINT af_service_requests_service_type_id_fkey FOREIGN KEY (service_type_id) REFERENCES public.af_service_types(id);


--
-- Name: af_support_ticket_history af_support_ticket_history_changed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_ticket_history
    ADD CONSTRAINT af_support_ticket_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.af_users(id);


--
-- Name: af_support_ticket_history af_support_ticket_history_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_ticket_history
    ADD CONSTRAINT af_support_ticket_history_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.af_support_tickets(id);


--
-- Name: af_support_ticket_messages af_support_ticket_messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_ticket_messages
    ADD CONSTRAINT af_support_ticket_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.af_users(id);


--
-- Name: af_support_ticket_messages af_support_ticket_messages_ticket_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_ticket_messages
    ADD CONSTRAINT af_support_ticket_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES public.af_support_tickets(id);


--
-- Name: af_support_tickets af_support_tickets_assigned_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.af_users(id);


--
-- Name: af_support_tickets af_support_tickets_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.af_bookings(id);


--
-- Name: af_support_tickets af_support_tickets_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.af_users(id);


--
-- Name: af_support_tickets af_support_tickets_escalated_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_escalated_to_fkey FOREIGN KEY (escalated_to) REFERENCES public.af_users(id);


--
-- Name: af_support_tickets af_support_tickets_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_support_tickets
    ADD CONSTRAINT af_support_tickets_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.af_service_requests(id);


--
-- Name: af_system_settings af_system_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_system_settings
    ADD CONSTRAINT af_system_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.af_users(id) ON DELETE SET NULL;


--
-- Name: af_trip_assignments af_trip_assignments_ambulance_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_assignments
    ADD CONSTRAINT af_trip_assignments_ambulance_id_fkey FOREIGN KEY (ambulance_id) REFERENCES public.af_ambulances(id);


--
-- Name: af_trip_assignments af_trip_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_assignments
    ADD CONSTRAINT af_trip_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.af_users(id);


--
-- Name: af_trip_assignments af_trip_assignments_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_assignments
    ADD CONSTRAINT af_trip_assignments_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.af_bookings(id);


--
-- Name: af_trip_assignments af_trip_assignments_driver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_assignments
    ADD CONSTRAINT af_trip_assignments_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.af_drivers(id);


--
-- Name: af_trip_assignments af_trip_assignments_provider_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_assignments
    ADD CONSTRAINT af_trip_assignments_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.af_providers(id);


--
-- Name: af_trip_locations af_trip_locations_trip_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_locations
    ADD CONSTRAINT af_trip_locations_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.af_trips(id);


--
-- Name: af_trip_status_history af_trip_status_history_changed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_status_history
    ADD CONSTRAINT af_trip_status_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.af_users(id);


--
-- Name: af_trip_status_history af_trip_status_history_trip_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trip_status_history
    ADD CONSTRAINT af_trip_status_history_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.af_trips(id);


--
-- Name: af_trips af_trips_assignment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trips
    ADD CONSTRAINT af_trips_assignment_id_fkey FOREIGN KEY (assignment_id) REFERENCES public.af_trip_assignments(id);


--
-- Name: af_trips af_trips_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_trips
    ADD CONSTRAINT af_trips_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.af_bookings(id);


--
-- Name: af_user_activity_logs af_user_activity_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_user_activity_logs
    ADD CONSTRAINT af_user_activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.af_users(id) ON DELETE SET NULL;


--
-- Name: af_user_roles af_user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_user_roles
    ADD CONSTRAINT af_user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.af_roles(id);


--
-- Name: af_user_roles af_user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.af_user_roles
    ADD CONSTRAINT af_user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.af_users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict 4QPCmiKI0B5dYb2RiV16eWQYNjw3l1KjxFcPjFfSwN6m8krFLaCcUZumf1G7cNe

