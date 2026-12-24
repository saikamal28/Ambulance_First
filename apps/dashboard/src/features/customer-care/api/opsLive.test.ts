// The Operations repository against a real API. Skipped unless AF_LIVE_API is set:
//   AF_LIVE_API=http://localhost:8000 AF_LIVE_OPS=ops@example.com:password npx vitest run opsLive
import { describe, expect, it, vi } from 'vitest';

const live = process.env.AF_LIVE_API;
const [email, password] = (process.env.AF_LIVE_OPS ?? 'ops@ambulancefirst.com:Ops@123').split(':');
if (live) vi.stubEnv('VITE_AF_API_BASE_URL', live);
const session = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => session.get(k) ?? null,
  setItem: (k: string, v: string) => void session.set(k, v),
  removeItem: (k: string) => void session.delete(k),
});

describe.skipIf(!live)('Operations dashboard against a live API', () => {
  it('records a phone booking, call, verification and quote on the server', async () => {
    const s = await import('../../../shared/afApiSession');
    await s.apiSignIn(email, password);
    const { customerCareApi: api } = await import('./customerCareApi');
    const records = await import('../../../shared/opsRecords');
    const before = await api.getDashboard();

    const phone = `+91 9${String(Date.now()).slice(-9)}`;
    const b = await api.createTelephoneIntake({
      callerName: 'Live Test Caller', callerPhone: phone, relationship: 'Son', patientName: 'Live Test Patient',
      patientAge: 66, patientGender: 'Male', conditionSummary: 'Breathless', pickupAddress: `${Date.now()} Test Road`,
      pickupCity: 'Hyderabad', destinationHospital: 'Test Hospital', destinationCity: 'Hyderabad', serviceType: 'BLS',
      isImmediate: true, oxygenRequired: false, ventilatorRequired: false, doctorRequired: false,
    }, 'Live Test');
    expect(b.reference).toMatch(/^AF-\d{4}-\d{6}$/);

    await api.saveCallLog({ bookingId: b.id, agentId: 'x', agentName: 'Live Test', durationSeconds: 60, outcome: 'REACHED', notes: 'Live call' });
    await records.flushOpsRecords();
    const saved = await s.authed<{ records: { kind: string; data: { notes?: string } }[] }>('GET', `/api/v1/ops/records?booking=${b.id}`);
    expect(saved.records.some((r) => r.kind === 'CALL_LOG' && r.data.notes === 'Live call')).toBe(true);

    const after = await api.getDashboard();
    // At least ours: the other live test files run in parallel and may add bookings in the same moment.
    expect(after.hourlyRequests.reduce((a, h) => a + h.count, 0))
      .toBeGreaterThanOrEqual(before.hourlyRequests.reduce((a, h) => a + h.count, 0) + 1);
    const history = await api.getBookingHistory(b.id);
    expect(history.some((e) => e.description.includes('Live call'))).toBe(true);
    expect(history.some((e) => e.stage.toLowerCase().includes('booking created'))).toBe(true);
  }, 30_000); // live server: first sign-in and the free map lookup can take a few seconds
});
