import { loadAdminData } from '../shared/adminServer';
import { busReady } from '../shared/afBus';
import { loadOpsRecords } from '../shared/opsRecords';
import { loadOpsServer } from '../shared/opsServer';

/** Everything the first screen shows, asked for at once. Callers after the first share the same requests. */
export async function loadWorkspaceData(role: string): Promise<void> {
  if (role === 'UNASSIGNED') return;
  await Promise.allSettled([
    busReady(),
    loadOpsRecords(),
    loadOpsServer(),
    ...(role === 'ADMIN' ? [loadAdminData()] : []),
  ]);
}
