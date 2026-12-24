// Calls used by the public pages (no staff sign-in): account deletion and the operations contact.
import { AfApiError, afApiBase, hasAfApi } from '../../shared/afApi';

async function call<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  if (!hasAfApi) throw new AfApiError('This page is not connected to the Ambulance First server.', 0, 'NO_API');
  let res: Response;
  try {
    res = await fetch(`${afApiBase}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new AfApiError('Could not reach the server. Check your connection and try again.', 0, 'NETWORK');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body?.detail;
    const message = typeof detail === 'string' ? detail : detail?.message ?? 'Something went wrong. Please try again.';
    throw new AfApiError(message, res.status, typeof detail === 'object' ? detail?.code : undefined);
  }
  return body as T;
}

export interface PublicContact {
  operationsPhone: string | null;
  operationsEmail: string | null;
  operationsHours: string | null;
}

export const getPublicContact = () => call<PublicContact>('/api/v1/public/config');

/** Signs in as the app user (customer, driver or provider) and returns a short-lived access token. */
export async function signInAppUser(email: string, password: string): Promise<{ token: string; role: string; name: string }> {
  const r = await call<{ accessToken: string; refreshToken: string; user: { role: string; name?: string; fullName?: string } }>(
    '/api/v1/auth/login',
    { method: 'POST', body: JSON.stringify({ email: email.trim(), password, surface: 'mobile' }) },
  );
  return { token: r.accessToken, role: r.user.role, name: r.user.fullName ?? r.user.name ?? '' };
}

export function deleteAccount(token: string, password: string, reason: string) {
  return call<{ status: 'DELETED' | 'REQUESTED'; message: string }>(
    '/api/v1/me/delete-account',
    { method: 'POST', body: JSON.stringify({ password, confirm: 'DELETE', reason: reason.trim() || null }) },
    token,
  );
}
