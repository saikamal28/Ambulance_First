// Support tickets and review moderation from the dashboard against a real API. Skipped unless AF_LIVE_API is set:
//   AF_LIVE_API=http://localhost:8000 npx vitest run src/shared/supportLive.test.ts
import { describe, expect, it, vi } from 'vitest';

const live = process.env.AF_LIVE_API;
if (live) vi.stubEnv('VITE_AF_API_BASE_URL', live);

describe.skipIf(!live)('support desk against a live API', () => {
  it('a customer ticket is answered and resolved by Operations', async () => {
    const session = await import('./afApiSession');
    const support = await import('./supportApi');

    const login = await session.publicCall<{ accessToken: string }>('POST', '/api/v1/auth/login', {
      email: 'customer@ambulancefirst.com', password: 'User@123', surface: 'mobile',
    });
    const ticket = await fetch(`${live}/api/v1/me/support-tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.accessToken}` },
      body: JSON.stringify({ subject: 'Need the invoice', description: 'For insurance', category: 'billing' }),
    }).then((r) => r.json());

    await session.apiSignIn('ops@ambulancefirst.com', 'Ops@123');
    const active = await support.listTickets('active');
    expect(active.some((t) => t.id === ticket.id)).toBe(true);

    const replied = await support.replyToTicket(ticket.id, 'Sent to your e-mail.');
    expect(replied.status).toBe('waiting_for_customer');
    const taken = await support.updateTicket(ticket.id, { assignToMe: true });
    expect(taken.assignedTo).toBeTruthy();
    const resolved = await support.updateTicket(ticket.id, { status: 'resolved', note: 'Invoice e-mailed' });
    expect(resolved.status).toBe('resolved');
    expect((await support.listTickets('done')).some((t) => t.id === ticket.id)).toBe(true);

    const reviews = await support.listReviews('all');
    expect(Array.isArray(reviews)).toBe(true);
  });
});
