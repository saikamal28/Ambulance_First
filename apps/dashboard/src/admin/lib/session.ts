// Single source of truth for "who is acting" and what they may do.
//
// Gap X6: actor identity is read from one session object instead of a name typed into
// every write. Gap A1: the session carries capabilities and expires, so a stale tab
// cannot keep acting, and sign-out clears it.
//
// The session is established from the signed-in API account (AdminAuthBridge). The backend
// derives the real actor and permissions from the token and ignores anything the client sends.

import { Capability, capabilitiesForRole, AccountRole } from './permissions';

export interface SessionActor {
  id: string;
  name: string;
  role: AccountRole | 'Unverified account';
  email: string;
  initials: string;
  capabilities: Capability[];
  /** Always false: there are no demo accounts. Kept for existing readers. */
  isDemoAccount: boolean;
}


/** Idle session lifetime. Re-authentication is required after this. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildActor(account: {
  id: string;
  name: string;
  role: AccountRole;
  email: string;
  capabilities?: Capability[];
}): SessionActor {
  return {
    id: account.id,
    name: account.name,
    role: account.role,
    email: account.email,
    initials: initialsOf(account.name),
    capabilities: account.capabilities ?? capabilitiesForRole(account.role),
    isDemoAccount: false,
  };
}

let currentActor: SessionActor | null = null;
let expiresAt = 0;

export function establishSession(account: {
  id: string;
  name: string;
  role: AccountRole;
  email: string;
  capabilities?: Capability[];
}): SessionActor {
  currentActor = buildActor(account);
  expiresAt = Date.now() + SESSION_TTL_MS;
  return currentActor;
}

export function clearSession(): void {
  currentActor = null;
  expiresAt = 0;
}

export function isSessionExpired(): boolean {
  return currentActor !== null && Date.now() >= expiresAt;
}

/** The live session, or null when absent or expired. */
export function getSession(): SessionActor | null {
  if (!currentActor) return null;
  if (Date.now() >= expiresAt) {
    currentActor = null;
    expiresAt = 0;
    return null;
  }
  return currentActor;
}

export function sessionExpiresAt(): number {
  return expiresAt;
}

/**
 * The actor for the current session. Without a session (signed out or expired) this is an
 * anonymous actor with no capabilities, so nothing can be written in someone else's name.
 */
export function getActor(): SessionActor {
  return (
    getSession() ?? {
      id: '',
      name: '',
      role: 'Unverified account',
      email: '',
      initials: '??',
      capabilities: [],
      isDemoAccount: false,
    }
  );
}
