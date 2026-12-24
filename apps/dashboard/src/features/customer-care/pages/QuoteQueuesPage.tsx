import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Car,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Send,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { Quote, CustomerCareBooking } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { currentStaffName } from '../../../shared/opsServer';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

interface QuoteQueueItem {
  quote: Quote;
  booking: CustomerCareBooking;
}

export const QuoteQueuesPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Determine stage from URL path
  const isAwaiting = location.pathname.includes('awaiting-customer');
  const isAccepted = location.pathname.includes('accepted');
  const isClosed = location.pathname.includes('closed');

  const [activeTab, setActiveTab] = useState<'awaiting' | 'accepted' | 'closed'>(
    isAccepted ? 'accepted' : isClosed ? 'closed' : 'awaiting'
  );

  const [items, setItems] = useState<QuoteQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const { bookings } = await customerCareApi.getBookings();
      const results: QuoteQueueItem[] = [];

      for (const b of bookings) {
        try {
          const quotes = await customerCareApi.getQuotes(b.id);
          for (const q of quotes) {
            results.push({ quote: q, booking: b });
          }
        } catch (e) {
          // ignore
        }
      }
      setItems(results);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isAccepted) setActiveTab('accepted');
    else if (isClosed) setActiveTab('closed');
    else if (isAwaiting) setActiveTab('awaiting');
  }, [location.pathname]);

  useLiveRefresh(() => loadData());
  useEffect(() => {
    loadData();
  }, []);

  const filteredItems = items.filter((item) => {
    const s = item.quote.status;
    if (activeTab === 'awaiting') return s === 'SENT';
    if (activeTab === 'accepted') return s === 'ACCEPTED';
    if (activeTab === 'closed') return s === 'REJECTED' || s === 'EXPIRED' || s === 'WITHDRAWN' || s === 'SUPERSEDED';
    return true;
  });

  const handleSendReminder = async (quoteId: string) => {
    setSendingReminderId(quoteId);
    try {
      await customerCareApi.sendQuoteReminder(quoteId, currentStaffName());
      alert('Reminder sent to the customer in the Customer app.');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to send reminder');
    } finally {
      setSendingReminderId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Quotation Lifecycle & Decision Monitoring
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200">
              OPS-S21 – S24
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tracking customer decision on issued tariff versions. Customer acceptance unlocks allocation and dispatch.
          </p>
        </div>

        <button
          onClick={() => {
            setRefreshing(true);
            loadData();
          }}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
        <button
          onClick={() => {
            setActiveTab('awaiting');
            navigate('/ops/quotes/awaiting-customer');
          }}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'awaiting'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Awaiting Customer ({items.filter((i) => i.quote.status === 'SENT').length})
        </button>

        <button
          onClick={() => {
            setActiveTab('accepted');
            navigate('/ops/quotes/accepted');
          }}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'accepted'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Accepted / Next Action ({items.filter((i) => i.quote.status === 'ACCEPTED').length})
        </button>

        <button
          onClick={() => {
            setActiveTab('closed');
            navigate('/ops/quotes/closed');
          }}
          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'closed'
              ? 'bg-slate-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Closed Quotes ({items.filter((i) => ['REJECTED', 'EXPIRED', 'WITHDRAWN'].includes(i.quote.status)).length})
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading quotes...</div>
      ) : filteredItems.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <FileText size={36} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <h3 className="font-semibold text-slate-700 dark:text-slate-300">
            No quotes in this queue
          </h3>
          <p className="text-xs text-slate-500 mt-1">Quotes will appear here as they transition through customer decision states.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map(({ quote, booking }) => {
            const isAcceptedStatus = quote.status === 'ACCEPTED';
            const isSentStatus = quote.status === 'SENT';
            const isRejected = quote.status === 'REJECTED';

            return (
              <div
                key={quote.id}
                className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                        Quote v{quote.version}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {booking.reference}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          isAcceptedStatus
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200'
                            : isSentStatus
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {quote.status}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {booking.patient.name} · {quote.ambulanceType}
                    </h3>

                    <div className="text-xs text-slate-500">
                      Destination: {booking.route.destinationHospital} ({booking.route.distanceKm} km)
                    </div>
                  </div>

                  {/* Financials & Timing */}
                  <div className="text-left sm:text-right space-y-1 text-xs">
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                      ₹{quote.total.toLocaleString('en-IN')}
                    </div>
                    {quote.expiresAt && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center sm:justify-end gap-1">
                        <Clock size={11} />
                        <span>Valid until: {new Date(quote.expiresAt).toLocaleTimeString()}</span>
                      </div>
                    )}
                  </div>
                </div>

                {quote.decisionAt && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg text-xs space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Customer Decision Recorded:
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      Decided at {new Date(quote.decisionAt).toLocaleString()}
                      {quote.rejectionReason && ` · Reason: "${quote.rejectionReason}"`}
                      {quote.customerQuestionNote && ` · Note: "${quote.customerQuestionNote}"`}
                    </p>
                  </div>
                )}

                {/* Bottom Actions */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    Sent to the Customer app · Issued by {quote.createdBy}
                  </div>

                  <div className="flex items-center gap-2">
                    {isSentStatus && (
                      <button
                        disabled={sendingReminderId === quote.id}
                        onClick={() => handleSendReminder(quote.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 cursor-pointer disabled:opacity-50"
                      >
                        <Send size={12} />
                        <span>{sendingReminderId === quote.id ? 'Sending...' : 'Resend Reminder'}</span>
                      </button>
                    )}

                    {isAcceptedStatus && (
                      <button
                        onClick={() => navigate(`/ops/bookings/${booking.id}/allocation`)}
                        className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs cursor-pointer"
                      >
                        <Car size={13} />
                        <span>Allocate Ambulance (OPS-S25)</span>
                        <ArrowRight size={13} />
                      </button>
                    )}

                    <button
                      onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      View Quote Details
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
