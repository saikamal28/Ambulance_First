// Signed-in calls to the Ambulance First API from the dashboards: keeps the access and refresh tokens
// for this browser tab (sessionStorage), sends the bearer token, and on 401 refreshes once and retries.

import { AfApiError, afApiBase, hasAfApi } from './afApi';

const TOKENS_KEY = 'af_api_tokens_v1';

interface Tokens { accessToken: string; refreshToken: string }

function readTokens(): Tokens | null {
  try {
    const raw = sessionStorage.getItem(TOKENS_KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

let tokens: Tokens | null = readTokens();

export function setApiTokens(next: Tokens | null) {
  tokens = next;
  try {
    if (next) sessionStorage.setItem(TOKENS_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(TOKENS_KEY);
  } catch {
    // Storage unavailable: tokens last until reload.
  }
}

export const apiAccessToken = () => tokens?.accessToken ?? null;

/** True when this tab is signed in through the API (bookings then come from the server). */
export const apiSignedIn = () => hasAfApi && Boolean(tokens?.accessToken);

async function send<T>(method: string, path: string, body: unknown, token: string | null): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${afApiBase}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AfApiError('Could not reach the server. Check your connection and try again.', 0, 'NETWORK');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail;
    const message = typeof detail === 'string' ? detail : detail?.message ?? 'Something went wrong. Please try again.';
    throw new AfApiError(message, res.status, typeof detail === 'object' ? detail?.code : undefined);
  }
  return data as T;
}

let refreshing: Promise<boolean> | null = null;

function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      if (!tokens?.refreshToken) return false;
      const next = await send<Tokens>('POST', '/api/v1/auth/refresh', { refreshToken: tokens.refreshToken }, null);
      setApiTokens({ accessToken: next.accessToken, refreshToken: next.refreshToken });
      return true;
    } catch {
      setApiTokens(null);
      window.dispatchEvent(new Event('af:staff-signout'));
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function authed<T>(method: string, path: string, body?: unknown): Promise<T> {
  try {
    return await send<T>(method, path, body, apiAccessToken());
  } catch (error) {
    if (!(error instanceof AfApiError) || error.status !== 401 || !(await refresh())) throw error;
    return send<T>(method, path, body, apiAccessToken());
  }
}

/** Unauthenticated JSON call (sign-in). */
export const publicCall = <T>(method: string, path: string, body?: unknown) => send<T>(method, path, body, null);

export interface ApiUser {
  id: string;
  email: string;
  name: string;
  phone?: string;
  role: 'CUSTOMER' | 'DRIVER' | 'PROVIDER' | 'OPERATOR' | 'SUPERVISOR' | 'ADMIN' | 'REGISTRAR';
  subjectId: string;
  /** True while the account still has an admin-made one-time password. */
  mustChangePassword?: boolean;
}

export async function apiSignIn(email: string, password: string): Promise<ApiUser> {
  try {
    const res = await publicCall<Tokens & { user: ApiUser }>('POST', '/api/v1/auth/login', {
      email: email.trim().toLowerCase(),
      password,
      surface: 'dashboard',
    });
    setApiTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    return res.user;
  } catch (error) {
    if (error instanceof AfApiError && error.code === 'WRONG_SURFACE') {
      throw new Error('This is a mobile app account. Sign in on the Ambulance First mobile app instead.');
    }
    if (error instanceof AfApiError && error.status === 401) throw new Error('Email or password is incorrect.');
    throw error;
  }
}

/** Replace the current (or one-time) password. The server ends every session, so sign in again with the new one. */
export async function apiChangePassword(email: string, currentPassword: string, newPassword: string): Promise<ApiUser> {
  await authed('POST', '/api/v1/auth/change-password', { currentPassword, newPassword });
  setApiTokens(null);
  return apiSignIn(email, newPassword);
}

export async function apiSignOut() {
  const rt = tokens?.refreshToken;
  setApiTokens(null);
  if (rt) await publicCall('POST', '/api/v1/auth/logout', { refreshToken: rt }).catch(() => undefined);
}

/** ws(s):// URL of the realtime socket with the current token. */
export function realtimeUrl(): string {
  const url = new URL(`${afApiBase}/api/v1/realtime`);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('token', apiAccessToken() ?? '');
  return url.toString();
}
