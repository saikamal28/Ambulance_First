/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { Bell, X, ShieldAlert, CheckCircle2, FileText, AlertCircle, Clock } from 'lucide-react';
import { usePrototype } from '../../lib/prototypeContext';
import { AF_REALTIME_EVENT } from '../../../shared/afBus';
import { apiNotifications, loadOpsServer } from '../../../shared/opsServer';

export interface FloatingAlert {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  category: 'verification' | 'exception' | 'fleet' | 'system';
  createdAt: number;
}

export const PersistentFloatingNotifications: React.FC = () => {
  // New notifications for this account arrive over the realtime channel and pop up here.
  const [alerts, setAlerts] = useState<FloatingAlert[]>([]);

  useEffect(() => {
    const seen = new Set(apiNotifications().map((n) => n.id));
    const onRealtime = (e: Event) => {
      const type = ((e as CustomEvent).detail as { type?: string })?.type;
      if (type !== 'notification') return;
      void loadOpsServer(0).then(() => {
        const fresh = apiNotifications().filter((n) => !n.read && !seen.has(n.id));
        fresh.forEach((n) => seen.add(n.id));
        if (!fresh.length) return;
        setAlerts((prev) => [
          ...fresh.map((n) => ({
            id: n.id,
            title: n.title,
            message: n.message,
            timestamp: new Date(n.createdAt).toLocaleTimeString('en-IN', { timeStyle: 'short' }),
            category: 'system' as const,
            createdAt: Date.now(),
          })),
          ...prev,
        ].slice(0, 4));
      });
    };
    window.addEventListener(AF_REALTIME_EVENT, onRealtime);
    return () => window.removeEventListener(AF_REALTIME_EVENT, onRealtime);
  }, []);


  // Remove alert manually
  const dismissAlert = (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  // Ensure alerts remain visible for at least 60 seconds unless dismissed
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setAlerts((prev) =>
        prev.filter((alert) => {
          // Keep visible for at least 60 seconds (60000 ms)
          const elapsed = now - alert.createdAt;
          if (elapsed > 70000) {
            // After 70 seconds, automatically retire from floating window to notification center
            return false;
          }
          return true;
        })
      );
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  if (alerts.length === 0) return null;

  return (
    <aside aria-label="Notifications" className="fixed top-6 right-6 z-50 flex flex-col gap-3 max-w-[380px] w-full pointer-events-none">
      {alerts.map((alert) => (
        <div
          key={alert.id}
          className="pointer-events-auto bg-[#1E2028] text-white rounded-[12px] p-4 shadow-[0_10px_30px_rgba(0,0,0,0.3)] border border-[#2C2D35] flex items-start gap-3.5 animate-slideIn transition-all"
        >
          <div className="w-9 h-9 rounded-[8px] bg-[#1565F0] text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
            {alert.category === 'verification' ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-2">
              <span className="font-semibold text-[13px] text-white truncate">{alert.title}</span>
              <span className="text-[10px] text-[#667085] shrink-0 font-mono">{alert.timestamp}</span>
            </div>
            <p className="text-[12px] text-[#D1D5DB] mt-1 leading-relaxed">
              {alert.message}
            </p>
            <div className="mt-2 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[11px] text-[#667085]">
              <span className="inline-flex items-center gap-1 text-[#2ED88A]">
                <Clock className="w-3 h-3" /> Persistent (Auto-expires in &gt;60s)
              </span>
            </div>
          </div>

          <button
            onClick={() => dismissAlert(alert.id)}
            className="p-1 text-[#667085] hover:text-white rounded-[6px] hover:bg-[#2C2D35] transition-colors shrink-0"
            title="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </aside>
  );
};
