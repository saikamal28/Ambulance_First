import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ambulance,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Phone,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { useAuth } from '../../../app/auth/AuthContext';
import {
  AmbulanceTier,
  FleetAvailabilityCandidate,
  FleetAvailabilityRecord,
  FleetAvailabilityStatus,
  FleetCustomerCallOutcome,
  FleetUnavailableReason,
} from '../domain/types';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

interface FleetAvailabilityPanelProps {
  staffName: string;
}

const REASON_LABELS: Record<FleetUnavailableReason, string> = {
  NO_AVAILABLE_ICU_FLEET: 'No available ICU fleet',
  VEHICLE_BREAKDOWN: 'Vehicle breakdown',
  DRIVER_UNAVAILABLE: 'Driver unavailable',
  EQUIPMENT_MALFUNCTION: 'Equipment malfunction',
  ASSIGNED_TO_ANOTHER_EMERGENCY: 'Fleet assigned to another emergency',
  OTHER_OPERATIONAL_REASON: 'Other operational reason',
};

const STATUS_LABELS: Record<FleetAvailabilityStatus, string> = {
  FLEET_UNAVAILABLE: 'Fleet unavailable',
  ALTERNATIVE_SELECTION_PENDING: 'Select alternative',
  ALTERNATIVE_OFFER_PREPARED: 'Offer prepared · contact customer',
  AWAITING_CUSTOMER_CONTACT: 'Awaiting customer contact',
  AWAITING_CUSTOMER_DECISION: 'Awaiting customer decision',
  CALLBACK_REQUESTED: 'Callback requested',
  ALTERNATIVE_ACCEPTED: 'Alternative accepted',
  READY_FOR_ALLOCATION: 'Ready for allocation',
  CUSTOMER_REJECTED_ALTERNATIVE: 'Alternative rejected · confirm cancellation',
  CANCELLATION_PENDING: 'Cancellation pending',
  CANCELLED_DUE_TO_FLEET_UNAVAILABILITY: 'Cancelled · fleet unavailable',
  ESCALATED: 'Escalated to Operations',
};

const TIER_LABELS: Record<AmbulanceTier, string> = {
  BASIC: 'Basic patient transport',
  BLS: 'BLS',
  ALS: 'ALS',
  ICU: 'ICU',
  VENTILATOR: 'ICU with ventilator equipment (legacy data)',
  NEONATAL: 'NICU',
};

const ALTERNATIVE_TIERS: AmbulanceTier[] = ['NEONATAL', 'ICU', 'ALS', 'BLS'];
type FleetCaseFilter = 'unavailable' | 'contact' | 'decision' | 'resolved';

const CASE_FILTERS: Record<FleetCaseFilter, FleetAvailabilityStatus[]> = {
  unavailable: ['FLEET_UNAVAILABLE', 'ALTERNATIVE_SELECTION_PENDING'],
  contact: ['ALTERNATIVE_OFFER_PREPARED', 'AWAITING_CUSTOMER_CONTACT', 'CALLBACK_REQUESTED'],
  decision: ['AWAITING_CUSTOMER_DECISION'],
  resolved: ['READY_FOR_ALLOCATION', 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY'],
};

const CALL_OUTCOMES: Array<{ value: FleetCustomerCallOutcome; label: string }> = [
  { value: 'CUSTOMER_REACHED', label: 'Customer reached — awaiting decision' },
  { value: 'NO_ANSWER', label: 'No answer' },
  { value: 'BUSY_UNAVAILABLE', label: 'Busy / unavailable' },
  { value: 'CALLBACK_REQUESTED', label: 'Customer requested callback' },
  { value: 'CUSTOMER_ACCEPTED_ALTERNATIVE', label: 'Customer accepted alternative' },
  { value: 'CUSTOMER_REJECTED_ALTERNATIVE', label: 'Customer rejected alternative' },
  { value: 'CUSTOMER_NEEDS_MORE_TIME', label: 'Customer needs more time' },
];

const money = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const statusClass = (status: FleetAvailabilityStatus) => {
  if (status === 'READY_FOR_ALLOCATION' || status === 'ALTERNATIVE_ACCEPTED') {
    return 'bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300';
  }
  if (status === 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY' || status === 'ESCALATED') {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
  if (status === 'CUSTOMER_REJECTED_ALTERNATIVE' || status === 'CANCELLATION_PENDING') {
    return 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300';
  }
  return 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300';
};

export const FleetAvailabilityPanel: React.FC<FleetAvailabilityPanelProps> = ({ staffName }) => {
  const navigate = useNavigate();
  const { caseId } = useParams<{ caseId: string }>();
  const [searchParams] = useSearchParams();
  const filterParam = searchParams.get('status');
  const activeFilter: FleetCaseFilter | null =
    filterParam && Object.prototype.hasOwnProperty.call(CASE_FILTERS, filterParam)
      ? filterParam as FleetCaseFilter
      : null;
  const [records, setRecords] = useState<FleetAvailabilityRecord[]>([]);
  const [candidates, setCandidates] = useState<FleetAvailabilityCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [reason, setReason] = useState<FleetUnavailableReason>('NO_AVAILABLE_ICU_FLEET');
  const [internalNotes, setInternalNotes] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  const loadCases = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      const [caseRecords, eligibleBookings] = await Promise.all([
        customerCareApi.getFleetAvailabilityCases(),
        customerCareApi.getFleetAvailabilityCandidates(),
      ]);
      setRecords(caseRecords);
      setCandidates(eligibleBookings);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load fleet availability cases.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useLiveRefresh(() => loadCases());
  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const openCases = useMemo(
    () => records.filter((record) =>
      !['READY_FOR_ALLOCATION', 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY'].includes(record.case.status)
    ),
    [records]
  );
  const awaitingContactCount = records.filter((record) =>
    ['ALTERNATIVE_OFFER_PREPARED', 'AWAITING_CUSTOMER_CONTACT', 'CALLBACK_REQUESTED'].includes(record.case.status)
  ).length;
  const awaitingDecisionCount = records.filter((record) =>
    record.case.status === 'AWAITING_CUSTOMER_DECISION'
  ).length;
  const resolvedCount = records.filter((record) =>
    ['READY_FOR_ALLOCATION', 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY'].includes(record.case.status)
  ).length;
  const filteredRecords = activeFilter
    ? records.filter((record) => CASE_FILTERS[activeFilter].includes(record.case.status))
    : records;
  const caseSummary = [
    { id: 'unavailable' as const, label: 'Fleet unavailable cases', value: openCases.length, color: 'text-amber-600 dark:text-amber-400', icon: <Ambulance size={15} /> },
    { id: 'contact' as const, label: 'Awaiting customer contact', value: awaitingContactCount, color: 'text-blue-600 dark:text-blue-400', icon: <Phone size={15} /> },
    { id: 'decision' as const, label: 'Offers awaiting acceptance', value: awaitingDecisionCount, color: 'text-violet-600 dark:text-violet-400', icon: <Clock3 size={15} /> },
    { id: 'resolved' as const, label: 'Resolved cases', value: resolvedCount, color: 'text-teal-600 dark:text-teal-400', icon: <CheckCircle2 size={15} /> },
  ];

  const navigateToFilter = (filter: FleetCaseFilter) => {
    navigate(`/ops/affected-bookings?status=${filter}`);
  };

  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedBookingId || !internalNotes.trim()) return;
    setIsSubmittingReport(true);
    setError(null);
    try {
      const created = await customerCareApi.reportFleetUnavailability({
        bookingId: selectedBookingId,
        reason,
        internalNotes: internalNotes.trim(),
        reportedBy: staffName,
      });
      setIsReportOpen(false);
      setSelectedBookingId('');
      setInternalNotes('');
      await loadCases(true);
      navigate(`/ops/affected-bookings/${created.case.id}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to report fleet unavailability.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Affected bookings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage bookings affected by fleet unavailability and obtain customer approval for alternative arrangements.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => void loadCases(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setIsReportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
          >
            <Plus size={14} />
            Report fleet issue
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 p-3 text-xs text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {caseSummary.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={activeFilter === item.id}
            onClick={() => navigateToFilter(item.id)}
            className={`bg-surface text-fg p-4 rounded-xl border text-left transition hover:border-primary hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
              activeFilter === item.id ? 'border-primary ring-2 ring-primary/20' : 'border-line'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500">{item.label}</span>
              <span className={item.color}>{item.icon}</span>
            </div>
            <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${item.color}`}>
              {isLoading ? '—' : item.value}
            </div>
          </button>
        ))}
      </div>

      <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {activeFilter ? caseSummary.find((item) => item.id === activeFilter)?.label : 'Affected bookings'}
            </h3>
            <span className="text-[11px] text-slate-500">{filteredRecords.length} workflow case{filteredRecords.length === 1 ? '' : 's'}</span>
          </div>
          {activeFilter && (
            <button
              type="button"
              onClick={() => navigate('/ops/affected-bookings')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Show all cases
            </button>
          )}
        </div>
        {isLoading ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">Loading fleet cases...</div>
        ) : records.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            No fleet-unavailability cases have been reported.
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            No cases in this workflow status.
          </div>
        ) : (
          <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[1050px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Booking / patient</th>
                  <th className="px-4 py-3">Requested ambulance</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Alternative / price</th>
                  <th className="px-4 py-3">Workflow status</th>
                  <th className="px-4 py-3">Last contact</th>
                  <th className="px-4 py-3">Assigned staff</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map(({ case: fleetCase, booking }) => (
                  <tr
                    key={fleetCase.id}
                    className="align-top cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    tabIndex={0}
                    aria-label={`Open affected booking workflow for ${fleetCase.bookingReference}, ${booking.patient.name}`}
                    onClick={() => navigate(`/ops/affected-bookings/${fleetCase.id}`)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        navigate(`/ops/affected-bookings/${fleetCase.id}`);
                      }
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-teal-700 dark:text-teal-300">{fleetCase.bookingReference}</div>
                      <div className="mt-1 font-semibold text-slate-800 dark:text-slate-200">{booking.patient.name}</div>
                      <a href={`tel:${booking.caller.phone}`} onClick={(event) => event.stopPropagation()} className="mt-1 block text-[11px] text-slate-500 hover:text-teal-700">{booking.caller.phone}</a>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{TIER_LABELS[fleetCase.originalTier]}</div>
                      <div className="mt-1 text-slate-500">Original amount {money(fleetCase.originalTotal)}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{REASON_LABELS[fleetCase.reason]}</td>
                    <td className="px-4 py-3">
                      {fleetCase.alternativeTier ? (
                        <>
                          <div className="font-semibold">{TIER_LABELS[fleetCase.alternativeTier]}</div>
                          {typeof fleetCase.revisedTotal === 'number' && (
                            <>
                              <div className="mt-1">{money(fleetCase.revisedTotal)}</div>
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Savings {money(fleetCase.savingsAmount || 0)}</div>
                            </>
                          )}
                        </>
                      ) : <span className="text-slate-500 dark:text-slate-400">Not selected</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${statusClass(fleetCase.status)}`}>
                        {STATUS_LABELS[fleetCase.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {fleetCase.lastCustomerContactAt ? new Date(fleetCase.lastCustomerContactAt).toLocaleString() : 'Not contacted'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{fleetCase.assignedStaff}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate(`/ops/affected-bookings/${fleetCase.id}`)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900 rounded-lg whitespace-nowrap"
                      >
                        <ClipboardList size={13} />
                        Open case workflow
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 lg:hidden">
            {filteredRecords.map(({ case: fleetCase, booking }) => (
              <article
                key={fleetCase.id}
                className="space-y-3 p-4 text-xs cursor-pointer hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-600 dark:hover:bg-slate-800/40"
                tabIndex={0}
                aria-label={`Open affected booking workflow for ${fleetCase.bookingReference}, ${booking.patient.name}`}
                onClick={() => navigate(`/ops/affected-bookings/${fleetCase.id}`)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    navigate(`/ops/affected-bookings/${fleetCase.id}`);
                  }
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-teal-700 dark:text-teal-300">{fleetCase.bookingReference}</div>
                    <div className="mt-1 font-semibold text-slate-800 dark:text-slate-200">{booking.patient.name}</div>
                    <a href={`tel:${booking.caller.phone}`} onClick={(event) => event.stopPropagation()} className="mt-1 block text-slate-500 hover:text-teal-700">{booking.caller.phone}</a>
                  </div>
                  <span className={`inline-flex shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${statusClass(fleetCase.status)}`}>
                    {STATUS_LABELS[fleetCase.status]}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-slate-500">Requested ambulance</dt>
                    <dd className="mt-0.5 font-semibold">{TIER_LABELS[fleetCase.originalTier]}</dd>
                    <dd className="text-slate-500">Original {money(fleetCase.originalTotal)}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-slate-500">Alternative / price</dt>
                    <dd className="mt-0.5 font-semibold">{fleetCase.alternativeTier ? TIER_LABELS[fleetCase.alternativeTier] : 'Not selected'}</dd>
                    {typeof fleetCase.revisedTotal === 'number' && (
                      <>
                        <dd>{money(fleetCase.revisedTotal)}</dd>
                        <dd className="text-emerald-700 dark:text-emerald-300">Savings {money(fleetCase.savingsAmount || 0)}</dd>
                      </>
                    )}
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-slate-500">Reason</dt>
                    <dd className="mt-0.5 text-slate-600 dark:text-slate-300">{REASON_LABELS[fleetCase.reason]}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase text-slate-500">Last contact</dt>
                    <dd className="mt-0.5 text-slate-600 dark:text-slate-300">
                      {fleetCase.lastCustomerContactAt ? new Date(fleetCase.lastCustomerContactAt).toLocaleString() : 'Not contacted'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[10px] font-semibold uppercase text-slate-500">Assigned staff</dt>
                    <dd className="mt-0.5 text-slate-600 dark:text-slate-300">{fleetCase.assignedStaff}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={() => navigate(`/ops/affected-bookings/${fleetCase.id}`)}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-lg bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900"
                >
                  <ClipboardList size={14} />
                  Open case workflow
                </button>
              </article>
            ))}
          </div>
          </>
        )}
      </div>

      {isReportOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true" aria-labelledby="report-fleet-title">
          <form onSubmit={submitReport} className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <h3 id="report-fleet-title" className="font-bold text-slate-900 dark:text-white">Report fleet unavailability</h3>
              <button type="button" onClick={() => setIsReportOpen(false)} aria-label="Close" className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-700"><X size={16} /></button>
            </div>
            <div className="space-y-4 p-5">
              {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Confirmed ICU booking *
                <select required value={selectedBookingId} onChange={(event) => setSelectedBookingId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                  <option value="">Select an accepted ICU booking</option>
                  {candidates.map(({ booking, originalQuote }) => (
                    <option key={booking.id} value={booking.id}>{booking.reference} · {booking.patient.name} · {money(originalQuote.total)}</option>
                  ))}
                </select>
                {candidates.length === 0 && <span className="mt-1 block text-[11px] font-normal text-slate-500">There are no eligible accepted ICU bookings without an existing fleet case.</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Fleet unavailability reason *
                <select value={reason} onChange={(event) => setReason(event.target.value as FleetUnavailableReason)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                  {Object.entries(REASON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Internal Operations notes *
                <textarea required rows={3} value={internalNotes} onChange={(event) => setInternalNotes(event.target.value)} placeholder="Describe the service-side fleet issue and when it was identified." className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-normal" />
              </label>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">This records an Operations fleet issue. Do not mark this as a customer cancellation.</p>
              <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <button type="button" onClick={() => setIsReportOpen(false)} className="rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">Back</button>
                <button type="submit" disabled={isSubmittingReport || !selectedBookingId || !internalNotes.trim()} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">{isSubmittingReport ? 'Saving...' : 'Create fleet case'}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {caseId && !isLoading && (
        <FleetCaseWorkspace
          key={caseId}
          record={records.find((record) => record.case.id === caseId)}
          staffName={staffName}
          onClose={() => navigate('/ops/affected-bookings')}
          onRefresh={() => loadCases(true)}
          onContinueToAllocation={(bookingId) => navigate(`/ops/bookings/${bookingId}/allocation`)}
        />
      )}
    </section>
  );
};

interface FleetCaseWorkspaceProps {
  record?: FleetAvailabilityRecord;
  staffName: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onContinueToAllocation: (bookingId: string) => void;
}

const FleetCaseWorkspace: React.FC<FleetCaseWorkspaceProps> = ({
  record,
  staffName,
  onClose,
  onRefresh,
  onContinueToAllocation,
}) => {
  const { user } = useAuth();
  const [alternativeTier, setAlternativeTier] = useState<AmbulanceTier>(record?.case.alternativeTier || 'NEONATAL');
  const [availableResources, setAvailableResources] = useState<Awaited<ReturnType<typeof customerCareApi.getAvailableFleetAlternatives>>>([]);
  const [resourceId, setResourceId] = useState(record?.case.alternativeResourceId || '');
  const [clinicalSourceName, setClinicalSourceName] = useState(record?.case.clinicalSuitability?.sourceName || '');
  const [clinicalNotes, setClinicalNotes] = useState(record?.case.clinicalSuitability?.notes || '');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof customerCareApi.previewFleetAlternativeQuote>> | null>(null);
  const [isLoadingResources, setIsLoadingResources] = useState(false);
  const [isCalculatingPrice, setIsCalculatingPrice] = useState(false);
  const [preparationConfirmed, setPreparationConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [callOutcome, setCallOutcome] = useState<FleetCustomerCallOutcome>('CUSTOMER_REACHED');
  const [callNotes, setCallNotes] = useState('');
  const [customerName, setCustomerName] = useState(record?.booking.caller.name || '');
  const [verifiedWithCustomer, setVerifiedWithCustomer] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [escalationNotes, setEscalationNotes] = useState('');
  const [isEscalating, setIsEscalating] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const escalationNotesRef = useRef<HTMLTextAreaElement>(null);
  const isLoadingAlternative = isLoadingResources || isCalculatingPrice;

  useEffect(() => {
    let active = true;
    if (!record || record.case.alternativeQuoteId) return () => { active = false; };
    setIsLoadingResources(true);
    setAvailableResources([]);
    setResourceId('');
    customerCareApi.getAvailableFleetAlternatives(record.case.id, alternativeTier)
      .then((resources) => {
        if (!active) return;
        setAvailableResources(resources);
      })
      .catch((loadError) => {
        if (active) setWorkspaceError(loadError instanceof Error ? loadError.message : 'Unable to load available alternatives.');
      })
      .finally(() => {
        if (active) setIsLoadingResources(false);
      });
    return () => { active = false; };
  }, [record?.case.id, record?.case.alternativeQuoteId, alternativeTier]);

  useEffect(() => {
    let active = true;
    if (!record || record.case.alternativeQuoteId) return () => { active = false; };
    const discount = Number(discountPercent);
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setPreview(null);
      setWorkspaceError('Enter a discount percentage between 0 and 100.');
      return () => { active = false; };
    }

    setIsCalculatingPrice(true);
    setPreview(null);
    customerCareApi.previewFleetAlternativeQuote({
      caseId: record.case.id,
      alternativeTier,
      discountPercent: discount,
    })
      .then((price) => {
        if (active) setPreview(price);
      })
      .catch((loadError) => {
        if (active) setWorkspaceError(loadError instanceof Error ? loadError.message : 'Unable to calculate the alternative fare.');
      })
      .finally(() => {
        if (active) setIsCalculatingPrice(false);
      });
    return () => { active = false; };
  }, [record?.case.id, record?.case.alternativeQuoteId, alternativeTier, discountPercent]);

  if (!record) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
        <div className="rounded-xl bg-white dark:bg-slate-900 p-6 text-sm">Fleet case not found. Refresh the dashboard and try again.</div>
      </div>
    );
  }

  const { case: fleetCase, booking, originalQuote, alternativeQuote, alternativeResource } = record;
  const canPrepareOffer = !alternativeQuote && ['FLEET_UNAVAILABLE', 'ALTERNATIVE_SELECTION_PENDING'].includes(fleetCase.status);
  const isDecisionStatus = ['ALTERNATIVE_OFFER_PREPARED', 'AWAITING_CUSTOMER_CONTACT', 'AWAITING_CUSTOMER_DECISION', 'CALLBACK_REQUESTED'].includes(fleetCase.status);
  const priceIsLower = Boolean(preview && preview.total < fleetCase.originalTotal);
  const requiresPriceReduction = Boolean(preview && preview.total >= fleetCase.originalTotal);
  const discountNeedsAuthorization = Number(discountPercent) > 0;
  const canApproveDiscount = user?.role === 'SUPERVISOR';
  const customerDecision = callOutcome === 'CUSTOMER_ACCEPTED_ALTERNATIVE' || callOutcome === 'CUSTOMER_REJECTED_ALTERNATIVE';

  const runAction = async (action: () => Promise<unknown>) => {
    setIsSubmitting(true);
    setWorkspaceError(null);
    try {
      await action();
      await onRefresh();
      return true;
    } catch (actionError) {
      setWorkspaceError(actionError instanceof Error ? actionError.message : 'Unable to update fleet availability case.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const prepareOffer = async () => {
    if (!resourceId || !preview || !priceIsLower || !preparationConfirmed) return;
    if (discountNeedsAuthorization && !canApproveDiscount) {
      setWorkspaceError('A supervisor must approve the compensation reduction using their authenticated operator account.');
      return;
    }
    await runAction(async () => {
      await customerCareApi.prepareFleetAlternativeOffer({
        caseId: fleetCase.id,
        alternativeTier,
        resourceId,
        clinicalSourceName,
        clinicalNotes,
        discountPercent: Number(discountPercent),
        discountAuthorizedBy: discountNeedsAuthorization ? user?.name : undefined,
        preparedBy: staffName,
      });
    });
  };

  const saveCustomerCall = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!callNotes.trim() || (customerDecision && !customerName.trim())) return;
    if (customerDecision && !verifiedWithCustomer) return;
    await runAction(async () => {
      await customerCareApi.recordFleetAlternativeCall({
        caseId: fleetCase.id,
        outcome: callOutcome,
        notes: callNotes.trim(),
        staffName,
        verifiedWithCustomer: customerDecision ? verifiedWithCustomer : undefined,
        customerName: customerDecision ? customerName.trim() : undefined,
        rejectionReason: callOutcome === 'CUSTOMER_REJECTED_ALTERNATIVE' ? rejectionReason.trim() : undefined,
      });
      setCallNotes('');
      setRejectionReason('');
      setVerifiedWithCustomer(false);
    });
  };

  const escalateCase = async () => {
    if (!escalationNotes.trim()) return;
    setIsEscalating(true);
    setWorkspaceError(null);
    try {
      await customerCareApi.escalateFleetAvailabilityCase(fleetCase.id, staffName, escalationNotes.trim());
      await onRefresh();
      onClose();
    } catch (actionError) {
      setWorkspaceError(actionError instanceof Error ? actionError.message : 'Unable to escalate this case.');
    } finally {
      setIsEscalating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-2 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="fleet-case-title">
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="fleet-case-title" className="font-bold text-slate-900 dark:text-white">Manage fleet case · {fleetCase.bookingReference}</h2>
              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${statusClass(fleetCase.status)}`}>{STATUS_LABELS[fleetCase.status]}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Operational fleet issue · customer approval required before allocation</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close case" className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={17} /></button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-5">
          {workspaceError && (
            <p role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-300">
              {workspaceError}
            </p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Original booking details</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <Detail
                  label="Patient"
                  value={`${booking.patient.name} (${booking.patient.age === 0 ? 'Infant' : `${booking.patient.age}y`})`}
                />
                <Detail label="Customer" value={`${booking.caller.name} · ${booking.caller.phone}`} />
                <Detail label="Original ambulance" value={TIER_LABELS[fleetCase.originalTier]} />
                <Detail label="Original accepted quote" value={`v${fleetCase.originalQuoteVersion} · ${money(originalQuote.total)} · ${originalQuote.status}`} />
                <Detail label="Pickup" value={`${booking.route.pickupAddress}, ${booking.route.pickupCity}`} />
                <Detail label="Destination" value={`${booking.route.destinationHospital}, ${booking.route.destinationCity}`} />
                <Detail label="Requirements" value={[
                  booking.requirements.oxygenRequired ? `O₂ ${booking.requirements.oxygenLpm || ''} LPM` : null,
                  booking.requirements.ventilatorRequired ? 'Ventilator' : null,
                  booking.requirements.doctorRequired ? 'Doctor' : null,
                  booking.requirements.paramedicRequired ? 'Paramedic' : null,
                ].filter(Boolean).join(' · ') || 'No additional support recorded'} />
                <Detail label="Original quotation ID" value={originalQuote.id} />
              </div>
            </section>
            <section className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">Fleet unavailability</h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <Detail label="Reason" value={REASON_LABELS[fleetCase.reason]} />
                <Detail label="Identified" value={new Date(fleetCase.identifiedAt).toLocaleString()} />
                <Detail label="Reported by" value={fleetCase.reportedBy} />
                <Detail label="Assigned Operations staff" value={fleetCase.assignedStaff} />
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{fleetCase.internalNotes}</p>
              <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">This is a service-side issue. Do not classify it as a customer cancellation.</p>
            </section>
          </div>

          {canPrepareOffer && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Alternative ambulance selection</h3>
                <p className="mt-1 text-[11px] text-slate-500">Only available local vehicles that meet recorded equipment and staffing requirements are listed. Clinical suitability must be confirmed by an authorized treating or clinical source.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Alternative category *
                  <select value={alternativeTier} onChange={(event) => {
                    setAlternativeTier(event.target.value as AmbulanceTier);
                    if (fleetCase.status === 'FLEET_UNAVAILABLE') {
                      void runAction(() => customerCareApi.startFleetAlternativeSelection(fleetCase.id, staffName));
                    }
                  }} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                    {ALTERNATIVE_TIERS.map((tier) => <option key={tier} value={tier}>{TIER_LABELS[tier]}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Available vehicle and crew *
                  <select value={resourceId} onChange={(event) => setResourceId(event.target.value)} disabled={isLoadingAlternative || availableResources.length === 0} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 disabled:opacity-50">
                    <option value="">{isLoadingAlternative ? 'Checking availability...' : availableResources.length ? 'Select an available vehicle' : 'No suitable available vehicle'}</option>
                    {availableResources.map((resource) => <option key={resource.id} value={resource.id}>{resource.vehicleNumber} · {resource.baseCity} · {resource.distanceKnown ? `about ${resource.etaMinutes} min away` : 'no GPS yet'} · {resource.driverName}</option>)}
                  </select>
                  {resourceId && availableResources.find((resource) => resource.id === resourceId) && (
                    <span className="mt-1 block font-normal text-slate-500">{availableResources.find((resource) => resource.id === resourceId)?.paramedicName || 'No paramedic recorded for this vehicle'}</span>
                  )}
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Authorized clinical source *
                  <input value={clinicalSourceName} onChange={(event) => setClinicalSourceName(event.target.value)} placeholder="Treating doctor / clinical team" className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-normal" />
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Clinical suitability confirmation *
                  <input value={clinicalNotes} onChange={(event) => setClinicalNotes(event.target.value)} placeholder="Record the confirmation and support needs verified" className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-normal" />
                </label>
              </div>

              {isLoadingAlternative ? (
                <p className="text-xs text-slate-500">Calculating fare using the current price configuration...</p>
              ) : preview ? (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <Detail label="Original accepted quotation" value={money(fleetCase.originalTotal)} />
                    <Detail label={`${TIER_LABELS[alternativeTier]} calculated quotation`} value={money(preview.total)} />
                    <Detail label="Customer savings" value={priceIsLower ? money(fleetCase.originalTotal - preview.total) : 'Offer blocked'} />
                  </div>
                  {(requiresPriceReduction || discountNeedsAuthorization) && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-700 pt-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Authorized compensation reduction (%) *
                        <input type="number" min="0" max="100" step="0.5" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2" />
                      </label>
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Supervisor approval
                        <p className="mt-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-normal">
                          {canApproveDiscount ? `Approval will be recorded under ${user?.name}.` : 'A supervisor must sign in to authorize this reduction. Typing an approver name is not accepted.'}
                        </p>
                      </div>
                    </div>
                  )}
                  {priceIsLower ? (
                    <p className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Original quotation: {money(fleetCase.originalTotal)} · Alternative quotation: {money(preview.total)} · Customer savings: {money(fleetCase.originalTotal - preview.total)}
                    </p>
                  ) : (
                    <p className="mt-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      Alternative price must be lower than the accepted original. Obtain an authorized compensation reduction; an equal or higher offer cannot be prepared.
                    </p>
                  )}
                </div>
              ) : null}

              {!availableResources.length && !isLoadingAlternative && (
                <p className="text-xs text-amber-800 dark:text-amber-300">No clinically compatible vehicle is currently available in the pickup area. Do not send an offer or dispatch an alternative; escalate this case for Operations resolution.</p>
              )}

              {preview && priceIsLower && resourceId && (
                <div className="space-y-3 rounded-lg border border-teal-200 dark:border-teal-900 p-3">
                  <div className="text-xs text-slate-700 dark:text-slate-300">
                    <strong>Offer confirmation:</strong> {TIER_LABELS[fleetCase.originalTier]} {money(fleetCase.originalTotal)} → {TIER_LABELS[alternativeTier]} {money(preview.total)}. Savings: {money(fleetCase.originalTotal - preview.total)}. Reason: requested ambulance fleet unavailable.
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={preparationConfirmed} onChange={(event) => setPreparationConfirmed(event.target.checked)} className="mt-0.5 accent-teal-600" />
                    I confirm the alternative is clinically approved, available, and offered at this reduced price. The customer may decline.
                  </label>
                  <button type="button" onClick={() => void prepareOffer()} disabled={isSubmitting || !preparationConfirmed || !clinicalSourceName.trim() || !clinicalNotes.trim() || (discountNeedsAuthorization && !canApproveDiscount)} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                    {isSubmitting ? 'Preparing...' : 'Prepare Alternative Offer'}
                  </button>
                </div>
              )}
              <button type="button" onClick={() => escalationNotesRef.current?.focus()} className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline">No suitable alternative? Escalate for Operations resolution</button>
            </section>
          )}

          {alternativeQuote && (
            <section className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Alternative offer · quotation v{alternativeQuote.version}</h3>
                  <p className="mt-1 text-[11px] text-slate-500">Prepared by {alternativeQuote.createdBy} · {new Date(alternativeQuote.createdAt).toLocaleString()}</p>
                </div>
                <span className="text-xs font-bold text-teal-800 dark:text-teal-200">{TIER_LABELS[alternativeQuote.ambulanceType]}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Original quotation: {money(fleetCase.originalTotal)} · Alternative quotation: {money(alternativeQuote.total)} · Customer savings: {money(fleetCase.originalTotal - alternativeQuote.total)}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Fleet reason: {REASON_LABELS[fleetCase.reason]}. Clinical approval: {fleetCase.clinicalSuitability?.sourceName} — {fleetCase.clinicalSuitability?.notes}
              </p>
              {alternativeResource && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400">Selected vehicle: {alternativeResource.vehicleNumber} · {alternativeResource.driverName} · {alternativeResource.currentStatus}</p>
              )}
            </section>
          )}

          {isDecisionStatus && alternativeQuote && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Customer contact &amp; consent</h3>
                <p className="mt-1 text-[11px] text-slate-500">An unanswered call leaves the case open. Record a separate call attempt for every retry.</p>
              </div>
              <a href={`tel:${booking.caller.phone}`} className="inline-flex items-center gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 px-3 py-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
                <Phone size={14} /> Call {booking.caller.name} · {booking.caller.phone}
              </a>
              <form onSubmit={saveCustomerCall} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Call outcome *
                    <select value={callOutcome} onChange={(event) => setCallOutcome(event.target.value as FleetCustomerCallOutcome)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                      {CALL_OUTCOMES.map((outcome) => <option key={outcome.value} value={outcome.value}>{outcome.label}</option>)}
                    </select>
                  </label>
                  {customerDecision && (
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Customer confirming decision *
                      <input required value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-normal" />
                    </label>
                  )}
                </div>
                {callOutcome === 'CUSTOMER_REJECTED_ALTERNATIVE' && (
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Rejection reason (optional)
                    <input value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-normal" />
                  </label>
                )}
                {customerDecision && (
                  <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={verifiedWithCustomer} onChange={(event) => setVerifiedWithCustomer(event.target.checked)} className="mt-0.5 accent-teal-600" />
                    I spoke directly with this customer or authorized representative and verified their explicit decision by phone.
                  </label>
                )}
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Call notes *
                  <textarea required rows={2} value={callNotes} onChange={(event) => setCallNotes(event.target.value)} placeholder="Record what was explained and the customer's exact response." className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-normal" />
                </label>
                <button type="submit" disabled={isSubmitting || !callNotes.trim() || (customerDecision && (!customerName.trim() || !verifiedWithCustomer))} className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{isSubmitting ? 'Saving call...' : 'Save call outcome'}</button>
              </form>
              {fleetCase.consent && (
                <div className={`rounded-lg p-3 text-xs ${fleetCase.consent.decision === 'ACCEPTED' ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200' : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'}`}>
                  Customer {fleetCase.consent.decision.toLowerCase()} on {new Date(fleetCase.consent.timestamp).toLocaleString()} · {fleetCase.consent.customerName} · verified by {fleetCase.consent.verifiedBy}. {fleetCase.consent.notes}
                </div>
              )}
            </section>
          )}

          {fleetCase.status === 'ALTERNATIVE_ACCEPTED' && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/30 p-4 space-y-3">
              <p className="text-xs font-semibold text-teal-900 dark:text-teal-200">Explicit customer consent is recorded. The accepted revised quotation is now the booking’s active quotation. No ambulance may be allocated until Operations continues this case.</p>
              <button type="button" disabled={isSubmitting} onClick={async () => {
                const transitioned = await runAction(async () => {
                  await customerCareApi.markFleetAlternativeReadyForAllocation(fleetCase.id, staffName);
                });
                if (transitioned) onContinueToAllocation(booking.id);
              }} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">Continue to allocation</button>
            </div>
          )}

          {fleetCase.status === 'READY_FOR_ALLOCATION' && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-teal-900 dark:text-teal-200">Customer accepted {fleetCase.alternativeTier ? TIER_LABELS[fleetCase.alternativeTier] : 'the alternative'} at {money(fleetCase.revisedTotal || 0)}. Allocation is restricted to the approved alternative tier.</p>
              <button type="button" onClick={() => onContinueToAllocation(booking.id)} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700">Open allocation</button>
            </div>
          )}

          {fleetCase.status === 'CUSTOMER_REJECTED_ALTERNATIVE' && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 space-y-3">
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">Customer rejected the alternative. The booking will not be cancelled until Operations confirms the service-side cancellation below.</p>
              <button type="button" disabled={isSubmitting} onClick={() => void runAction(() => customerCareApi.markFleetAlternativeCancellationPending(fleetCase.id, staffName))} className="rounded-lg border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50">Review cancellation reason</button>
            </div>
          )}

          {fleetCase.status === 'CANCELLATION_PENDING' && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 space-y-3">
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">Cancellation review: requested ambulance fleet unavailability; customer declined the proposed alternative. Final confirmation is required.</p>
              <label className="flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                <input type="checkbox" checked={cancelConfirmed} onChange={(event) => setCancelConfirmed(event.target.checked)} className="mt-0.5 accent-rose-600" />
                Confirm cancellation due to requested ambulance fleet unavailability; customer declined the proposed alternative.
              </label>
              <button type="button" disabled={isSubmitting || !cancelConfirmed} onClick={() => void runAction(() => customerCareApi.cancelFleetAlternativeCase(fleetCase.id, staffName))} className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{isSubmitting ? 'Cancelling...' : 'Confirm fleet-related cancellation'}</button>
            </div>
          )}

          {fleetCase.status === 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-700 dark:text-slate-300">
              Booking cancelled with service-side reason: {fleetCase.cancellationReason}
            </div>
          )}

          {fleetCase.status === 'ESCALATED' && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">Escalated for Operations resolution. No alternative offer or allocation is permitted until an approved resolution is recorded.</div>
          )}

          <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Case history</h3>
              <ol className="space-y-3">
                {fleetCase.history.map((entry) => (
                  <li key={entry.id} className="flex gap-3 text-xs">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-500" />
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{entry.action}</div>
                      <div className="mt-0.5 text-slate-600 dark:text-slate-400">{entry.description}</div>
                      <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">{new Date(entry.timestamp).toLocaleString()} · {entry.actor}</div>
                    </div>
                  </li>
                ))}
              </ol>
              {fleetCase.calls.map((call) => (
                <div key={call.id} className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-3 text-xs">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{CALL_OUTCOMES.find((item) => item.value === call.outcome)?.label || call.outcome}</div>
                  <div className="mt-1 text-slate-600 dark:text-slate-400">{call.notes}{call.rejectionReason ? ` Rejection reason: ${call.rejectionReason}` : ''}</div>
                  <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{new Date(call.timestamp).toLocaleString()} · {call.staffName}</div>
                </div>
              ))}
          </section>

          {['FLEET_UNAVAILABLE', 'ALTERNATIVE_SELECTION_PENDING'].includes(fleetCase.status) && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Escalate without a suitable alternative</h3>
              <textarea ref={escalationNotesRef} rows={2} value={escalationNotes} onChange={(event) => setEscalationNotes(event.target.value)} placeholder="Explain why an alternative cannot be provided." className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs" />
              <button type="button" disabled={isEscalating || !escalationNotes.trim()} onClick={() => void escalateCase()} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50">{isEscalating ? 'Escalating...' : 'Escalate for Operations resolution'}</button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

const Detail: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="min-w-0">
    <div className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
    <div className="mt-0.5 break-words font-medium text-slate-800 dark:text-slate-200">{value}</div>
  </div>
);
