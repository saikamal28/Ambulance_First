import {
  VerificationChecklist,
  VerificationItemId,
  ChecklistStatus,
  CustomerCareBooking,
  BookingStatus,
} from './types';

export interface VerificationItemDef {
  id: VerificationItemId;
  label: string;
  help: string;
  group: 'BUSINESS' | 'SAFETY';
  allowedStates: ChecklistStatus[];
}

export const VERIFICATION_ITEMS: VerificationItemDef[] = [
  // Business confirmations required before quotation.
  {
    id: 'patientConditionReviewed',
    label: 'Patient condition reviewed',
    help: 'Consciousness, mobility, symptoms, and primary clinical complaints verified with caller.',
    group: 'BUSINESS',
    allowedStates: ['CONFIRMED', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
  {
    id: 'supportNeedsReviewed',
    label: 'Support & crew needs reviewed',
    help: 'Clinical care level, oxygen needs, respiratory assistance, and paramedic/doctor attendance discussed.',
    group: 'BUSINESS',
    allowedStates: ['CONFIRMED', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
  {
    id: 'routeConfirmed',
    label: 'Pickup & destination route confirmed',
    help: 'Exact pickup building, floor, landmark, road access, and receiving destination hospital address verified.',
    group: 'BUSINESS',
    allowedStates: ['CONFIRMED', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
  // Active safety checks required before quotation.
  {
    id: 'patientCondition',
    label: 'Patient clinical condition',
    help: 'Current vital stability, conscious state, bleeding, or active distress confirmed safe for road transfer.',
    group: 'SAFETY',
    allowedStates: ['CONFIRMED', 'NOT_APPLICABLE', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
  {
    id: 'oxygenTherapy',
    label: 'Oxygen therapy requirement',
    help: 'Continuous cylinder flow rate (LPM), mask type, and reserve buffer verified.',
    group: 'SAFETY',
    allowedStates: ['CONFIRMED', 'NOT_APPLICABLE', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
  {
    id: 'ventilatorReadiness',
    label: 'Ventilator readiness & compatibility',
    help: 'Invasive/NIV ventilator settings, tubing circuit, and onboard medical power verified.',
    group: 'SAFETY',
    allowedStates: ['CONFIRMED', 'NOT_APPLICABLE', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
  {
    id: 'doctorRequirement',
    label: 'Doctor / emergency paramedic attendance',
    help: 'ACLS-certified physician or paramedic assignment confirmed for in-transit resuscitation.',
    group: 'SAFETY',
    allowedStates: ['CONFIRMED', 'NOT_APPLICABLE', 'UNABLE_TO_CONFIRM', 'PENDING'],
  },
];

export interface VerificationProblem {
  itemId: VerificationItemId;
  message: string;
}

export interface VerificationValidationResult {
  isValid: boolean;
  problems: VerificationProblem[];
  missingItems?: string[]; // Backwards compatibility
}

/**
 * Single source of truth validator for Verification Checklist.
 * Rules:
 * 1. Every active verification item must be CONFIRMED or (safety items only) NOT_APPLICABLE.
 *    PENDING is never acceptable.
 *    UNABLE_TO_CONFIRM is never acceptable for submitting verification (keeps booking in VERIFICATION_PENDING).
 * 2. UNABLE_TO_CONFIRM requires an item note of at least 5 characters.
 *    NOT_APPLICABLE on a safety item requires an item note of at least 3 characters (the reason).
 * 3. Consistency check against the booking:
 *    if booking requirements/flags say oxygen, ventilator or doctor is required,
 *    then NOT_APPLICABLE is rejected for that item ("Booking says ... is required").
 * 4. Return one specific message per problem.
 */
export function validateVerification(
  checklist: Partial<VerificationChecklist> | undefined,
  booking?: CustomerCareBooking | null
): VerificationValidationResult {
  const problems: VerificationProblem[] = [];

  for (const item of VERIFICATION_ITEMS) {
    const rawVal = checklist ? checklist[item.id] : undefined;
    const status: ChecklistStatus =
      rawVal === true ? 'CONFIRMED' : rawVal === false ? 'PENDING' : (rawVal as ChecklistStatus) || 'PENDING';

    const note = checklist?.itemNotes?.[item.id]?.trim() || '';

    // Rule 1: Must not be PENDING or UNABLE_TO_CONFIRM for submitting verification
    if (status === 'PENDING') {
      problems.push({
        itemId: item.id,
        message: `${item.label} is still pending confirmation`,
      });
      continue;
    }

    if (status === 'UNABLE_TO_CONFIRM') {
      problems.push({
        itemId: item.id,
        message: `${item.label} could not be confirmed (keeps booking in verification pending)`,
      });
      // Rule 2: Note required for UNABLE_TO_CONFIRM
      if (note.length < 5) {
        problems.push({
          itemId: item.id,
          message: `${item.label}: Note of at least 5 characters required when unable to confirm`,
        });
      }
      continue;
    }

    if (status === 'NOT_APPLICABLE') {
      // Business items cannot be NOT_APPLICABLE
      if (item.group === 'BUSINESS') {
        problems.push({
          itemId: item.id,
          message: `${item.label} cannot be marked not applicable`,
        });
        continue;
      }

      // Rule 2: Note of at least 3 characters required for NOT_APPLICABLE on safety items
      if (note.length < 3) {
        problems.push({
          itemId: item.id,
          message: `${item.label}: Reason of at least 3 characters required when marked not applicable`,
        });
      }

      // Rule 3: Consistency checks against booking requirements/flags
      if (booking) {
        if (item.id === 'oxygenTherapy' && (booking.requirements?.oxygenRequired || booking.flags?.oxygenRequired)) {
          problems.push({
            itemId: item.id,
            message: 'Booking says oxygen is required',
          });
        }
        if (item.id === 'ventilatorReadiness' && (booking.requirements?.ventilatorRequired || booking.flags?.ventilatorRequired)) {
          problems.push({
            itemId: item.id,
            message: 'Booking says ventilator is required',
          });
        }
        if (item.id === 'doctorRequirement' && (booking.requirements?.doctorRequired)) {
          problems.push({
            itemId: item.id,
            message: 'Booking says doctor is required',
          });
        }
      }
    }
  }

  return {
    isValid: problems.length === 0,
    problems,
    missingItems: problems.map((p) => p.message),
  };
}

/**
 * Backwards compatibility wrapper for existing callers.
 */
export function validateVerificationChecklist(
  checklist: Partial<VerificationChecklist>,
  booking?: CustomerCareBooking | null
): VerificationValidationResult {
  return validateVerification(checklist, booking);
}

const ALLOWED_QUOTE_STATUSES: BookingStatus[] = [
  'READY_FOR_QUOTE',
  'VERIFIED',
  'QUOTE_DRAFT',
  'QUOTE_SENT',
  'CUSTOMER_REJECTED',
  'EXPIRED',
];

/**
 * Issue 7: Verification and quote eligibility single source of truth.
 * Allowed only when:
 * 1. Status is one of READY_FOR_QUOTE, VERIFIED, QUOTE_DRAFT, QUOTE_SENT, CUSTOMER_REJECTED, EXPIRED (for revising)
 * 2. validateVerification(booking.verification, booking).isValid is true
 * 3. verifiedAt and verifiedBy are set
 */
export function canPrepareQuote(booking: CustomerCareBooking | null | undefined): {
  allowed: boolean;
  reason?: string;
} {
  if (!booking) {
    return { allowed: false, reason: 'Booking not found' };
  }

  if (!ALLOWED_QUOTE_STATUSES.includes(booking.status)) {
    return {
      allowed: false,
      reason: `Booking status "${booking.status}" is not eligible for preparing quotations.`,
    };
  }

  if (!booking.verification?.verifiedAt || !booking.verification?.verifiedBy) {
    return {
      allowed: false,
      reason: 'Booking verification record is missing verified timestamp or verified agent.',
    };
  }

  const validation = validateVerification(booking.verification, booking);
  if (!validation.isValid) {
    const issues = validation.problems.map((p) => p.message).join('; ');
    return {
      allowed: false,
      reason: `Verification is incomplete or invalid: ${issues}`,
    };
  }

  return { allowed: true };
}
