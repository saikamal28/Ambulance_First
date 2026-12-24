import { PaymentsPanel } from '../../../components/booking/PaymentsPanel';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  ClipboardCheck,
  Send,
  ChevronDown,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  ShieldAlert,
  FileText,
  Clock,
  RefreshCw,
  Plus,
  CheckCircle2,
  RotateCcw,
  Archive,
  CheckCircle,
  Truck,
  HeartHandshake,
  Activity,
  CheckSquare,
  Undo2,
  ShieldCheck,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { CustomerCareBooking, CallLog, LifecycleEvent, Quote, BookingStatus } from '../domain/types';
import { STATUS_CONFIG, getStatusMeta } from '../domain/statusMapping';
import { StatusBadge } from '../../../components/booking/StatusBadge';
import { LifecycleTimeline } from '../../../components/booking/LifecycleTimeline';
import { EscalationDialog } from '../../../components/booking/EscalationDialog';
import { CancelResolveDialog } from '../../../components/booking/CancelResolveDialog';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { currentStaffName } from '../../../shared/opsServer';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

type EditableBookingStatus = Exclude<BookingStatus, 'VERIFIED'>;

function isEditableBookingStatus(status: string): status is EditableBookingStatus {
  return Object.hasOwn(STATUS_CONFIG, status);
}

export const BookingDetailsPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const fromDone = Boolean((location.state as any)?.fromDone);

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [timelineEvents, setTimelineEvents] = useState<LifecycleEvent[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [duplicateBooking, setDuplicateBooking] = useState<CustomerCareBooking | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [reminderToast, setReminderToast] = useState<string | null>(null);
  const [isStatusUpdating, setIsStatusUpdating] = useState(false);
  const [statusUpdateError, setStatusUpdateError] = useState<string | null>(null);

  // Collapsible sections
  const [isPatientOpen, setIsPatientOpen] = useState(true);
  const [isRouteOpen, setIsRouteOpen] = useState(true);
  const [isAllocationOpen, setIsAllocationOpen] = useState(true);
  const [isCareOpen, setIsCareOpen] = useState(true);
  const [isCallHistoryOpen, setIsCallHistoryOpen] = useState(true);
  const [isQuotesOpen, setIsQuotesOpen] = useState(true);
  const [isTimelineOpen, setIsTimelineOpen] = useState(true);

  // Modals
  const [isEscalateOpen, setIsEscalateOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returning, setReturning] = useState(false);

  const loadBooking = async (quiet = false) => {
    if (!bookingId) return;
    if (!quiet) setIsLoading(true);
    setError(null);

    try {
      const data = await customerCareApi.getBookingDetails(bookingId);
      setBooking(data);

      const [calls, hist, qList, dup] = await Promise.all([
        customerCareApi.getCallLogs(data.id),
        customerCareApi.getBookingHistory(data.id),
        customerCareApi.getQuotes(data.id),
        customerCareApi.checkDuplicateBooking(data.caller.phone, data.route.pickupAddress),
      ]);

      setCallLogs(calls);
      setTimelineEvents(hist);
      setQuotes(qList);
      if (dup && dup.id !== data.id) {
        setDuplicateBooking(dup);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load booking details.');
    } finally {
      setIsLoading(false);
    }
  };

  useLiveRefresh(() => loadBooking(true)); // a change elsewhere shows here without the loading screen
  useEffect(() => {
    loadBooking();
  }, [bookingId]);

  const copyReference = () => {
    if (booking?.reference) {
      navigator.clipboard.writeText(booking.reference);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    }
  };

  const handleSendReminder = async (quoteId: string) => {
    try {
      await customerCareApi.sendQuoteReminder(quoteId, currentStaffName());
      setReminderToast('Reminder sent to the customer in the Customer app.');
      setTimeout(() => setReminderToast(null), 3000);
      loadBooking();
    } catch (err: any) {
      setError(err.message || 'Failed to send reminder');
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!booking || !isEditableBookingStatus(status) || status === booking.status) return;

    setIsStatusUpdating(true);
    setStatusUpdateError(null);
    try {
      const updatedBooking = await customerCareApi.updateBookingStatus(
        booking.id,
        status,
        currentStaffName()
      );
      setBooking(updatedBooking);
      setTimelineEvents(await customerCareApi.getBookingHistory(updatedBooking.id));
    } catch (err) {
      setStatusUpdateError(err instanceof Error ? err.message : 'Failed to update booking status.');
    } finally {
      setIsStatusUpdating(false);
    }
  };

  const renderVerificationText = (status: string | boolean | undefined) => {
    if (status === true || status === 'CONFIRMED' || status === 'Secured' || status === 'Approved') {
      return <span className="text-emerald-700 dark:text-emerald-400 font-medium">· Confirmed</span>;
    }
    if (status === 'NOT_APPLICABLE' || status === 'Not Required') {
      return <span className="text-slate-500 dark:text-slate-400 font-normal">· Not applicable</span>;
    }
    if (status === 'PENDING' || status === 'In Process') {
      return <span className="text-amber-600 dark:text-amber-400 font-medium">· Pending</span>;
    }
    return <span className="text-slate-500 font-normal">· Unconfirmed</span>;
  };

  const isDoneBooking =
    booking?.status === 'COMPLETED' ||
    booking?.status === 'CANCELLED' ||
    booking?.status === 'CUSTOMER_REJECTED' ||
    booking?.status === 'EXPIRED';

  const isCareBooking =
    booking?.serviceType === 'HOME_SERVICE' ||
    booking?.serviceType === 'REHABILITATION' ||
    Boolean(booking?.careRequest);
  const statusOptions = Object.entries(STATUS_CONFIG).filter(([status]) =>
    isCareBooking
      ? status.startsWith('CARE_') ||
        ['NEW', 'CUSTOMER_CARE_CONTACT_PENDING', 'CUSTOMER_CARE_CONTACTED', 'VERIFICATION_PENDING', 'CANCELLED', 'ESCALATED'].includes(status)
      : !status.startsWith('CARE_')
  );

  // Format timing cleanly without Invalid Date
  const formatTimingIntent = () => {
    if (!booking) return '';
    if (booking.timing.isImmediate) {
      return 'Immediate emergency dispatch';
    }
    const timeStr = booking.timing.scheduledTime || booking.timing.requestedAt;
    if (timeStr) {
      const parsed = new Date(timeStr);
      if (!isNaN(parsed.getTime())) {
        return `Scheduled for ${parsed.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
      }
    }
    return 'Scheduled transport';
  };

  // Determine active step index (1-based: 1=Call, 2=Verify, 3=Quote, 4=Send, 5=Customer reply)
  const getActiveStep = () => {
    if (!booking) return 1;
    switch (booking.status) {
      case 'NEW':
      case 'CUSTOMER_CARE_CONTACT_PENDING':
        return 1;
      case 'CUSTOMER_CARE_CONTACTED':
      case 'VERIFICATION_PENDING':
        return 2;
      case 'READY_FOR_QUOTE':
      case 'VERIFIED':
        return 3;
      case 'QUOTE_DRAFT':
        return 4;
      case 'QUOTE_SENT':
      case 'CUSTOMER_ACCEPTED':
        return 5;
      default:
        return 1;
    }
  };

  const activeStep = getActiveStep();

  // Primary action button depending on status in single-owner workflow
  const renderPrimaryAction = () => {
    if (!booking) return null;

    if (booking.status === 'COMPLETED') {
      const qId = quotes[0]?.id || booking.quoteSummary?.activeQuoteId;
      return (
        <div className="flex items-center gap-2">
          {qId && (
            <button
              onClick={() => navigate(`/ops/quotes/${qId}`)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 rounded-xl transition-colors cursor-pointer border border-teal-200 dark:border-teal-800 whitespace-nowrap shadow-2xs"
            >
              <FileText size={14} className="text-teal-600" />
              <span>View Quotation</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 size={14} className="text-emerald-600" />
            <span>Trip Completed & Closed</span>
          </span>
        </div>
      );
    }

    if (booking.status === 'CANCELLED') {
      return (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <XCircle size={14} className="text-slate-500" />
            <span>Cancelled & Closed</span>
          </span>
        </div>
      );
    }

    if (booking.status === 'CUSTOMER_REJECTED' || booking.status === 'EXPIRED') {
      return (
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 rounded-xl transition-colors cursor-pointer border border-teal-200 dark:border-teal-800 whitespace-nowrap"
          >
            <RotateCcw size={14} />
            <span>Revise quote</span>
          </button>
        </div>
      );
    }

    if (booking.status === 'NEW' || booking.status === 'CUSTOMER_CARE_CONTACT_PENDING') {
      return (
        <button
          onClick={() => navigate(`/ops/bookings/${booking.id}/verify`)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs whitespace-nowrap"
        >
          <Phone size={15} />
          <span>Call now</span>
        </button>
      );
    }

    if (booking.status === 'CUSTOMER_CARE_CONTACTED' || booking.status === 'VERIFICATION_PENDING') {
      return (
        <button
          onClick={() => navigate(`/ops/bookings/${booking.id}/verify`)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs whitespace-nowrap"
        >
          <ClipboardCheck size={15} />
          <span>Continue verification</span>
        </button>
      );
    }

    if (booking.status === 'READY_FOR_QUOTE' || booking.status === 'VERIFIED') {
      return (
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/ops/bookings/${booking.id}/review`)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-xl transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
          >
            <CheckSquare size={14} className="text-teal-600" />
            <span>Review Checklist</span>
          </button>
          <button
            onClick={() => setShowReturnModal(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 rounded-xl transition-colors cursor-pointer border border-amber-200 dark:border-amber-800"
          >
            <Undo2 size={14} />
            <span>Return to Verification</span>
          </button>
          <button
            onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs whitespace-nowrap"
          >
            <FileText size={14} />
            <span>Prepare quote</span>
          </button>
        </div>
      );
    }

    if (booking.status === 'QUOTE_DRAFT') {
      return (
        <button
          onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs whitespace-nowrap"
        >
          <Send size={15} />
          <span>Review & Send quote</span>
        </button>
      );
    }

    if (booking.status === 'QUOTE_SENT') {
      return (
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 rounded-xl transition-colors cursor-pointer border border-teal-200 dark:border-teal-800 whitespace-nowrap"
          >
            <Clock size={14} />
            <span>View / Revise quote</span>
          </button>
        </div>
      );
    }

    if (booking.status === 'CUSTOMER_ACCEPTED' || booking.status === 'ALLOCATED') {
      return (
        <div className="flex items-center gap-2">
          {booking.allocation ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate(`/ops/bookings/${booking.id}/telemetry`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 rounded-xl cursor-pointer"
              >
                <Activity size={14} className="text-teal-600" />
                <span>Live Telemetry</span>
              </button>
              <button
                onClick={() => navigate(`/ops/bookings/${booking.id}/readiness`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-xl cursor-pointer"
              >
                <CheckSquare size={14} />
                <span>Readiness Check</span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => navigate(`/ops/bookings/${booking.id}/allocation`)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs cursor-pointer"
            >
              <Truck size={15} />
              <span>Allocate Ambulance Fleet</span>
            </button>
          )}
        </div>
      );
    }

    return null;
  };

  if (isLoading && !booking) {
    return <LoadingState message="Loading booking details..." rows={6} />;
  }

  if (error || !booking) {
    return <ErrorState message={error || 'Booking not found'} onRetry={() => loadBooking()} />;
  }

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-12">
      {/* Back button */}
      <div>
        <button
          onClick={() => {
            if (fromDone || isDoneBooking) {
              navigate('/ops/resolved');
            } else {
              navigate('/ops/requests');
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer transition-colors"
        >
          <ArrowLeft size={13} />
          <span>{fromDone || isDoneBooking ? 'Back to Done' : 'Back to requests'}</span>
        </button>
      </div>

      {/* Reminder notification toast */}
      {reminderToast && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-medium flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-600" />
          <span>{reminderToast}</span>
        </div>
      )}

      {/* Duplicate alert if found */}
      {duplicateBooking && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} className="text-amber-600 shrink-0" />
            <span>Possible duplicate request detected. Follow the approved verification process; details of other customer records are not shown here.</span>
          </div>
        </div>
      )}

      {/* CONDITIONAL TOP LIFECYCLE / AUDIT BANNER */}
      {booking.status === 'COMPLETED' ? (
        /* Dedicated Completed Trip Banner & 6-Stage Completed Trail */
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg">
                    Trip Completed & Delivered Successfully
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                    Archived Record
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Patient safely delivered to {booking.route.destinationHospital}. All verification, quotation, and medical transport fulfilled and closed.
                </p>
              </div>
            </div>

            {(booking.completionDetails?.billedAmount || booking.quoteSummary?.total) && (
              <div className="sm:text-right shrink-0 bg-white dark:bg-slate-900 px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 shadow-2xs">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider block font-semibold">Total Billed</span>
                <span className="text-base font-bold text-slate-900 dark:text-white">
                  ₹{(booking.completionDetails?.billedAmount || booking.quoteSummary?.total || 0).toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>

          {/* 6-Stage Completed Progress Trail - ALL CHECKED GREEN */}
          <div className="pt-3 border-t border-emerald-200/70 dark:border-emerald-800/60">
            <div className="flex items-center justify-between max-w-4xl mx-auto relative overflow-x-auto py-1">
              {[
                { label: 'Called', desc: 'Patient contacted' },
                { label: 'Verified', desc: 'Clinical & route confirmed' },
                { label: 'Quoted', desc: 'Tariff calculated' },
                { label: 'Sent', desc: 'Shared with customer' },
                { label: 'Accepted', desc: 'Confirmed by requester' },
                { label: 'Delivered', desc: 'Hospital handover done' },
              ].map((step) => (
                <div key={step.label} className="flex-1 flex flex-col items-center text-center min-w-[70px]">
                  <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                    <Check size={14} />
                  </div>
                  <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300 mt-1">
                    {step.label}
                  </span>
                  <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 hidden sm:block">
                    {step.desc}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Key fulfillment metadata cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-emerald-200/70 dark:border-emerald-800/60 text-xs">
            <div className="bg-white/90 dark:bg-slate-900/90 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900 shadow-2xs">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Fulfilled At</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
                {booking.completionDetails?.completedAt
                  ? new Date(booking.completionDetails.completedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
                  : 'Completed'}
              </span>
              {booking.completionDetails?.durationMinutes && (
                <span className="text-[11px] text-slate-500">Trip duration: {booking.completionDetails.durationMinutes} mins</span>
              )}
            </div>

            <div className="bg-white/90 dark:bg-slate-900/90 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900 shadow-2xs">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Vehicle & Crew</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5 block">
                {booking.completionDetails?.ambulanceNumber || `${booking.serviceType} Ambulance`}
              </span>
              <span className="text-[11px] text-slate-500 truncate block">
                {booking.completionDetails?.crewName || 'Crew not recorded'}
              </span>
            </div>

            <div className="bg-white/90 dark:bg-slate-900/90 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900 shadow-2xs">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">Settlement & Handover</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                {booking.completionDetails?.paymentStatus || 'Not recorded'}
              </span>
              {booking.completionDetails?.destinationHandoverNotes && (
                <span className="text-[11px] text-slate-500 line-clamp-1 block" title={booking.completionDetails.destinationHandoverNotes}>
                  {booking.completionDetails.destinationHandoverNotes}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : booking.status === 'CANCELLED' ? (
        /* Cancelled Banner */
        <div className="bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-2xs space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-500 text-white flex items-center justify-center shrink-0">
              <XCircle size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-slate-900 dark:text-white text-base">
                  Booking Cancelled & Closed
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                  Cancelled
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Reason: <span className="font-semibold text-slate-800 dark:text-slate-200">{booking.cancellationReason || 'No reason recorded'}</span>
              </p>
            </div>
          </div>
        </div>
      ) : booking.status === 'CUSTOMER_REJECTED' ? (
        /* Customer Rejected Banner */
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-slate-900 dark:text-white text-base">
                    Quotation Declined by Customer
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                    Declined
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Customer opted not to proceed with the provided quotation.
                  {booking.customerRejectionReason && ` Reason: ${booking.customerRejectionReason}`}
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate(`/staff/customer-care/bookings/${booking.id}/quote/new`)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shadow-xs whitespace-nowrap"
            >
              <RotateCcw size={14} />
              <span>Revise quote</span>
            </button>
          </div>
        </div>
      ) : booking.status === 'EXPIRED' ? (
        /* Expired Banner */
        <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-500 text-white flex items-center justify-center shrink-0">
                <Clock size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-slate-900 dark:text-white text-base">
                    Quotation Expired
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    Expired
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  The quotation validity window elapsed without customer acceptance.
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate(`/staff/customer-care/bookings/${booking.id}/quote/new`)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shadow-xs whitespace-nowrap"
            >
              <RotateCcw size={14} />
              <span>Revise & resend quote</span>
            </button>
          </div>
        </div>
      ) : (
        /* Standard 5-Step Horizontal Progress Tracker for Active In-Flight Requests */
        <div className="bg-surface text-fg rounded-xl border border-line p-4 shadow-sm">
          <div className="flex items-center justify-between max-w-3xl mx-auto relative">
            {[
              { step: 1, label: 'Call', desc: 'Contact patient' },
              { step: 2, label: 'Verify', desc: 'Clinical & route' },
              { step: 3, label: 'Quote', desc: 'Calculate tariff' },
              { step: 4, label: 'Send', desc: 'Dispatch quote' },
              { step: 5, label: 'Customer reply', desc: 'Decision / Dispatch' },
            ].map((item) => {
              const isCompleted = activeStep > item.step || booking.status === 'CUSTOMER_ACCEPTED';
              const isCurrent = activeStep === item.step;
              return (
                <div key={item.step} className="flex-1 flex flex-col items-center text-center relative z-10">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-teal-600 text-white ring-4 ring-teal-100 dark:ring-teal-950/60'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isCompleted ? <Check size={14} /> : item.step}
                  </div>
                  <span
                    className={`text-xs font-semibold mt-1.5 ${
                      isCurrent
                        ? 'text-teal-700 dark:text-teal-400 font-bold'
                        : isCompleted
                        ? 'text-slate-800 dark:text-slate-200'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:block">
                    {item.desc}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Header Card */}
      <div className="bg-surface text-fg rounded-xl border border-line p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {booking.patient.name}, {booking.patient.age}y
            </h1>
            <StatusBadge status={booking.status} size="md" />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-medium">{booking.reference}</span>
            <button
              onClick={copyReference}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Copy reference"
            >
              {copiedRef ? <Check size={12} className="text-teal-600" /> : <Copy size={12} />}
            </button>
            <span>·</span>
            <span>{booking.serviceType === 'HOME_SERVICE' ? 'Home Care' : booking.serviceType === 'REHABILITATION' ? 'Rehabilitation' : 'Transport'}</span>
            {booking.serviceType !== 'HOME_SERVICE' && booking.serviceType !== 'REHABILITATION' && (
              <>
                <span>·</span>
                <span>Requested capability: {booking.allocation?.tier || (booking.serviceType === 'BLS' || booking.serviceType === 'ALS' ? booking.serviceType : booking.serviceType === 'PEDIATRIC' ? 'Pediatric transport' : booking.serviceType === 'MORTUARY' ? 'Mortuary transfer' : 'Patient transport')}</span>
              </>
            )}
            <span>·</span>
            <span className="tabular-nums">
              Submitted {new Date(booking.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 self-start sm:self-auto">
          <div className="relative">
            <label htmlFor="booking-status" className="sr-only">Update booking status</label>
            <select
              id="booking-status"
              value={booking.status === 'VERIFIED' ? 'READY_FOR_QUOTE' : booking.status}
              onChange={(event) => handleStatusChange(event.target.value)}
              disabled={isStatusUpdating}
              aria-label="Update booking status"
              className="max-w-[190px] appearance-none rounded-xl border border-line bg-surface py-2 pl-3 pr-8 text-xs font-semibold text-fg outline-none transition-colors hover:border-teal-500 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 disabled:cursor-wait disabled:opacity-60"
            >
              {statusOptions.map(([status]) => (
                <option key={status} value={status}>
                  {getStatusMeta(status).label}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-muted" />
          </div>
          {renderPrimaryAction()}

          {!isDoneBooking && (
            <>
              <button
                onClick={() => setIsEscalateOpen(true)}
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-600 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Escalate case"
              >
                <AlertTriangle size={16} />
              </button>

              <button
                onClick={() => setIsCancelOpen(true)}
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Cancel booking"
              >
                <XCircle size={16} />
              </button>
            </>
          )}
          {statusUpdateError && (
            <span role="alert" className="basis-full text-right text-xs text-red-600 dark:text-red-400">
              {statusUpdateError}
            </span>
          )}
        </div>
      </div>

      {/* Independent workflow stages: quote, allocation and trip are not interchangeable statuses. */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3" aria-label="Workflow stage statuses">
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wide text-fg-muted font-semibold">Quote status</p>
          <p className="mt-1 text-xs font-bold text-fg">{booking.quoteSummary?.status || 'Not created'}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wide text-fg-muted font-semibold">Allocation status</p>
          <p className="mt-1 text-xs font-bold text-fg">{booking.allocation?.status || 'Not allocated'}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wide text-fg-muted font-semibold">Trip status</p>
          <p className="mt-1 text-xs font-bold text-fg">{['DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION', 'COMPLETED'].includes(booking.status) ? booking.status.replace(/_/g, ' ') : 'Not started'}</p>
        </div>
      </section>

      <PaymentsPanel bookingId={booking.id} />

      {/* 5 Collapsible Sections */}
      <div className="space-y-4">
        {/* Section 1: Patient & need */}
        <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
          <button
            onClick={() => setIsPatientOpen(!isPatientOpen)}
            className="w-full px-6 py-4 flex items-center justify-between text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer hover:bg-slate-50/50"
          >
            <span>1. Patient & need</span>
            <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isPatientOpen ? 'rotate-180' : ''}`} />
          </button>

          {isPatientOpen && (
            <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm space-y-4">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Reason for transport</span>
                <p className="text-slate-800 dark:text-slate-200 font-medium">
                  {booking.patient.conditionSummary}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Consciousness</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.patient.consciousState}
                  </span>
                  {renderVerificationText(booking.verification.patientCondition)}
                </div>

                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Mobility</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.patient.mobilityStatus}
                  </span>
                </div>

                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Oxygen therapy</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.requirements.oxygenRequired ? (booking.requirements.oxygenLpm ? `${booking.requirements.oxygenLpm} LPM` : 'Yes, flow not recorded') : 'None required'}
                  </span>
                  {renderVerificationText(booking.verification.oxygenTherapy)}
                </div>

                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">ICU Ventilator</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.requirements.ventilatorRequired ? 'Required' : 'Not required'}
                  </span>
                  {renderVerificationText(booking.verification.ventilatorReadiness)}
                </div>

                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Doctor on board</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.requirements.doctorRequired ? 'Required' : 'Not required'}
                  </span>
                  {renderVerificationText(booking.verification.doctorRequirement)}
                </div>

                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Receiving hospital bed</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.requirements.receivingBedStatus}
                  </span>
                  {renderVerificationText(booking.verification.receivingBedSecured)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Route & time */}
        <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
          <button
            onClick={() => setIsRouteOpen(!isRouteOpen)}
            className="w-full px-6 py-4 flex items-center justify-between text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer hover:bg-slate-50/50"
          >
            <span>2. Route & time</span>
            <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isRouteOpen ? 'rotate-180' : ''}`} />
          </button>

          {isRouteOpen && (
            <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Pickup location</span>
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {booking.route.pickupAddress}
                  </p>
                  {booking.route.pickupLandmark && (
                    <p className="text-xs text-slate-500">Landmark: {booking.route.pickupLandmark}</p>
                  )}
                  <p className="text-xs text-slate-500">{booking.route.pickupCity}</p>
                </div>

                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Destination hospital</span>
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {booking.route.destinationHospital}
                  </p>
                  <p className="text-xs text-slate-500">{booking.route.destinationCity} · {booking.route.distanceKm} km</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Timing intent</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {formatTimingIntent()}
                  </span>
                  {renderVerificationText(booking.verification.timingConfirmed)}
                </div>

                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Requester contact</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking.caller.name} ({booking.caller.relationship}) · {booking.caller.phone}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Fleet Allocation & Ambulance Readiness */}
        {booking.serviceType !== 'HOME_SERVICE' && booking.serviceType !== 'REHABILITATION' && (
          <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
            <div className="w-full px-6 py-4 flex items-center justify-between">
              <button
                onClick={() => setIsAllocationOpen(!isAllocationOpen)}
                className="flex items-center gap-2 text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer"
              >
                <Truck size={18} className="text-indigo-600" />
                <span>3. Fleet Allocation & Crew</span>
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {booking.allocation ? `(${booking.allocation.vehicleNumber})` : '(Unassigned)'}
                </span>
                <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isAllocationOpen ? 'rotate-180' : ''}`} />
              </button>

              <div className="flex items-center gap-2">
                {booking.allocation ? (
                  <>
                    <button
                      onClick={() => navigate(`/ops/bookings/${booking.id}/telemetry`)}
                      className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Activity size={12} className="text-teal-600" />
                      <span>Telemetry</span>
                    </button>
                    <button
                      onClick={() => navigate(`/ops/bookings/${booking.id}/readiness`)}
                      className="px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <CheckSquare size={12} />
                      <span>Readiness</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => navigate(`/ops/bookings/${booking.id}/allocation`)}
                    className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Truck size={13} />
                    <span>Open Allocation Workspace</span>
                  </button>
                )}
              </div>
            </div>

            {isAllocationOpen && (
              <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm space-y-4">
                {booking.allocation ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Assigned Vehicle</span>
                      <p className="font-bold text-slate-900 dark:text-white font-mono text-sm">
                        {booking.allocation.vehicleNumber}
                      </p>
                      <p className="text-slate-500">{booking.allocation.tier} Ambulance</p>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Driver & Contact</span>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {booking.allocation.driverName}
                      </p>
                      <p className="text-slate-500">{booking.allocation.driverPhone}</p>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Medical Crew</span>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {booking.allocation.paramedicName || 'No paramedic recorded'}
                      </p>
                      <p className="text-slate-500">
                        {booking.requirements.doctorRequired ? 'Doctor requested on this booking' : 'No doctor requested'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl text-center space-y-2">
                    <p className="text-xs text-slate-500">
                      No ambulance fleet assigned yet. Operations owns vehicle dispatch and driver handoff.
                    </p>
                    <button
                      onClick={() => navigate(`/ops/bookings/${booking.id}/allocation`)}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Truck size={14} />
                      <span>Launch Allocation Workspace</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Section 4: Home Care & Rehab details (view only) */}
        {(booking.serviceType === 'HOME_SERVICE' || booking.serviceType === 'REHABILITATION') && (
          <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
            <div className="w-full px-6 py-4 flex items-center justify-between">
              <button
                onClick={() => setIsCareOpen(!isCareOpen)}
                className="flex items-center gap-2 text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer"
              >
                <HeartHandshake size={18} className="text-teal-600" />
                <span>4. Home Care & Rehab details (view only)</span>
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  ({booking.serviceType === 'HOME_SERVICE' ? 'Home Care' : 'Rehabilitation'})
                </span>
                <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isCareOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {isCareOpen && (
              <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  {/* Real Consent Status */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Customer Consent</span>
                    {booking.careRequest?.consent?.hasExplicitConsent ? (
                      <>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            Recorded & Verified
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Explicit customer consent on file</p>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className="w-2 h-2 rounded-full bg-amber-500" />
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            Consent not recorded yet
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-600 dark:text-amber-400">Consent pending from customer</p>
                      </>
                    )}
                  </div>

                  {/* Provider Name */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Assigned Provider</span>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {booking.careRequest?.clinicianName
                        ? `${booking.careRequest.clinicianName} · ${booking.careRequest.selectedProviderName ?? ''}`
                        : booking.careRequest?.selectedProviderName || 'Not assigned yet'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {booking.careRequest?.selectedProviderName
                        ? 'Provider-direct booking; shown here for Operations oversight'
                        : 'Provider matching is handled directly by the Provider workflow'}
                    </p>
                  </div>

                  {/* Visit Date & Slot */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">Visit Date & Slot</span>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {booking.careRequest?.visitDate
                        ? `${booking.careRequest.visitDate} · ${booking.careRequest.visitSlot || 'Slot TBD'}`
                        : 'Not scheduled yet'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {booking.route.pickupCity} · {booking.careRequest?.preferredSpecialty || 'Care consultation'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => navigate(`/ops/care/bookings/${booking.id}`)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl cursor-pointer transition-colors shadow-2xs inline-flex items-center gap-1.5"
                  >
                    <HeartHandshake size={14} />
                    <span>Open full care details</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Section 5: Call history */}
        <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
          <button
            onClick={() => setIsCallHistoryOpen(!isCallHistoryOpen)}
            className="w-full px-6 py-4 flex items-center justify-between text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer hover:bg-slate-50/50"
          >
            <div className="flex items-center gap-2">
              <span>5. Call history</span>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({callLogs.length} attempts)</span>
            </div>
            <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isCallHistoryOpen ? 'rotate-180' : ''}`} />
          </button>

          {isCallHistoryOpen && (
            <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm space-y-3">
              {callLogs.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 py-3">No calls logged yet.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {callLogs.map((c) => (
                    <div key={c.id} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {c.agentName} · {c.outcome.replace(/_/g, ' ')} ({c.durationSeconds}s)
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      {c.notes && <p className="text-slate-500">{c.notes}</p>}
                    </div>
                  ))}
                </div>
              )}

              {!isDoneBooking ? (
                <button
                  onClick={() => navigate(`/ops/bookings/${booking.id}/verify`)}
                  className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
                >
                  + Log a new call
                </button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                  Call logging closed · Request has been finalized.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Section 6: Quotes */}
        <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
          <div className="w-full px-6 py-4 flex items-center justify-between">
            <button
              onClick={() => setIsQuotesOpen(!isQuotesOpen)}
              className="flex items-center gap-2 text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer"
            >
              <span>6. Quotes</span>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({quotes.length} versions)</span>
              <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isQuotesOpen ? 'rotate-180' : ''}`} />
            </button>

            {!isDoneBooking ? (
              <button
                onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
                className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={13} />
                <span>{quotes.length > 0 ? 'Revise quote' : 'Prepare quote'}</span>
              </button>
            ) : (booking.status === 'CUSTOMER_REJECTED' || booking.status === 'EXPIRED') ? (
              <button
                onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
                className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Revise & resend</span>
              </button>
            ) : isDoneBooking && quotes.length > 0 ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigate(`/ops/quotes/${quotes[0].id}`)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 cursor-pointer"
                >
                  <FileText size={12} /> View Official Quote
                </button>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  <Check size={12} /> Accepted & Fulfilled
                </span>
              </div>
            ) : booking.status === 'COMPLETED' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 rounded-lg border border-emerald-200 dark:border-emerald-800">
                <Check size={12} /> Accepted & Fulfilled
              </span>
            ) : null}
          </div>

          {isQuotesOpen && (
            <div className="px-6 pb-6 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs space-y-3">
              {quotes.length === 0 ? (
                <div className="text-slate-500 dark:text-slate-400 py-3 text-center">
                  No quotes generated yet for this booking. Click "Prepare quote" above once verification is complete.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {quotes.map((q) => {
                    const isExp = new Date(q.expiresAt).getTime() < Date.now();
                    return (
                      <div key={q.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-teal-700 dark:text-teal-400 text-xs">
                              {q.quoteReference || q.bookingReference} (v{q.version})
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                q.status === 'SENT'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : q.status === 'ACCEPTED'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : q.status === 'SUPERSEDED'
                                  ? 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {q.status}
                            </span>
                            {q.decision && (
                              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                Decision: {q.decision}
                              </span>
                            )}
                          </div>

                          <div className="text-slate-500 space-x-2">
                            <span>Total: <strong className="text-slate-900 dark:text-white font-mono">₹{q.total.toLocaleString('en-IN')}</strong></span>
                            <span>·</span>
                            <span>Sent: {q.sentAt ? new Date(q.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Draft'}</span>
                            <span>·</span>
                            <span className={isExp ? 'text-red-600 font-semibold' : ''}>
                              Expires: {new Date(q.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          {q.changesFromPreviousVersion && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                              Revision note: {q.changesFromPreviousVersion}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-auto">
                          {q.status === 'SENT' && (
                            <button
                              onClick={() => handleSendReminder(q.id)}
                              className="px-2.5 py-1 text-slate-600 hover:text-teal-700 dark:text-slate-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-lg text-xs font-medium cursor-pointer"
                            >
                              Send reminder
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/ops/quotes/${q.id}`)}
                            className="px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
                          >
                            View details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 7: Timeline */}
        <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
          <button
            onClick={() => setIsTimelineOpen(!isTimelineOpen)}
            className="w-full px-6 py-4 flex items-center justify-between text-left font-bold text-base text-slate-900 dark:text-white cursor-pointer hover:bg-slate-50/50"
          >
            <div className="flex items-center gap-2">
              <span>7. Timeline</span>
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({timelineEvents.length} events)</span>
            </div>
            <ChevronDown size={18} className={`text-slate-500 dark:text-slate-400 transition-transform ${isTimelineOpen ? 'rotate-180' : ''}`} />
          </button>

          {isTimelineOpen && (
            <div className="px-6 pb-6 pt-2 border-t border-slate-100 dark:border-slate-800">
              <LifecycleTimeline events={timelineEvents} />
            </div>
          )}
        </div>
      </div>

      {/* Return to Verification Dialog (OPS-S16) */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-3 text-amber-600">
              <Undo2 size={24} />
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">
                Return to Verification
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              This will transition booking <strong className="font-mono text-slate-900 dark:text-white">{booking.reference}</strong> back to the verification queue. Any draft quotes will be retained. Please provide the operational rationale for the verification team.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reason for return *
              </label>
              <textarea
                rows={3}
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="E.g. Customer reported changes in patient mobility or ventilator requirement during follow-up call..."
                className="w-full text-xs p-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-900 focus:outline-teal-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => {
                  setShowReturnModal(false);
                  setReturnReason('');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={!returnReason.trim() || returning}
                onClick={async () => {
                  setReturning(true);
                  try {
                    await customerCareApi.returnToVerification(booking.id, returnReason, currentStaffName());
                    setShowReturnModal(false);
                    loadBooking();
                  } catch (err: any) {
                    setError(err.message || 'Failed to return to verification');
                  } finally {
                    setReturning(false);
                  }
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-xl cursor-pointer"
              >
                {returning ? 'Returning...' : 'Confirm Return'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Escalation Modal */}
      <EscalationDialog
        booking={booking}
        isOpen={isEscalateOpen}
        onClose={() => setIsEscalateOpen(false)}
        onConfirm={async (reason, severity) => {
          await customerCareApi.escalateBooking(booking.id, reason, severity, currentStaffName());
          loadBooking();
        }}
      />

      {/* Cancel Modal */}
      <CancelResolveDialog
        booking={booking}
        isOpen={isCancelOpen}
        onClose={() => setIsCancelOpen(false)}
        onConfirm={async (reason) => {
          await customerCareApi.cancelBooking(booking.id, reason, currentStaffName());
          loadBooking();
        }}
      />
    </div>
  );
};
