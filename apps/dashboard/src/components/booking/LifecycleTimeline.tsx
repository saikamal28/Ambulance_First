import React from 'react';
import { LifecycleEvent } from '../../features/customer-care/domain/types';
import { Clock, CheckCircle2, Phone, Send, AlertTriangle, User } from 'lucide-react';

interface LifecycleTimelineProps {
  events: LifecycleEvent[];
}

export const LifecycleTimeline: React.FC<LifecycleTimelineProps> = ({ events }) => {
  if (!events || events.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        No lifecycle events recorded yet.
      </div>
    );
  }

  const getEventIcon = (stage: string) => {
    const s = stage.toLowerCase();
    if (s.includes('submit') || s.includes('received')) return Clock;
    if (s.includes('call') || s.includes('contact')) return Phone;
    if (s.includes('verif')) return CheckCircle2;
    if (s.includes('handover') || s.includes('transfer')) return Send;
    if (s.includes('escalat')) return AlertTriangle;
    return User;
  };

  return (
    <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
      {events.map((ev) => {
        const IconComponent = getEventIcon(ev.stage);
        return (
          <div key={ev.id} className="relative group">
            {/* Timeline Icon Node */}
            <div className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border-2 border-teal-600 flex items-center justify-center text-teal-700 dark:text-teal-400">
              <IconComponent size={10} />
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {ev.stage}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
              <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                Actor: {ev.actor} ({ev.actorRole})
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                {ev.description}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
