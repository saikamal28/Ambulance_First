// Calls to the Ambulance First API (backend/). Set VITE_AF_API_BASE_URL, e.g. https://api.example.com, or "/" when
// the API is served from the dashboard's own address (deploy/nginx.conf).
// Without it, a dashboard opened from localhost / 127.0.0.1 uses the API on port 8000 of the same machine
// (the local development setup); anywhere else it reports that the API is not connected.

function defaultApiBase(): string {
  const configured = ((import.meta.env.VITE_AF_API_BASE_URL as string | undefined) ?? '').trim();
  // "/" = the API is served from the same address as the dashboard (one domain behind a load balancer).
  if (configured === '/' && typeof window !== 'undefined') return window.location.origin;
  if (configured) return configured;
  if (typeof window === 'undefined' || import.meta.env.MODE === 'test') return '';
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' ? 'http://127.0.0.1:8000' : '';
}

export const afApiBase = defaultApiBase().replace(/\/+$/, '');

export const hasAfApi = afApiBase.length > 0;

export class AfApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  if (!hasAfApi) throw new AfApiError('The Ambulance First API is not connected (VITE_AF_API_BASE_URL is not set).', 0, 'NO_API');
  let res: Response;
  try {
    res = await fetch(`${afApiBase}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new AfApiError('Could not reach the server. Check your connection and try again.', 0, 'NETWORK');
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body?.detail;
    const message = typeof detail === 'string' ? detail : detail?.message ?? 'Something went wrong. Please try again.';
    throw new AfApiError(message, res.status, typeof detail === 'object' ? detail?.code : undefined);
  }
  return body as T;
}

export const MIN_PASSWORD_LENGTH = 8;

/** Always resolves with the same message whether or not the e-mail exists. */
export function requestPasswordReset(email: string) {
  return call<{ message: string }>('/api/v1/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim() }),
  });
}

export function checkResetToken(token: string) {
  return call<{ valid: boolean; email?: string }>(`/api/v1/auth/reset-password/check?token=${encodeURIComponent(token)}`);
}

export function resetPassword(token: string, newPassword: string) {
  return call<void>('/api/v1/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

/** Simple rules shown to the user; the server enforces length too. */
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (new TextEncoder().encode(password).length > 72) return 'Use at most 72 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use at least one letter and one number.';
  if (password !== confirm) return 'The two passwords do not match.';
  return null;
}
