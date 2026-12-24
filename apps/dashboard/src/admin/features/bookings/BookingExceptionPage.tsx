import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, ShieldAlert, Send, ExternalLink, CheckCircle } from 'lucide-react';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { EscalateDialog } from '../../components/feedback/ConfirmDialog';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { Booking } from '../../types';
import { escalateToOperations } from '../../lib/escalate';
import { opsRecords, subscribeOpsRecords } from '../../../shared/opsRecords';
import type { UnifiedException } from '../../../features/customer-care/domain/types';

function sinceText(iso: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (!Number.isFinite(minutes)) return '-';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.floor(minutes / 1440)} days`;
}

export const BookingExceptionPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showEscalate, setShowEscalate] = useState(false);
  const { showToast } = usePrototype();
  const [, redraw] = useState(0);
  useEffect(() => subscribeOpsRecords(() => redraw((n) => n + 1)), []);

  useEffect(() => {
    if (bookingId) {
      mockApi.getBooking(bookingId).then((b) => {
        setBooking(b);
        setIsLoading(false);
      });
    }
  }, [bookingId]);

  if (!booking) {
    return (
      <div className="p-8 text-center text-[#596273]">
        {isLoading ? 'Loading exception record…' : 'This booking was not found.'}
      </div>
    );
  }

  // The newest problem recorded on this booking, open ones first.
  const exception = opsRecords<UnifiedException>('EXCEPTION')
    .map((r) => r.data)
    .filter((e) => e.bookingReference === booking.id)
    .sort((a, b) => Number(a.status === 'RESOLVED') - Number(b.status === 'RESOLVED') || b.createdAt.localeCompare(a.createdAt))[0];
  const isOpen = Boolean(exception && exception.status !== 'RESOLVED');

  const handleEscalate = async (role: string, note: string) => {
    await escalateToOperations(booking.id, role, note);
    showToast({
      type: 'success',
      title: 'Exception escalated',
      message: `Sent to ${role}. It is in the Operations exceptions queue.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to={`/admin/bookings/${booking.id}`}
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">
            Operational Exception Review: {booking.id}
          </h1>
          <p className="text-[13px] text-[#596273]">
            The problem recorded on this booking, and who has to act on it.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-6">
        <div className={`flex items-start gap-3 p-4 border rounded-[10px] ${isOpen ? 'bg-[#FEF2F2] border-[#FDE3E3]' : 'bg-[#F8FAFC] border-[#ECEEF3]'}`}>
          <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${isOpen ? 'text-[#B91C1C]' : 'text-[#596273]'}`} />
          <div>
            <h3 className={`text-[14px] font-semibold ${isOpen ? 'text-[#991B1B]' : 'text-[#111827]'}`}>
              {!exception ? 'No exception recorded on this booking' : `${isOpen ? 'Open' : 'Resolved'}: ${exception.reason}`}
            </h3>
            {exception && (
              <p className={`text-[13px] mt-1 ${isOpen ? 'text-[#B91C1C]' : 'text-[#596273]'}`}>
                {(exception.status === 'RESOLVED' && exception.resolutionNotes) || exception.evidenceSummary}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-[13px]">
          <div className="space-y-3">
            <h4 className="font-semibold text-[#111827] border-b border-[#ECEEF3] pb-2">
              Booking
            </h4>
            <div className="flex justify-between py-1 border-b border-[#ECEEF3]">
              <span className="text-[#596273]">Booking Status:</span>
              <StatusBadge kind="booking" value={booking.bookingStatusRaw ?? booking.bookingStatus} />
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF3]">
              <span className="text-[#596273]">Quotation Status:</span>
              <StatusBadge kind="quotation" value={booking.quotationStatus} />
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF3]">
              <span className="text-[#596273]">Service Type:</span>
              <span className="font-medium text-[#111827]">{booking.serviceCategory}</span>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-semibold text-[#111827] border-b border-[#ECEEF3] pb-2">
              Exception
            </h4>
            <div className="flex justify-between py-1 border-b border-[#ECEEF3]">
              <span className="text-[#596273]">Primary Owner:</span>
              <span className="font-medium text-[#111827]">{exception?.owner ?? '-'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF3]">
              <span className="text-[#596273]">Severity:</span>
              <span className="font-semibold text-[#B91C1C]">{exception?.severity ?? '-'}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#ECEEF3]">
              <span className="text-[#596273]">{isOpen ? 'Open for:' : 'Raised:'}</span>
              <span className="tabular-nums text-[#111827]">{exception ? (isOpen ? sinceText(exception.createdAt) : `${sinceText(exception.createdAt)} ago`) : '-'}</span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-[#ECEEF3] flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/admin/bookings/${booking.id}`}
            className="px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
          >
            Open Related Record
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setShowEscalate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium rounded-[8px] text-white bg-[#111318] hover:bg-[#23242B]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Escalate to Lead</span>
            </button>
          </div>
        </div>
      </div>

      <EscalateDialog
        isOpen={showEscalate}
        onClose={() => setShowEscalate(false)}
        bookingRef={booking.id}
        onEscalate={handleEscalate}
      />
    </div>
  );
};
