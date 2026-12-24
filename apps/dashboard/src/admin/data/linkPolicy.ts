// Gap A7: the link lifecycle a verification link must satisfy.
//
// A verification link is single-purpose and short-lived: it expires, it can be revoked,
// it is consumed once, and it locks after a bounded number of failed attempts. Every
// surface asks this module instead of deciding for itself, so the portal cannot show a
// submission form for a link the server should already have rejected.
//
// This is the contract; the server must be the one that enforces it. Until the link rows
// and their consumption live in the database, this module only keeps the client honest.

import { LinkStatus } from '../types';

export type LinkState =
  | 'VALID'
  | 'EXPIRED'
  | 'REVOKED'
  | 'ALREADY_SUBMITTED'
  | 'ATTEMPTS_EXCEEDED'
  | 'INVALID';

export interface LinkPolicyInput {
  existssd?: boolean;
  exists?: boolean;
  status?: LinkStatus | string;
  expiryTime?: string;
  attemptsCount?: number;
  maxAttempts?: number;
  now?: number;
}

export interface LinkPolicyResult {
  state: LinkState;
  usable: boolean;
  remainingAttempts: number;
  /** Internal reason for logs and the audit trail sparing detail. */
  reason: string;
  /** Customer/recipient-safe explanation. Never exposes record existence or identity. */
  recipientMessage: string;
}

export const LINK_MAX_ATTEMPTS = 3;
export const LINK_TTL_DAYS = 7;

const PROBLEM_MESSAGES: Record<Exclude<LinkState, 'VALID'>, string> = {
  EXPIRED: 'This verification link has expired. Ask Ambulance First dispatch to issue a fresh link.',
  REVOKED: 'This verification link is no longer active. A revised link will be sent to your registered contact if needed.',
  ALREADY_SUBMITTED: 'Your documents were already received for this link. You will be contacted if corrections are needed.',
  ATTEMPTS_EXCEEDED: 'Too many incorrect attempts. This link is locked; request a new one from dispatch.',
  INVALID: 'This link is not recognised. Check the link in your message or contact dispatch.',
};

export function evaluateAttempts(
  attemptsCount: number,
  maxAttempts: number = LINK_MAX_ATTEMPTS
): { locked: boolean; remainingAttempts: number } {
  const remainingAttempts = Math.max(0, maxAttempts - attemptsCount);
  return { locked: remainingAttempts === 0, remainingAttempts };
}

export function evaluateLink(input: LinkPolicyInput): LinkPolicyResult {
  const result = (state: LinkState, remainingAttempts: number, reason: string): LinkPolicyResult => ({
    state,
    usable: state === 'VALID',
    remainingAttempts,
    reason,
    recipientMessage:
      state === 'VALID' ? 'This link is valid. Verify the one-time passcode to continue.' : PROBLEM_MESSAGES[state],
  });

  const exists = input.exists ?? input.existssd ?? false;
  if (!exists) {
    return result('INVALID', 0, 'No link record matches this token.');
  }

  const maxAttempts = input.maxAttempts ?? LINK_MAX_ATTEMPTS;
  const attempts = input.attemptsCount ?? 0;
  const { locked, remainingAttempts } = evaluateAttempts(attempts, maxAttempts);

  if (locked) {
    return result('ATTEMPTS_EXCEEDED', 0, `Attempt limit reached (${attempts}/${maxAttempts}).`);
  }

  if (input.status === 'Revoked') {
    return result('REVOKED', remainingAttempts, 'Link was revoked before use.');
  }

  if (input.status === 'Submitted') {
    return result('ALREADY_SUBMITTED', remainingAttempts, 'Link was already consumed.');
  }

  if (input.status === 'Expired') {
    return result('EXPIRED', remainingAttempts, 'Link passed its expiry time.');
  }

  if (input.expiryTime) {
    const expiry = Date.parse(input.expiryTime);
    if (!Number.isNaN(expiry) && (input.now ?? Date.now()) >= expiry) {
      return result('EXPIRED', remainingAttempts, 'Link passed its expiry time.');
    }
  }

  return result('VALID', remainingAttempts, 'Link is valid and has attempts remaining.');
}
