import React from 'react';
import { BookingEvent } from '../../types';
import { StatusBadge } from '../feedback/StatusBadge';
import { Clock } from 'lucide-react';

interface TimelineProps {
  events: BookingEvent[];
  emptyMessage?: string;
}

export const Timeline: React.FC<TimelineProps> = ({
  events,
  emptyMessage = 'No timeline events recorded.',
}) => {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-6 text-center text-[#596273]">
        <Clock className="w-8 h-8 text-[#667085] stroke-[1.5] mb-2" />
        <p className="text-[13px]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-[2px] before:bg-[#ECEEF3]">
      {events.map((event, idx) => (
        <div key={event.id || idx} className="relative group">
          {/* Timeline Dot */}
          <div className="absolute -left-6 top-1 w-4 h-4 rounded-full bg-white border-2 border-[#1565F0] ring-4 ring-[#E9EFFC]" />

          <div className="bg-white border border-[#ECEEF3] rounded-[10px] p-3.5 hover:border-[#D1D5DB] transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-[13px] font-semibold text-[#111827]">{event.action}</span>
              <span className="text-[11px] text-[#596273] tabular-nums">{event.timestamp}</span>
            </div>

            <div className="flex items-center gap-2 text-[12px] text-[#4B5563] mb-2">
              <span className="font-medium text-[#111827]">{event.actor}</span>
              <span className="text-[#667085]">·</span>
              <span className="text-[#596273]">{event.actorRole}</span>
            </div>

            {event.previousState && event.nextState && (
              <div className="flex items-center gap-2 text-[12px] my-1">
                <StatusBadge kind="general" value={event.previousState} />
                <span className="text-[#667085]">→</span>
                <StatusBadge kind="general" value={event.nextState} />
              </div>
            )}

            {event.details && (
              <p className="text-[12px] text-[#596273] mt-1 leading-relaxed">{event.details}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
