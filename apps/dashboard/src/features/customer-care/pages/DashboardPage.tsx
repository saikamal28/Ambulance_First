import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Phone,
  ArrowRight,
  RefreshCw,
  Clock,
  Send,
  FileText,
  AlertCircle,
  Truck,
  HeartHandshake,
  BadgeAlert,
  Calculator,
  CheckCircle,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import {
  CustomerCareBooking,
  CustomerCareDashboardMetrics,
  Quote,
} from '../domain/types';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { useAuth } from '../../../app/auth/AuthContext';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [metrics, setMetrics] = useState<CustomerCareDashboardMetrics | null>(null);
  const [nextActionItem, setNextActionItem] = useState<{
    type: 'CALL' | 'VERIFY' | 'SEND_QUOTE' | 'FOLLOW_UP' | 'ALLOCATE';
    title: string;
    subtitle: string;
    badgeText: string;
    buttonLabel: string;
    icon: 'phone' | 'send' | 'file' | 'truck';
    action: () => void;
  } | null>(null);

  const [urgentCases, setUrgentCases] = useState<CustomerCareBooking[]>([]);
  const [totalUrgentCount, setTotalUrgentCount] = useState(0);
  const [expiringQuotes, setExpiringQuotes] = useState<
    Array<{ quote: Quote; booking: CustomerCareBooking; hoursLeft: number }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [elapsedMinutes, setElapsedMinutes] = useState(0);

  const loadData = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const [m, bRes, expQuotes] = await Promise.all([
        customerCareApi.getDashboard(),
        customerCareApi.getBookings({ pageSize: 50 }),
        customerCareApi.getExpiringQuotes(),
      ]);

      setMetrics(m);
      setExpiringQuotes(expQuotes.slice(0, 3));

      const allActive = bRes.bookings.filter(
        (b) => b.status !== 'CANCELLED' && b.status !== 'COMPLETED'
      );

      // Determine highest priority "Do this next" item
      const criticalWaitingCall = allActive.find(
        (b) =>
          (b.priority === 'CRITICAL' || b.flags.isUrgent) &&
          (b.status === 'CUSTOMER_CARE_CONTACT_PENDING' || b.status === 'NEW')
      );

      const allocationNeeded = allActive.find(
        (b) => b.status === 'CUSTOMER_ACCEPTED' && !b.allocation
      );

      const expiringItem = expQuotes[0];

      const readyForQuote = allActive.find(
        (b) => b.status === 'READY_FOR_QUOTE' || b.status === 'QUOTE_DRAFT'
      );

      const normalWaitingCall = allActive.find(
        (b) => b.status === 'CUSTOMER_CARE_CONTACT_PENDING' || b.status === 'NEW'
      );

      const verificationInProgress = allActive.find(
        (b) => b.status === 'CUSTOMER_CARE_CONTACTED' || b.status === 'VERIFICATION_PENDING'
      );

      if (criticalWaitingCall) {
        setNextActionItem({
          type: 'CALL',
          title: `${criticalWaitingCall.patient.name}, ${criticalWaitingCall.patient.age}y`,
          subtitle: criticalWaitingCall.patient.conditionSummary || 'Urgent ambulance request',
          badgeText: 'CRITICAL · CALL PATIENT IMMEDIATELY',
          buttonLabel: 'Call now',
          icon: 'phone',
          action: () => navigate(`/ops/bookings/${criticalWaitingCall.id}/verify`),
        });
      } else if (allocationNeeded) {
        setNextActionItem({
          type: 'ALLOCATE',
          title: `${allocationNeeded.patient.name} (${allocationNeeded.reference})`,
          subtitle: `Accepted quote · Vehicle allocation required for ${allocationNeeded.serviceType}`,
          badgeText: 'FLEET ALLOCATION REQUIRED',
          buttonLabel: 'Allocate ambulance',
          icon: 'truck',
          action: () => navigate(`/ops/bookings/${allocationNeeded.id}/allocation`),
        });
      } else if (expiringItem) {
        const eq = expiringItem.quote;
        setNextActionItem({
          type: 'FOLLOW_UP',
          title: `Follow up quote: ${eq.quoteReference || eq.bookingReference}`,
          subtitle: `Quote expires in ~${expiringItem.hoursLeft}h · Total ₹${eq.total.toLocaleString('en-IN')}`,
          badgeText: 'QUOTE EXPIRING SOON',
          buttonLabel: 'Follow up customer',
          icon: 'send',
          action: () => navigate(`/ops/bookings/${eq.bookingId}/quote/new`),
        });
      } else if (readyForQuote) {
        setNextActionItem({
          type: 'SEND_QUOTE',
          title: `${readyForQuote.patient.name} (${readyForQuote.reference})`,
          subtitle: `Verified details ready · ${readyForQuote.route.pickupCity} → ${readyForQuote.route.destinationCity}`,
          badgeText: 'PREPARE & SEND QUOTE',
          buttonLabel: 'Prepare quote',
          icon: 'file',
          action: () => navigate(`/ops/bookings/${readyForQuote.id}/quote/new`),
        });
      } else if (normalWaitingCall) {
        setNextActionItem({
          type: 'CALL',
          title: `${normalWaitingCall.patient.name}, ${normalWaitingCall.patient.age}y`,
          subtitle: normalWaitingCall.patient.conditionSummary || 'New incoming transport request',
          badgeText: 'DO THIS NEXT · CALL CUSTOMER',
          buttonLabel: 'Call now',
          icon: 'phone',
          action: () => navigate(`/ops/bookings/${normalWaitingCall.id}/verify`),
        });
      } else if (verificationInProgress) {
        setNextActionItem({
          type: 'VERIFY',
          title: `${verificationInProgress.patient.name} (${verificationInProgress.reference})`,
          subtitle: 'Verification checklist in progress',
          badgeText: 'CONTINUE VERIFICATION',
          buttonLabel: 'Continue verification',
          icon: 'file',
          action: () => navigate(`/ops/bookings/${verificationInProgress.id}/verify`),
        });
      } else {
        setNextActionItem(null);
      }

      // Urgent cases list (max 3)
      const allUrgent = allActive.filter(
        (b) => b.priority === 'CRITICAL' || b.flags.isUrgent
      );
      setTotalUrgentCount(allUrgent.length);
      setUrgentCases(allUrgent.slice(0, 3));

      setElapsedMinutes(0);
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard data.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useLiveRefresh(() => loadData());
  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      setElapsedMinutes((prev) => prev + 1);
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const getWaitTime = (createdAt: string) => {
    const diffMs = Date.now() - new Date(createdAt).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return '< 1 min';
    return `${mins} min`;
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const formattedDate = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  if (isLoading && !metrics) {
    return <LoadingState message="Loading dashboard..." rows={4} />;
  }

  if (error && !metrics) {
    return <ErrorState message={error} onRetry={() => loadData(true)} isRetrying={isRefreshing} />;
  }

  return (
    <div className="w-full min-w-0 space-y-5 pb-8">
      {/* 1. Header: Greeting with today's date & minimal refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-tight">
            {getGreeting()}, {user?.name?.split(' ')[0] || 'Operations Lead'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {formattedDate} · Unified Operations Control Center
          </p>
        </div>

        <button
          onClick={() => loadData(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer self-start sm:self-auto py-1"
        >
          <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
          <span>
            {isRefreshing
              ? 'Refreshing...'
              : elapsedMinutes === 0
              ? 'Updated just now'
              : `Updated ${elapsedMinutes}m ago`}
          </span>
        </button>
      </div>

      {/* 2. Top "Do this next" Priority Action Banner */}
      {nextActionItem ? (
        <div
          className={`p-5 rounded-2xl border transition-all ${
            nextActionItem.type === 'CALL' && nextActionItem.badgeText.includes('CRITICAL')
              ? 'bg-red-50/70 dark:bg-red-950/40 border-red-200 dark:border-red-900/60'
              : nextActionItem.type === 'ALLOCATE'
              ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900/60'
              : 'bg-teal-50/70 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900/60'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                <Sparkles size={12} className="text-amber-500" />
                <span>{nextActionItem.badgeText}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {nextActionItem.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {nextActionItem.subtitle}
              </p>
            </div>

            <button
              onClick={nextActionItem.action}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs self-start sm:self-auto shrink-0"
            >
              {nextActionItem.icon === 'phone' && <Phone size={15} />}
              {nextActionItem.icon === 'send' && <Send size={15} />}
              {nextActionItem.icon === 'file' && <FileText size={15} />}
              {nextActionItem.icon === 'truck' && <Truck size={15} />}
              <span>{nextActionItem.buttonLabel}</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 text-sm text-slate-600 dark:text-slate-300">
          ✓ All customer requests and fleet allocations are on schedule. New incoming requests will appear here immediately.
        </div>
      )}

      {/* 3. Core Operational Queue Cards */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Active Operations Queues
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Tile 1: Waiting for Call */}
          <div
            onClick={() => navigate('/ops/requests?tab=call')}
            className="bg-surface text-fg p-4 rounded-xl border border-line hover:border-warning transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Contact</span>
              <Phone size={14} className="text-amber-500" />
            </div>
            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
              {metrics?.waitingForFirstCallCount ?? 0}
            </div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 truncate">
              Waiting for call
            </div>
          </div>

          {/* Tile 2: Verification Pending */}
          <div
            onClick={() => navigate('/ops/requests?tab=verify')}
            className="bg-surface text-fg p-4 rounded-xl border border-line hover:border-line-strong transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Verification</span>
              <FileText size={14} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {metrics?.verificationPendingCount ?? 0}
            </div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 truncate">
              Verification pending
            </div>
          </div>

          {/* Tile 3: Ready for Quote */}
          <div
            onClick={() => navigate('/ops/ready-for-quote')}
            className="bg-surface text-fg p-4 rounded-xl border border-line hover:border-primary transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Quotation</span>
              <Calculator size={14} className="text-teal-500" />
            </div>
            <div className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-1">
              {metrics?.readyForQuoteCount ?? 0}
            </div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 truncate">
              Ready for quote
            </div>
          </div>

          {/* Tile 4: Ambulance Allocation */}
          <div
            onClick={() => navigate('/ops/allocation')}
            className="bg-surface text-fg p-4 rounded-xl border border-line hover:border-info transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Fleet</span>
              <Truck size={14} className="text-indigo-500" />
            </div>
            <div className="font-mono text-2xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums mt-1">
              {metrics?.ambulanceAllocationCount ?? 0}
            </div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 truncate">
              Pending allocation
            </div>
          </div>

          {/* Tile 5: Open Care Bookings */}
          <div
            onClick={() => navigate('/ops/care/bookings')}
            className="bg-surface text-fg p-4 rounded-xl border border-line hover:border-primary transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Care</span>
              <HeartHandshake size={14} className="text-teal-600" />
            </div>
            <div className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums mt-1">
              {metrics?.careRequestsCount ?? 0}
            </div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 truncate">
              Open care bookings
            </div>
          </div>

          {/* Tile 6: Unified Exceptions */}
          <div
            onClick={() => navigate('/ops/exceptions')}
            className="bg-surface text-fg p-4 rounded-xl border border-line hover:border-danger transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500">Exceptions</span>
              <BadgeAlert size={14} className="text-red-500" />
            </div>
            <div className="font-mono text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums mt-1">
              {metrics?.openExceptionsCount ?? 0}
            </div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1 truncate">
              Open exceptions
            </div>
          </div>
        </div>

        {/* Small live summary below tiles */}
        <div className="text-xs text-slate-500 dark:text-slate-400 px-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Today: <strong className="text-slate-700 dark:text-slate-300">{metrics?.quotesSentTodayCount ?? 0}</strong> quotes issued</span>
          <span>·</span>
          <span><strong className="text-slate-700 dark:text-slate-300">{metrics?.acceptedTodayCount ?? 0}</strong> accepted</span>
          <span>·</span>
          <span><strong className="text-slate-700 dark:text-slate-300">{metrics?.activeTripsCount ?? 0}</strong> active trips</span>
          <span>·</span>
          <span><strong className="text-slate-700 dark:text-slate-300">{metrics?.activeDraftsCount ?? 0}</strong> abandoned drafts</span>
        </div>
      </div>

      {/* 4. Lists: Urgent cases & Quotes expiring soon */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Urgent cases list (max 3 rows) */}
        <div className="bg-surface text-fg rounded-xl border border-line p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Urgent cases
            </h2>
            {totalUrgentCount > 3 && (
              <button
                onClick={() => navigate('/ops/requests?priority=CRITICAL')}
                className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
              >
                View all urgent ({totalUrgentCount})
              </button>
            )}
          </div>

          {urgentCases.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No urgent cases waiting right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {urgentCases.map((b) => (
                <div
                  key={b.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 shrink-0">
                      <span className="w-2 h-2 rounded-full bg-red-600" />
                      Urgent
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">·</span>
                    <span className="font-medium text-slate-900 dark:text-white truncate">
                      {b.patient.name}, {b.patient.age}y
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">·</span>
                    <span className="text-xs text-slate-500 tabular-nums hidden sm:inline shrink-0">
                      Waiting {getWaitTime(b.createdAt)}
                    </span>
                  </div>

                  <button
                    onClick={() => navigate(`/ops/bookings/${b.id}`)}
                    className="px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quotes expiring soon list (max 3 rows) */}
        <div className="bg-surface text-fg rounded-xl border border-line p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock size={16} className="text-amber-500" />
              <span>Quotes expiring soon</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Next 4 hours</span>
          </div>

          {expiringQuotes.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No quotes expiring soon.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {expiringQuotes.map(({ quote: q, booking: b, hoursLeft }) => {
                return (
                  <div
                    key={q.id}
                    className="py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-teal-700 dark:text-teal-400">
                          {q.quoteReference || q.bookingReference}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">·</span>
                        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                          Expires in ~{hoursLeft}h
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {b ? `${b.patient.name} · ` : ''}Total ₹{q.total.toLocaleString('en-IN')} · Sent to the Customer app
                      </div>
                    </div>

                    <button
                      onClick={() => navigate(`/ops/bookings/${q.bookingId}/quote/new`)}
                      className="px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Follow up
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
