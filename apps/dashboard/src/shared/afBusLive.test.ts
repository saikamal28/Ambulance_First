// Runs the dashboard's booking calls against a real API. Skipped unless AF_LIVE_API is set, e.g.
//   AF_LIVE_API=http://localhost:8000 npx vitest run src/shared/afBusLive.test.ts
import { describe, expect, it, vi } from 'vitest';

const live = process.env.AF_LIVE_API;
if (live) vi.stubEnv('VITE_AF_API_BASE_URL', live);

describe.skipIf(!live)('dashboard against a live API', () => {
  it('operations quotes a customer booking and sees the change', async () => {
    const session = await import('./afApiSession');
    const bus = await import('./afBus');

    // A customer books from the app (plain API call here)
    const login = await session.publicCall<{ accessToken: string }>('POST', '/api/v1/auth/login', {
      email: 'customer@ambulancefirst.com', password: 'User@123', surface: 'mobile',
    });
    const created = await fetch(`${live}/api/v1/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.accessToken}` },
      body: JSON.stringify({ booking: {
        serviceType: 'ROAD', requestedTier: 'BLS', priority: 'MEDIUM', isUrgent: false,
        patient: { name: 'Lakshmi Devi', age: 72, gender: 'Female' },
        pickup: { address: 'Road 10, Jubilee Hills', city: 'Hyderabad' },
      } }),
    }).then((r) => r.json());

    // Operations signs in on the dashboard and works through the shared bus
    await session.apiSignIn('ops@ambulancefirst.com', 'Ops@123');
    await bus.busReady();
    expect(bus.busBooking(created.id)?.reference).toBe(created.reference);

    let error: string | undefined;
    const warn = vi.spyOn(console, 'warn').mockImplementation((...args) => { error = String(args[1] ?? args[0]); });
    bus.updateBusBooking(created.id, (b) => {
      b.status = 'QUOTE_SENT';
      b.quote = {
        id: 'draft', version: 1, status: 'SENT', tier: 'BLS', baseFare: 1200, distanceKm: 4, subtotal: 1800,
        taxPercent: 5, taxAmount: 90, total: 1890, currency: 'INR',
        validUntil: new Date(Date.now() + 3600_000).toISOString(),
      } as never;
    }, { type: 'QUOTE_SENT', actorRole: 'OPERATOR' });
    for (let i = 0; i < 50 && bus.busBooking(created.id)?.revision === created.revision; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(error).toBeUndefined();
    const fresh = await session.authed<{ status: string; quote: { total: number } }>('GET', `/api/v1/bookings/${created.id}`);
    expect(fresh.status).toBe('QUOTE_SENT');
    expect(fresh.quote.total).toBe(1890);
    warn.mockRestore();
    bus.stopBus();
  }, 30_000); // live server: first sign-in and the free map lookup can take a few seconds
});
