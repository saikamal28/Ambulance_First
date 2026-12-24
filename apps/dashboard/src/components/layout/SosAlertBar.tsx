import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Siren } from 'lucide-react';
import { listSos, updateSos, type SosAlert } from '../../shared/fieldOps';
import { useLiveRefresh } from '../../shared/useLiveRefresh';

const since = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
};

/** Open driver SOS alerts, pinned above every Operations page until someone resolves them. */
export const SosAlertBar: React.FC = () => {
  const [alerts, setAlerts] = useState<SosAlert[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setAlerts(await listSos(true));
    } catch {
      // The bar stays as it was; the next realtime change retries.
    }
  };
  useLiveRefresh(load, 200);
  useEffect(() => {
    void load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  const act = async (a: SosAlert, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    const note = status === 'RESOLVED' ? window.prompt('How was this resolved? (optional)') ?? undefined : undefined;
    setBusy(a.id);
    setError(null);
    try {
      await updateSos(a.id, status, note);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the alert.');
    } finally {
      setBusy(null);
    }
  };

  if (alerts.length === 0) return null;
  return (
    <div role="alert" className="border-b border-red-300 bg-red-50 px-3 py-2 dark:border-red-900 dark:bg-red-950/60 sm:px-4 lg:px-6">
      {alerts.map((a) => (
        <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1 text-sm text-red-900 dark:text-red-100">
          <span className="flex items-center gap-2 font-bold">
            <Siren size={16} className={a.status === 'OPEN' ? 'animate-pulse' : ''} />
            SOS · {a.driverName ?? a.driverId}
            {a.vehicleNumber ? ` · ${a.vehicleNumber}` : ''}
          </span>
          <span className="text-xs">
            {since(a.raisedAt)}
            {a.status === 'ACKNOWLEDGED' ? ` · acknowledged by ${a.acknowledgedBy ?? 'Operations'}` : ' · not acknowledged'}
          </span>
          {a.note && <span className="text-xs italic">“{a.note}”</span>}
          {a.bookingId && (
            <Link className="text-xs font-semibold underline" to={`/ops/bookings/${a.bookingId}`}>
              {a.bookingReference ?? 'Booking'}
            </Link>
          )}
          {a.lat != null && a.lng != null && (
            <a className="flex items-center gap-1 text-xs font-semibold underline" target="_blank" rel="noreferrer"
               href={`https://www.google.com/maps?q=${a.lat},${a.lng}`}>
              <MapPin size={12} /> Location
            </a>
          )}
          {a.driverPhone && (
            <a className="flex items-center gap-1 text-xs font-semibold underline" href={`tel:${a.driverPhone}`}>
              <Phone size={12} /> {a.driverPhone}
            </a>
          )}
          <span className="ml-auto flex gap-2">
            {a.status === 'OPEN' && (
              <button type="button" disabled={busy === a.id} onClick={() => act(a, 'ACKNOWLEDGED')}
                      className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                Acknowledge
              </button>
            )}
            <button type="button" disabled={busy === a.id} onClick={() => act(a, 'RESOLVED')}
                    className="rounded-md border border-red-400 px-3 py-1 text-xs font-semibold hover:bg-red-100 disabled:opacity-60 dark:hover:bg-red-900">
              Resolve
            </button>
          </span>
        </div>
      ))}
      {error && <p className="pt-1 text-xs text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
};
