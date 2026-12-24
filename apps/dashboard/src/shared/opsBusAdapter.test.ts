import { describe, expect, it } from 'vitest';
import { estimateRoadKm, healOpsBooking, sameQuote } from './opsBusAdapter';
import type { AfBooking } from './afContract';
import type { CustomerCareBooking } from '../features/customer-care/domain/types';

const booking = (patientName: string, destination: string, km: number) =>
  ({
    id: 'b1',
    patient: { name: patientName, age: 68, gender: 'Male', conditionSummary: 'Chest pain' },
    caller: { name: patientName === '(hidden)' ? '(hidden)' : 'Sita', phone: patientName === '(hidden)' ? '' : '+91 90000 11111', relationship: 'Daughter' },
    route: { pickupAddress: patientName === '(hidden)' ? '' : 'Banjara Hills', pickupCity: 'Hyderabad', destinationHospital: destination, destinationCity: 'Hyderabad', distanceKm: km },
    internalNotes: 'Ops note',
  }) as unknown as CustomerCareBooking;

describe('Operations copy of a booking', () => {
  it('takes patient, caller and route from the server where the saved copy was redacted', () => {
    const saved = booking('(hidden)', 'Home visit', 0);
    const fresh = booking('Ramesh Kumar', 'Apollo Hospitals', 6);
    const healed = healOpsBooking(saved, fresh) as unknown as Record<string, any>;
    expect(healed.patient.name).toBe('Ramesh Kumar');
    expect(healed.caller.phone).toBe('+91 90000 11111');
    expect(healed.route.destinationHospital).toBe('Apollo Hospitals');
    expect(healed.route.distanceKm).toBe(6);
    expect(healed.internalNotes).toBe('Ops note'); // Ops-only fields stay
  });

  it('keeps what Operations already holds', () => {
    const saved = booking('Ramesh K.', 'AIG Hospitals', 9);
    const healed = healOpsBooking(saved, booking('Ramesh Kumar', 'Apollo Hospitals', 6)) as unknown as Record<string, any>;
    expect(healed.patient.name).toBe('Ramesh K.');
    expect(healed.route.destinationHospital).toBe('AIG Hospitals');
  });

  it('matches a local quote to the server quote by version (the server gives its own id)', () => {
    expect(sameQuote({ id: 'q-b1-1-abc', version: 1 }, { id: '7b0d…uuid', version: 1 })).toBe(true);
    expect(sameQuote({ id: 'q-b1-2-def', version: 2 }, { id: '7b0d…uuid', version: 1 })).toBe(false);
    expect(sameQuote({ id: 'q', version: 1 }, undefined)).toBe(false);
  });

  it('always takes the server road distance over an old estimate', () => {
    const healed = healOpsBooking(booking('Ramesh K.', 'AIG Hospitals', 1), booking('Ramesh Kumar', 'Atmakur', 262.4)) as unknown as Record<string, any>;
    expect(healed.route.distanceKm).toBe(262.4);
  });
});

describe('Pickup to destination distance', () => {
  const af = (extra: Partial<AfBooking>) => ({
    pickup: { address: 'My location', city: 'Hyderabad', lat: 17.4572, lng: 78.37069 },
    destination: { address: 'Atmakur', city: 'Atmakur', lat: 14.6186, lng: 79.6214 },
    ...extra,
  }) as unknown as AfBooking;

  it('uses the road distance the server worked out', () => {
    expect(estimateRoadKm(af({ route: { distanceKm: 262.44, source: 'OSRM' } }))).toBe(262.4);
  });

  it('falls back to the straight line x 1.3, never a made-up minimum', () => {
    expect(estimateRoadKm(af({}))).toBeGreaterThan(400);
    const same = af({ destination: { address: 'x', city: 'Hyderabad', lat: 17.4572, lng: 78.37069 } });
    expect(estimateRoadKm(same)).toBe(0);
    expect(estimateRoadKm(af({ destination: { address: 'Atmakur', city: '' } }))).toBe(0);
  });
});
