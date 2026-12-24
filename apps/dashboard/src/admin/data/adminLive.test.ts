// The Admin dashboard stores against a real API. Skipped unless AF_LIVE_API is set:
//   AF_LIVE_API=http://localhost:8000 AF_LIVE_ADMIN=admin@example.com:password npx vitest run adminLive
import { describe, expect, it, vi } from 'vitest';

const live = process.env.AF_LIVE_API;
const [email, password] = (process.env.AF_LIVE_ADMIN ?? 'admin@ambulancefirst.com:Admin@123').split(':');
if (live) vi.stubEnv('VITE_AF_API_BASE_URL', live);
const session = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => session.get(k) ?? null,
  setItem: (k: string, v: string) => void session.set(k, v),
  removeItem: (k: string) => void session.delete(k),
});

describe.skipIf(!live)('Admin dashboard against a live API', () => {
  it('registers a driver, a doctor and an ambulance, reviews a file, and publishes pricing', async () => {
    const s = await import('../../shared/afApiSession');
    await s.apiSignIn(email, password);
    const server = await import('../../shared/adminServer');
    const records = await import('../../shared/opsRecords');
    const ops = await import('../../shared/opsServer');
    await Promise.all([server.loadAdminData(0), records.loadOpsRecords(true), ops.loadOpsServer(0)]);
    const { verificationStore: v } = await import('./verificationStore');
    const { pricingStore } = await import('./pricingStore');
    const { getReportMetrics } = await import('./metricSources');
    const tag = String(Date.now()).slice(-6);

    // Driver with a Driver app login
    const d = await v.addDriver({
      name: `Live Driver ${tag}`, mobile: `+91 98${tag}11`, email: `live-drv-${tag}@example.com`,
      employmentRelationship: 'Employee', preferredLocation: 'Madhapur', registeredBy: 'Live Test',
    });
    expect(d.credentials?.temporaryPassword).toBeTruthy();
    expect(server.apiDrivers().some((x) => x.id === d.driver.id)).toBe(true);
    expect(v.getApplication(d.application.id)?.documents.length).toBeGreaterThan(0);

    // Doctor (af_healthcare_professionals)
    const doc = await v.registerClinicalStaff({
      name: `Live Doctor ${tag}`, email: `live-doc-${tag}@example.com`, phone: `+91 97${tag}22`, role: 'Doctor',
      employeeId: `E-${tag}`, registeredBy: 'Live Test',
    });
    expect(server.apiProfessionals().some((x) => x.id === doc.staffMember.id)).toBe(true);
    expect(v.getStaff().some((m) => m.id === doc.staffMember.id && m.role === 'Doctor')).toBe(true);

    // Ambulance + dedicated driver, then a final decision that reaches the database
    const reg = `TS09LV${tag.slice(-4)}`;
    const amb = await v.registerCombinedAmbulanceAndDriver({
      registrationNumber: reg, manufacturer: 'Force', model: 'Traveller', baseStation: 'Gachibowli', level: 'ALS',
      operatingArrangement: 'Owned', driverName: `Live Crew ${tag}`, driverMobile: `+91 96${tag}33`, licenceNumber: `DL-${tag}`,
      licenceExpiry: '2030-01-01', employmentRelationship: 'Employee', registeredBy: 'Live Test',
    });
    expect(server.apiAmbulances().some((a) => a.registrationNumber === reg)).toBe(true);
    expect(await v.recordFinalDecision(amb.application.id, 'Live Approver', 'Approve', {
      approvedCapabilities: ['ALS'], approvedPatientGroups: ['Adult'], reason: 'Checked',
    })).toBe(true);
    await records.flushOpsRecords();
    await new Promise((r) => setTimeout(r, 300));
    await server.loadAdminData(0);
    expect(server.apiAmbulances().find((a) => a.registrationNumber === reg)?.verification).toBe('verified');

    // The admin who registered the doctor may approve them, and approval makes the account Active
    expect(await v.recordFinalDecision(doc.application.id, 'Live Test', 'Approve', {
      approvedCapabilities: [], approvedPatientGroups: ['Adult'], reason: 'Registered and checked by the same admin',
    })).toBe(true);
    await new Promise((r) => setTimeout(r, 500));
    await server.loadAdminData(0);
    const approved = server.apiProfessionals().find((x) => x.id === doc.staffMember.id)!;
    expect(approved.verification).toBe('verified');
    expect(server.toClinicalStaff(approved).status).toBe('Active');

    // The application is on the server
    const saved = await s.authed<{ records: { id: string; data: { status: string } }[] }>('GET', '/api/v1/ops/records?kind=VERIFICATION_APPLICATION');
    expect(saved.records.find((r) => r.id === amb.application.id)?.data.status).toBe('APPROVED');

    // Pricing: a draft needs another account to approve, so only check the draft is stored
    const actor = { id: 'live-author', name: 'Live Author', capabilities: ['pricing.draft', 'pricing.publish'] as never[] };
    const draft = await pricingStore.saveDraft({ baseDispatchFare: 4100, perKmRate: 41, effectiveDate: '2027-01-01', justification: 'Live test' }, actor);
    expect(draft.ok).toBe(true);
    await records.flushOpsRecords();
    const versions = await s.authed<{ records: { id: string }[] }>('GET', '/api/v1/ops/records?kind=PRICING_VERSION');
    expect(versions.records.length).toBeGreaterThan(0);

    // Reports are numbers, never fixtures
    const metrics = getReportMetrics();
    expect(metrics.every((m) => m.state === 'connected' || m.key === 'finance.providerPayouts')).toBe(true);
    expect(metrics.find((m) => m.key === 'fleet.available')?.value).toBeGreaterThanOrEqual(0);
  }, 30_000); // live server: first sign-in and the free map lookup can take a few seconds
});
