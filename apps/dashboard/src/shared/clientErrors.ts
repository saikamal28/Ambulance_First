// In release builds, unexpected errors are not printed to the browser console (people using the dashboard should
// never see them). They are sent to the server log instead (POST /api/v1/public/client-errors) so the team can fix
// them, and the screen shows a friendly message (AppErrorPage).
import { afApiBase, hasAfApi } from './afApi';

const isRelease = import.meta.env.PROD && import.meta.env.MODE !== 'test';
let sent = 0;

export function reportClientError(error: unknown, where?: string): void {
  if (!hasAfApi || sent >= 20) return; // a broken page must not flood the server
  sent += 1;
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');
  const body = JSON.stringify({
    app: 'dashboard',
    platform: 'web',
    message: `${where ? `${where}: ` : ''}${e.message}`.slice(0, 1000),
    stack: (e.stack ?? '').slice(0, 4000) || null,
    url: window.location.pathname.slice(0, 500),
  });
  const url = `${afApiBase}/api/v1/public/client-errors`;
  try {
    if (navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' }))) return;
  } catch {
    /* fall through to fetch */
  }
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
}

/** Call once at start-up. In development errors stay in the console as usual. */
export function installClientErrorReporting(): void {
  if (!isRelease || typeof window === 'undefined') return;
  window.addEventListener('error', (event) => {
    // Resource load failures (an image, a map tile) are not app errors.
    if (!(event instanceof ErrorEvent)) return;
    event.preventDefault(); // keeps it out of the console
    reportClientError(event.error ?? event.message, 'uncaught');
  });
  window.addEventListener('unhandledrejection', (event) => {
    event.preventDefault();
    reportClientError(event.reason, 'unhandled promise');
  });
}
