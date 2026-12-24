// Gap A2 / X4: one strict, shared status contract.
//
// Rule: a domain field is typed as the strict union below, so no screen can invent a
// status by typing a string. Values arriving from the server are `string` at the
// boundary only, and are rendered through getStatusMeta(), which labels anything it
// does not recognise neutrally and disables state-changing controls.
//
// Booking, verification, quotation, payment, allocation, trip, provider offer, visit,
// consent and exception are separate dimensions. They must never be merged into one
// field, and no dimension may be inferred from another.

export const BOOKING_STATUSES = [
  'Submitted',
  'Verified',
  'Handed over',
  'Completed',
  'Cancelled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const QUOTATION_STATUSES = [
  'Not issued',
  'Draft',
  'Issued',
  'Accepted',
  'Rejected',
  'Expired',
  'Withdrawn',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const TRIP_STATUSES = [
  'Not assigned',
  'Assigned',
  'Pickup started',
  'Patient picked up',
  'In transit',
  'Arrived',
  'Completed',
] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const FLEET_STATUSES = ['Available', 'On trip', 'Maintenance', 'Out of service'] as const;
export type FleetStatus = (typeof FLEET_STATUSES)[number];

export const STAFF_STATUSES = ['Active', 'Suspended', 'Invited'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

// Dimensions that Admin reads but never writes. Declared here so every surface agrees
// on the vocabulary even though the owning role lives in another app.
export const VERIFICATION_STATUSES = [
  'Pending',
  'In progress',
  'Verified',
  'Unable to confirm',
  'Returned for amendment',
  'Re-verification required',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'Not applicable',
  'Pending',
  'Provider confirmed',
  'Failed',
  'Refunded',
  'Disputed',
  'Reconciliation required',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ALLOCATION_STATUSES = [
  'Proposed',
  'Reserved',
  'Assigned',
  'Reassignment requested',
  'Reassigned',
  'Released',
  'Cancelled',
] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const PROVIDER_OFFER_STATUSES = [
  'Prepared',
  'Offered',
  'Viewed',
  'Accepted',
  'Declined',
  'Expired',
  'Withdrawn',
] as const;
export type ProviderOfferStatus = (typeof PROVIDER_OFFER_STATUSES)[number];

export const VISIT_STATUSES = [
  'Proposed',
  'Awaiting customer confirmation',
  'Scheduled',
  'Started',
  'Completed',
  'Cancelled',
  'No show',
  'Reschedule required',
] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const CONSENT_STATUSES = [
  'Not requested',
  'Requested',
  'Granted',
  'Withdrawn',
  'Expired',
  'Re-consent required',
] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

export const EXCEPTION_STATES = ['Open', 'Acknowledged', 'Action pending', 'Escalated', 'Resolved', 'Closed'] as const;
export type ExceptionState = (typeof EXCEPTION_STATES)[number];

/**
 * A value the server sent that this build does not recognise. Kept separate from the
 * typed dimension so the union stays strict while unknown states still render
 * neutrally instead of being coerced into a known one.
 */
export interface UnknownStatus {
  raw: string;
}

/** Narrow a raw server string to a known value, or report it as unknown. */
export function parseStatus<T extends string>(
  known: readonly T[],
  raw: string | undefined | null
): T | UnknownStatus | null {
  if (!raw) return null;
  return (known as readonly string[]).includes(raw) ? (raw as T) : { raw };
}

/** True only for a value this build recognises; unknown values fail closed. */
export function isKnownStatus<T extends string>(known: readonly T[], raw: string | undefined | null): boolean {
  if (!raw) return false;
  return (known as readonly string[]).includes(raw);
}
