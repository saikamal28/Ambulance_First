import React, { useEffect, useState } from 'react';
import { Card, CardHeader } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { listSos, listVehicleChecks, type SosAlert, type VehicleCheck } from '../../../shared/fieldOps';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

const SOS_TONE: Record<SosAlert['status'], string> = {
  OPEN: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200',
  ACKNOWLEDGED: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  RESOLVED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

/** SOS history and the vehicle checks crews submit from the Driver app. */
export const CrewReportsPage: React.FC = () => {
  const [sos, setSos] = useState<SosAlert[]>([]);
  const [checks, setChecks] = useState<VehicleCheck[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [a, c] = await Promise.all([listSos(false), listVehicleChecks()]);
      setSos(a);
      setChecks(c);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load crew reports.');
    } finally {
      setLoading(false);
    }
  };
  useLiveRefresh(load);
  useEffect(() => {
    void load();
  }, []);

  if (loading) return <LoadingState />;
  return (
    <div className="space-y-5 max-w-6xl">
      <div>
        <h1 className="text-lg font-bold text-fg">Crew reports</h1>
        <p className="text-xs text-fg-muted">SOS alerts and vehicle checks sent by drivers from the Driver app.</p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      <Card>
        <CardHeader title="SOS alerts" subtitle={`${sos.filter((a) => a.status !== 'RESOLVED').length} open`} />
        {sos.length === 0 ? (
          <EmptyState title="No SOS alerts" description="When a driver presses SOS it appears here and at the top of every page." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-fg-muted">
                <tr><th className="py-2 pr-3">Raised</th><th className="pr-3">Driver</th><th className="pr-3">Vehicle</th>
                  <th className="pr-3">Booking</th><th className="pr-3">Note</th><th className="pr-3">Status</th><th>Handled by</th></tr>
              </thead>
              <tbody>
                {sos.map((a) => (
                  <tr key={a.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{when(a.raisedAt)}</td>
                    <td className="pr-3">{a.driverName ?? a.driverId}<div className="text-xs text-fg-muted">{a.driverPhone}</div></td>
                    <td className="pr-3">{a.vehicleNumber ?? a.vehicleId ?? '—'}</td>
                    <td className="pr-3">{a.bookingReference ?? '—'}</td>
                    <td className="pr-3">{a.note ?? '—'}{a.resolution ? <div className="text-xs text-fg-muted">Resolution: {a.resolution}</div> : null}</td>
                    <td className="pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SOS_TONE[a.status]}`}>{a.status}</span></td>
                    <td>{a.resolvedBy ?? a.acknowledgedBy ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Vehicle checks" subtitle={`${checks.length} submitted`} />
        {checks.length === 0 ? (
          <EmptyState title="No vehicle checks yet" description="Drivers submit these from Inventory in the Driver app." />
        ) : (
          <div className="mt-4 space-y-2">
            {checks.map((c) => (
              <div key={c.id} className="rounded-lg border border-line">
                <button type="button" onClick={() => setOpen(open === c.id ? null : c.id)}
                        className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-left text-sm">
                  <span className="font-semibold">{c.vehicleNumber ?? c.vehicleId ?? 'Vehicle'}</span>
                  <span className="text-fg-muted">{c.driverName ?? c.driverId}</span>
                  <span className="text-fg-muted">{when(c.submittedAt)}</span>
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${c.issueCount ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'}`}>
                    {c.issueCount ? `${c.issueCount} issue(s)` : 'All OK'}
                  </span>
                </button>
                {open === c.id && (
                  <div className="border-t border-line px-3 py-2 text-sm">
                    {c.items.filter((i) => i.status !== 'OK').length === 0 && <p className="text-fg-muted">Every item was OK.</p>}
                    <ul className="space-y-1">
                      {c.items.filter((i) => i.status !== 'OK').map((i) => (
                        <li key={i.id}><span className="font-semibold">{i.status.replace('_', ' ')}</span> · {i.label}{i.note ? ` · ${i.note}` : ''}</li>
                      ))}
                    </ul>
                    {c.remarks && <p className="mt-2 text-fg-muted">Remarks: {c.remarks}</p>}
                    <p className="mt-2 text-xs text-fg-muted">{c.okCount} OK · {c.notCheckedCount} not checked</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
