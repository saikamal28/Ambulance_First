import { useEffect, useRef, useState } from 'react';
import { subscribeAdminData } from './adminServer';
import { AF_REALTIME_EVENT, subscribeBus } from './afBus';
import { subscribeOpsRecords } from './opsRecords';

/**
 * Calls `reload` when the server tells us something changed: a booking, an Operations record,
 * a notification, the rate card or a vehicle position. Several changes in a row reload once.
 */
export function useLiveRefresh(reload: () => unknown, delayMs = 400) {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void latest.current();
      }, delayMs);
    };
    const offBus = subscribeBus(schedule);
    const offRecords = subscribeOpsRecords(schedule);
    const onRealtime = (e: Event) => {
      const type = ((e as CustomEvent).detail as { type?: string })?.type;
      if (type === 'notification' || type === 'setting.changed' || type === 'location' || type === 'ops.changed') schedule();
    };
    window.addEventListener(AF_REALTIME_EVENT, onRealtime);
    return () => {
      if (timer) clearTimeout(timer);
      offBus();
      offRecords();
      window.removeEventListener(AF_REALTIME_EVENT, onRealtime);
    };
  }, [delayMs]);
}

/**
 * Re-renders the calling component whenever bookings, Operations records, admin data
 * (fleet, drivers, staff, providers, payments) or a realtime change arrives.
 */
export function useLiveVersion(): number {
  const [version, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  useLiveRefresh(bump, 200);
  useEffect(() => subscribeAdminData(bump), []);
  return version;
}
