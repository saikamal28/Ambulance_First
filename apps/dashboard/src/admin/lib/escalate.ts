import { readBus } from '../../shared/afBus';
import { apiAmbulances } from '../../shared/adminServer';
import { confirmOpsRecords, saveOpsRecords } from '../../shared/opsRecords';

/**
 * Admin escalation: opens a record in the Operations exceptions queue. `target` is a booking reference
 * or an ambulance; an escalation about an ambulance has no booking and carries the vehicle number.
 */
export async function escalateToOperations(target: string, role: string, note: string, about = 'Escalated by admin'): Promise<string> {
  const booking = readBus().find((b) => b.reference === target || b.id === target);
  const vehicle = booking ? undefined : apiAmbulances().find((a) => a.id === target || a.registrationNumber === target);
  const id = `EXC-ADM-${Date.now()}`;
  saveOpsRecords('EXCEPTION', [
    {
      id,
      bookingId: booking?.id ?? null,
      data: {
        id,
        bookingId: booking?.id ?? '',
        bookingReference: booking?.reference ?? vehicle?.registrationNumber ?? target,
        category: 'OPERATIONAL_BLOCKER',
        severity: 'HIGH',
        status: 'OPEN',
        reason: `${about} to ${role}`,
        owner: role,
        nextAllowedAction: 'Review and respond',
        evidenceSummary: note,
        createdAt: new Date().toISOString(),
      },
    },
  ]);
  await confirmOpsRecords(); // throws when the server did not store it
  return id;
}
