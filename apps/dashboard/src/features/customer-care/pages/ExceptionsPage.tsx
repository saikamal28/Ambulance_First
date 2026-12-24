import React, { useState, useEffect } from 'react';
import { displayId } from '../../../shared/displayId';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  Search,
  RefreshCw,
  ShieldAlert,
  ArrowRight,
  X,
  Check,
} from 'lucide-react';
import { UnifiedException } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { showSaveError } from '../../../shared/afBus';
import { currentStaffName } from '../../../shared/opsServer';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const ExceptionsPage: React.FC = () => {
  const navigate = useNavigate();
  const [exceptions, setExceptions] = useState<UnifiedException[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [resolvingException, setResolvingException] = useState<UnifiedException | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [outcome, setOutcome] = useState<'CANCEL_BOOKING' | 'KEEP_BOOKING'>('CANCEL_BOOKING');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const data = await customerCareApi.getUnifiedExceptions();
      setExceptions(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useLiveRefresh(() => loadData());
  useEffect(() => {
    loadData();
  }, []);

  const filteredExceptions = exceptions.filter((e) => {
    if (filterCategory !== 'ALL' && e.category !== filterCategory) return false;
    if (filterStatus !== 'ALL' && e.status !== filterStatus) return false;
    return true;
  });

  const handleResolve = async () => {
    if (!resolvingException || !resolutionNotes.trim()) return;
    setSubmitting(true);
    try {
      await customerCareApi.resolveException({
        exceptionId: resolvingException.id,
        resolutionNotes,
        operatorName: currentStaffName(),
        ...(resolvingException.category === 'CUSTOMER_CANCELLATION' ? { outcome } : {}),
      });
      setResolvingException(null);
      setResolutionNotes('');
      setOutcome('CANCEL_BOOKING');
      loadData();
    } catch (err) {
      showSaveError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Unified Exceptions & Escalations Queue
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200">
              OPS-S41
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Centralized operational triage for cancellations, fleet conflicts, provider declines, and system bottlenecks.
          </p>
        </div>

        <button
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Filter size={14} className="text-slate-500 dark:text-slate-400" />
            <span className="text-xs text-slate-500 font-medium">Category:</span>
            <select
              aria-label="Category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Categories</option>
              <option value="CUSTOMER_CANCELLATION">Customer Cancellation</option>
              <option value="ACCOUNT_DELETION">Account Deletion</option>
              <option value="FLEET_CONFLICT">Fleet / Driver Conflict</option>
              <option value="PROVIDER_EXCEPTION">Provider Decline / Timeout</option>
              <option value="OPERATIONAL_BLOCKER">Operational Blocker</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium">Status:</span>
            <select
              aria-label="Status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
            </select>
          </div>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading exceptions...</div>
      ) : filteredExceptions.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <CheckCircle2 size={36} className="mx-auto text-emerald-500 mb-2" />
          <h3 className="font-semibold text-slate-700 dark:text-slate-300">No active exceptions found</h3>
          <p className="text-xs text-slate-500 mt-1">All operational triage workflows are operating normally.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredExceptions.map((exc) => {
            const isResolved = exc.status === 'RESOLVED';
            const isCritical = exc.severity === 'CRITICAL' || exc.severity === 'HIGH';

            return (
              <div
                key={exc.id}
                className={`bg-white dark:bg-slate-800 rounded-xl border p-5 space-y-3 ${
                  isResolved
                    ? 'border-slate-200 dark:border-slate-700 opacity-80'
                    : isCritical
                    ? 'border-rose-200 dark:border-rose-900/60'
                    : 'border-amber-200 dark:border-amber-900/60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                        {exc.category === 'ACCOUNT_DELETION' ? 'Account deletion' : displayId(exc.id, exc.bookingReference)}
                      </span>
                      {exc.bookingReference && (
                        <span className="font-mono text-xs text-slate-500">
                          Ref: {exc.bookingReference}
                        </span>
                      )}
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        {exc.category.replaceAll('_', ' ')}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isResolved
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : isCritical
                            ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {exc.severity} · {exc.status}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {exc.reason}
                    </h3>

                    <div className="text-xs text-slate-500">
                      <strong>Evidence:</strong> {exc.evidenceSummary}
                    </div>
                  </div>

                  <div className="text-left sm:text-right space-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <div>Owner: <strong>{exc.owner}</strong></div>
                    <div>Created: {new Date(exc.createdAt).toLocaleTimeString()}</div>
                  </div>
                </div>

                {exc.resolutionNotes && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg text-xs text-emerald-800 dark:text-emerald-200">
                    <strong>Resolution Notes:</strong> {exc.resolutionNotes} (Resolved at {new Date(exc.resolvedAt!).toLocaleTimeString()})
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>Permitted Action:</strong> {exc.nextAllowedAction}
                  </div>

                  <div className="flex items-center gap-2">
                    {exc.bookingId && (
                      <button
                        onClick={() => navigate(`/ops/bookings/${exc.bookingId}`)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        View Booking
                      </button>
                    )}

                    {exc.category === 'PROVIDER_EXCEPTION' ? (
                      <span className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        Handled by Operations
                      </span>
                    ) : !isResolved ? (
                      <button
                        onClick={() => { setOutcome('CANCEL_BOOKING'); setResolvingException(exc); }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs cursor-pointer"
                      >
                        <Check size={13} />
                        <span>Resolve Exception</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Resolution Dialog */}
      {resolvingException && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Resolve Operational Exception
              </h3>
              <button aria-label="Close" onClick={() => setResolvingException(null)} className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Document resolution and operational corrective action taken for{' '}
              <strong className="text-slate-900 dark:text-white">{displayId(resolvingException.id, 'This exception')}</strong>{resolvingException.bookingReference ? ` (${resolvingException.bookingReference})` : ''}.
            </p>

            {resolvingException.category === 'CUSTOMER_CANCELLATION' && (
              <fieldset className="space-y-2">
                <legend className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Outcome after calling the customer *
                </legend>
                {([
                  ['CANCEL_BOOKING', 'Cancel the booking', 'The booking is cancelled for everyone and any vehicle is released.'],
                  ['KEEP_BOOKING', 'Keep the booking', 'The customer changed their mind; the cancellation request is withdrawn.'],
                ] as const).map(([value, label, hint]) => (
                  <label key={value} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="radio"
                      name="cancellation-outcome"
                      value={value}
                      checked={outcome === value}
                      onChange={() => setOutcome(value)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong className="text-slate-900 dark:text-white">{label}</strong>
                      <span className="block text-slate-500 dark:text-slate-400">{hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Resolution Notes & Audit Evidence *
              </label>
              <textarea
                rows={3}
                required
                placeholder="e.g. Reassigned to backup ALS ambulance KA-03-GH-9981; driver confirmed en route with 12m ETA."
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setResolvingException(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={submitting || !resolutionNotes.trim()}
                onClick={handleResolve}
                className="px-5 py-2 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Resolving...' : 'Confirm Resolution'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
