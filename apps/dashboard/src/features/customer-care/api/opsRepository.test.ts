import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AfBooking } from '../../../shared/afContract';

// The Operations repository against a fake API: an empty database must show zeros and
// empty lists, and everything Operations records must be sent to the server.
vi.stubEnv('VITE_AF_API_BASE_URL', 'https://api.test');
const session = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => session.get(k) ?? null,
  setItem: (k: string, v: string) => void session.set(k, v),
  removeItem: (k: string) => void session.delete(k),
});

const server = {
  bookings: [] as AfBooking[],
  records: [] as { kind: string; id: string; bookingId?: string | null; data: unknown }[],
  posted: [] as { path: string; body: Record<string, unknown> }[],
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
  const u = new URL(url);
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(String(init.body)) : undefined;
  if (method !== 'GET') server.posted.push({ path: u.pathname, body });
  switch (`${method} ${u.pathname}`) {
    case 'POST /api/v1/auth/login':
      return json(200, { accessToken: 'a', refreshToken: 'r', user: { id: 'u1', email: body.email, name: 'Meera Iyer', role: 'OPERATOR', subjectId: 'u1' } });
    case 'GET /api/v1/auth/me':
      return json(200, { id: 'u1', email: 'meera@example.com', name: 'Meera Iyer', phone: null, role: 'OPERATOR' });
    case 'GET /api/v1/bookings':
      return json(200, { bookings: server.bookings });
    case 'POST /api/v1/bookings': {
      const now = new Date().toISOString();
      const b = { ...body.booking, id: `srv-${server.bookings.length + 1}`, reference: `AF-2026-00000${server.bookings.length + 1}`, revision: 1, events: [], createdAt: now, updatedAt: now } as AfBooking;
      server.bookings.unshift(b);
      return json(201, b);
    }
    case 'GET /api/v1/ops/records':
      return json(200, { records: server.records });
    case 'POST /api/v1/ops/records':
      for (const r of body.records) {
        server.records = [...server.records.filter((x) => !(x.kind === r.kind && x.id === r.id)), r];
      }
      return json(200, { saved: body.records.length });
    case 'GET /api/v1/directory':
      return json(200, { providers: [], drivers: [], vehicles: [] });
    case 'GET /api/v1/fleet/locations':
      return json(200, { locations: [] });
    case 'GET /api/v1/settings/pricing.ambulance':
      return json(200, { key: 'pricing.ambulance', value: null, updatedAt: null, updatedBy: null });
    case 'GET /api/v1/notifications':
      return json(200, { notifications: [], unread: 0 });
    case 'PATCH /api/v1/bookings/srv-1': {
      const next = { ...server.bookings[0], ...body.booking, revision: (server.bookings[0].revision ?? 1) + 1 } as AfBooking;
      server.bookings[0] = next;
      return json(200, next);
    }
    default:
      return json(404, { detail: `no fake for ${method} ${u.pathname}` });
  }
});
vi.stubGlobal('WebSocket', undefined);

let api: typeof import('./customerCareApi').customerCareApi;
let records: typeof import('../../../shared/opsRecords');

beforeAll(async () => {
  const s = await import('../../../shared/afApiSession');
  await s.apiSignIn('meera@example.com', 'secret-pass');
  ({ customerCareApi: api } = await import('./customerCareApi'));
  records = await import('../../../shared/opsRecords');
});

describe('Operations on an empty database', () => {
  it('shows zeros and empty lists, never sample data', async () => {
    const m = await api.getDashboard();
    const counts = Object.entries(m).filter(([, v]) => typeof v === 'number');
    expect(counts.length).toBeGreaterThan(10);
    for (const [k, v] of counts) expect([k, v]).toEqual([k, 0]);
    expect(m.hourlyRequests.every((h) => h.count === 0)).toBe(true);
    expect((await api.getBookings()).total).toBe(0);
    expect(await api.getActiveTrips()).toEqual([]);
    expect(await api.getNotifications()).toEqual([]);
    expect(await api.getFleetResources()).toEqual([]);
    expect(await api.getProviderDirectory()).toEqual([]);
    expect(await api.getUnifiedExceptions()).toEqual([]);
    expect(await api.getFleetAvailabilityCases()).toEqual([]);
    expect(await api.getDrafts()).toEqual([]);
    const price = await api.getPriceConfig();
    expect(Object.values(price.baseRates).every((v) => v === 0)).toBe(true);
    const me = await api.getMyProfile();
    expect(me.name).toBe('Meera Iyer');
    expect(me.workSummary.today.callsMade).toBe(0);
  });

  it('creates a phone booking on the server and keeps its call log there', async () => {
    const created = await api.createTelephoneIntake({
      callerName: 'Ravi', callerPhone: '+91 90000 00001', relationship: 'Son', patientName: 'Sita', patientAge: 70,
      patientGender: 'Female', conditionSummary: 'Fall at home', pickupAddress: 'Road 1, Kondapur', pickupCity: 'Hyderabad',
      destinationHospital: 'City Hospital', destinationCity: 'Hyderabad', serviceType: 'BLS', isImmediate: true,
      oxygenRequired: false, ventilatorRequired: false, doctorRequired: false,
    }, 'Meera Iyer');
    expect(created.id).toBe('srv-1');
    expect(created.reference).toBe('AF-2026-000001');
    const post = server.posted.find((p) => p.path === '/api/v1/bookings')!;
    expect((post.body.booking as AfBooking).intakeSource).toBe('TELEPHONE_INTAKE');

    await api.saveCallLog({ bookingId: created.id, agentId: 'u1', agentName: 'Meera Iyer', durationSeconds: 95, outcome: 'REACHED', notes: 'Address confirmed' });
    await records.flushOpsRecords();
    const kinds = server.records.map((r) => r.kind);
    expect(kinds).toContain('CALL_LOG');
    expect(kinds).toContain('BOOKING_OPS');
    expect(kinds).toContain('TIMELINE_EVENT');

    const m = await api.getDashboard();
    expect(m.newRequestsCount + m.waitingForFirstCallCount + m.verificationPendingCount).toBeGreaterThan(0);
    expect(m.hourlyRequests.reduce((a, h) => a + h.count, 0)).toBe(1);
    expect((await api.getCallLogs(created.id)).map((c) => c.notes)).toEqual(['Address confirmed']);
  });
});
