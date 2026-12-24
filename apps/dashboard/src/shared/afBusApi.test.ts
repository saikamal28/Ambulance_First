import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AfBooking } from './afContract';

// API mode: the dashboard is built with VITE_AF_API_BASE_URL and signed in through the API.
vi.stubEnv('VITE_AF_API_BASE_URL', 'https://api.test');
const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});

type Call = { method: string; path: string; auth?: string; body?: Record<string, unknown> };
const calls: Call[] = [];
let server: Record<string, AfBooking> = {};
let conflictsLeft = 0;

const booking = (id: string, status = 'QUOTE_SENT'): AfBooking => ({
  id,
  reference: `AF-2026-${id}`,
  serviceLine: 'TRANSPORT',
  serviceType: 'ROAD',
  status,
  requestedTier: 'ALS',
  priority: 'HIGH',
  isUrgent: true,
  intakeSource: 'CUSTOMER_APP',
  customer: { id: 'CUS-1001', name: 'Ashok Kumar', phone: '+91 98765 43210' },
  patient: { name: 'Ramesh', age: 68, gender: 'Male' },
  pickup: { address: 'Banjara Hills', city: 'Hyderabad' },
  support: {},
  events: [],
  createdAt: '2026-12-14T08:00:00Z',
  updatedAt: '2026-12-14T08:00:00Z',
  revision: 3,
} as unknown as AfBooking);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
  const u = new URL(url);
  const auth = (init.headers as Record<string, string>)?.Authorization;
  const body = init.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ method: init.method ?? 'GET', path: u.pathname, auth, body });
  if (auth === 'Bearer expired') return json(401, { detail: 'Session expired or invalid' });
  if (u.pathname === '/api/v1/auth/login') {
    if (body.email === 'driver@ambulancefirst.com') {
      return json(403, { detail: { code: 'WRONG_SURFACE', message: 'Please sign in on the mobile app.' } });
    }
    return json(200, {
      accessToken: 'a1', refreshToken: 'r1',
      user: { id: 'u1', email: body.email, name: 'Imran Khan', role: 'SUPERVISOR', subjectId: 'demo-supervisor' },
    });
  }
  if (u.pathname === '/api/v1/auth/refresh') return json(200, { accessToken: 'a2', refreshToken: 'r2' });
  if (u.pathname === '/api/v1/bookings') return json(200, { bookings: Object.values(server) });
  const m = u.pathname.match(/^\/api\/v1\/bookings\/(.+)$/);
  if (m) {
    const cur = server[m[1]];
    if (!cur) return json(404, { detail: 'Booking not found' });
    if ((init.method ?? 'GET') === 'GET') return json(200, cur);
    if (conflictsLeft > 0) {
      conflictsLeft--;
      server[m[1]] = { ...cur, revision: cur.revision + 1 };
      return json(409, { detail: { code: 'REVISION_CONFLICT', message: 'Changed by someone else' } });
    }
    if (body.baseRevision !== cur.revision) return json(409, { detail: { code: 'REVISION_CONFLICT', message: 'stale' } });
    const next = { ...cur, ...(body.booking as Partial<AfBooking>), id: cur.id, revision: cur.revision + 1 } as AfBooking;
    server[m[1]] = next;
    return json(200, next);
  }
  return json(404, { detail: 'nope' });
});

let session: typeof import('./afApiSession');
let bus: typeof import('./afBus');

beforeAll(async () => {
  session = await import('./afApiSession');
  bus = await import('./afBus');
});

afterEach(() => {
  bus.stopBus();
  calls.length = 0;
  server = {};
  conflictsLeft = 0;
});

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('dashboard bookings over the API', () => {
  it('signs staff in on the dashboard surface and refuses mobile accounts', async () => {
    const user = await session.apiSignIn('Supervisor@AmbulanceFirst.com', 'Ops@123');
    expect(user.role).toBe('SUPERVISOR');
    expect(calls[0].body).toEqual({ email: 'supervisor@ambulancefirst.com', password: 'Ops@123', surface: 'dashboard' });
    expect(session.apiSignedIn()).toBe(true);
    await expect(session.apiSignIn('driver@ambulancefirst.com', 'Driver@123')).rejects.toThrow('mobile app');
  });

  it('reads bookings from the server and writes changes with baseRevision, retrying a conflict', async () => {
    session.setApiTokens({ accessToken: 'a1', refreshToken: 'r1' });
    server = { b1: booking('b1') };
    expect(bus.readBus()).toEqual([]); // first read starts the load
    await bus.busReady();
    expect(bus.readBus().map((b) => b.id)).toEqual(['b1']);

    conflictsLeft = 1;
    const shown = bus.updateBusBooking('b1', (b) => { b.status = 'CUSTOMER_ACCEPTED'; }, { type: 'QUOTE_ACCEPTED', actorRole: 'OPERATOR' });
    expect(shown?.status).toBe('CUSTOMER_ACCEPTED'); // shown at once
    for (let i = 0; i < 10; i++) await flush();

    const patches = calls.filter((c) => c.method === 'PATCH');
    expect(patches).toHaveLength(2);
    expect(patches[1].body?.baseRevision).toBe(4);
    expect(patches[1].body?.event).toEqual({ type: 'QUOTE_ACCEPTED' });
    expect(patches[1].body?.booking).toEqual({ status: 'CUSTOMER_ACCEPTED' }); // only what changed
    expect(server.b1.status).toBe('CUSTOMER_ACCEPTED');
    expect(bus.busBooking('b1')?.revision).toBe(5);
  });

  it('refreshes an expired token once and repeats the call', async () => {
    session.setApiTokens({ accessToken: 'expired', refreshToken: 'r1' });
    server = { b2: booking('b2') };
    await bus.busReady();
    expect(calls.map((c) => c.path)).toEqual(['/api/v1/bookings', '/api/v1/auth/refresh', '/api/v1/bookings']);
    expect(session.apiAccessToken()).toBe('a2');
    expect(bus.readBus().map((b) => b.id)).toEqual(['b2']);
  });
});

describe('booking patches', () => {
  it('carry only the changed fields, section by section', () => {
    expect(
      bus.bookingPatch(
        { status: 'QUOTE_SENT', patient: { name: '(hidden)', age: 68 }, quote: { status: 'SENT', total: 2625 }, trip: { stage: 'DISPATCHED' } },
        { status: 'CUSTOMER_ACCEPTED', patient: { name: '(hidden)', age: 68 }, quote: { status: 'ACCEPTED', total: 2625, decision: 'ACCEPTED' } }
      )
    ).toEqual({ status: 'CUSTOMER_ACCEPTED', quote: { status: 'ACCEPTED', decision: 'ACCEPTED' }, trip: null });
  });
});

describe('Operations booking history', () => {
  it('spells out the customer review of the driver', async () => {
    const { describeReview } = await import('./opsBusAdapter');
    const b = {
      ...booking('b3', 'COMPLETED'),
      allocation: { driverName: 'Liam Scott' },
      review: { rating: 4, tags: ['ON_TIME', 'CARING_CREW'], comment: 'Calm and quick', createdAt: '2026-12-14T09:00:00Z' },
    } as unknown as AfBooking;
    expect(describeReview(b)).toBe('Customer rated Liam Scott 4/5: On time, Caring crew. "Calm and quick"');
  });
});
