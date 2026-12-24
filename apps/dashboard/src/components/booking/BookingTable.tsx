import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Filter,
  RotateCcw,
  Phone,
  ClipboardCheck,
  Send,
  Eye,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArrowUpDown,
  SlidersHorizontal,
} from 'lucide-react';
import { CustomerCareBooking, BookingFilters, BookingStatus, PriorityLevel, IntakeSource } from '../../features/customer-care/domain/types';
import { StatusBadge } from './StatusBadge';
import { PriorityBadge } from './PriorityBadge';
import { getIntakeSourceLabel } from '../../features/customer-care/domain/statusMapping';

interface BookingTableProps {
  bookings: CustomerCareBooking[];
  total: number;
  filters: BookingFilters;
  onFilterChange: (filters: BookingFilters) => void;
  isLoading?: boolean;
  title?: string;
  defaultStatusLock?: BookingStatus;
}

export const BookingTable: React.FC<BookingTableProps> = ({
  bookings,
  total,
  filters,
  onFilterChange,
  isLoading = false,
  title,
  defaultStatusLock,
}) => {
  const navigate = useNavigate();
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Calculate elapsed time from persisted createdAt
  const getWaitingTime = (createdAt: string) => {
    const diffMs = Date.now() - new Date(createdAt).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return '< 1 min';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  };

  const isOldWaiting = (createdAt: string) => {
    const diffMs = Date.now() - new Date(createdAt).getTime();
    return diffMs > 20 * 60000; // > 20 minutes waiting
  };

  const handleResetFilters = () => {
    onFilterChange({
      search: '',
      status: defaultStatusLock || 'ALL',
      priority: 'ALL',
      intakeSource: 'ALL',
      isImmediate: undefined,
      flagIcu: false,
      flagVentilator: false,
      flagOxygen: false,
      flagPediatric: false,
      page: 1,
      pageSize: 10,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  };

  const totalPages = Math.ceil(total / (filters.pageSize || 10)) || 1;
  const currentPage = filters.page || 1;

  // Determine single status-aware primary action button
  const renderPrimaryAction = (b: CustomerCareBooking) => {
    if (b.status === 'NEW' || b.status === 'CUSTOMER_CARE_CONTACT_PENDING') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/staff/customer-care/bookings/${b.id}/verify`);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0"
        >
          <Phone size={13} />
          <span>Call now</span>
        </button>
      );
    }

    if (b.status === 'CUSTOMER_CARE_CONTACTED' || b.status === 'VERIFICATION_PENDING') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/staff/customer-care/bookings/${b.id}/verify`);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0"
        >
          <ClipboardCheck size={13} />
          <span>Verify details</span>
        </button>
      );
    }

    if (b.status === 'VERIFIED') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/staff/customer-care/bookings/${b.id}/handover`);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer shadow-xs whitespace-nowrap shrink-0"
        >
          <Send size={13} />
          <span>Send to Team Lead</span>
        </button>
      );
    }

    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          navigate(`/staff/customer-care/bookings/${b.id}`);
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Eye size={13} />
        <span>View 360</span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Title & Filter Bar */}
      <div className="bg-surface text-fg p-5 rounded-xl border border-line shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          {title && (
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-fg">{title}</h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {total} cases
              </span>
            </div>
          )}

          {/* Quick Search */}
          <div className="relative w-full md:w-72">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={filters.search || ''}
              onChange={(e) => onFilterChange({ ...filters, search: e.target.value, page: 1 })}
              placeholder="Search reference, patient, phone..."
              className="w-full min-h-11 pl-9 pr-3 py-1.5 text-base bg-surface border border-line-strong rounded-lg text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                showAdvancedFilters
                  ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>Filters</span>
            </button>

            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Reset all filters"
            >
              <RotateCcw size={12} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Advanced Filters Expandable Drawer */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {/* Priority Filter */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Priority</label>
              <select
                aria-label="Priority"
                value={filters.priority || 'ALL'}
                onChange={(e) => onFilterChange({ ...filters, priority: e.target.value as any, page: 1 })}
                className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs"
              >
                <option value="ALL">All Priorities</option>
                <option value="CRITICAL">Critical Emergency</option>
                <option value="HIGH">High Priority</option>
                <option value="MEDIUM">Medium Priority</option>
                <option value="LOW">Routine Transfer</option>
              </select>
            </div>

            {/* Intake Source */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Intake Source</label>
              <select
                aria-label="Intake Source"
                value={filters.intakeSource || 'ALL'}
                onChange={(e) => onFilterChange({ ...filters, intakeSource: e.target.value as any, page: 1 })}
                className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs"
              >
                <option value="ALL">All Sources</option>
                <option value="CUSTOMER_APP">Customer App</option>
                <option value="PHONE_CALL">Direct Phone Call</option>
                <option value="CHAT">Chat Assistant</option>
                <option value="HOSPITAL_PORTAL">Hospital Referral</option>
              </select>
            </div>

            {/* Timing */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Dispatch Timing</label>
              <select
                aria-label="Dispatch Timing"
                value={filters.isImmediate === undefined ? 'ALL' : filters.isImmediate ? 'IMMEDIATE' : 'SCHEDULED'}
                onChange={(e) => {
                  const val = e.target.value;
                  onFilterChange({
                    ...filters,
                    isImmediate: val === 'ALL' ? undefined : val === 'IMMEDIATE',
                    page: 1,
                  });
                }}
                className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 text-xs"
              >
                <option value="ALL">All Timings</option>
                <option value="IMMEDIATE">Immediate</option>
                <option value="SCHEDULED">Scheduled</option>
              </select>
            </div>

            {/* Support Flags */}
            <div className="col-span-2 sm:col-span-3 flex flex-wrap items-center gap-3 pt-2">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(filters.flagOxygen)}
                  onChange={(e) => onFilterChange({ ...filters, flagOxygen: e.target.checked, page: 1 })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Oxygen Required</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(filters.flagVentilator)}
                  onChange={(e) => onFilterChange({ ...filters, flagVentilator: e.target.checked, page: 1 })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Ventilator</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(filters.flagIcu)}
                  onChange={(e) => onFilterChange({ ...filters, flagIcu: e.target.checked, page: 1 })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>ICU Doctor</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(filters.flagPediatric)}
                  onChange={(e) => onFilterChange({ ...filters, flagPediatric: e.target.checked, page: 1 })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Pediatric</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden lg:block bg-surface text-fg rounded-xl border border-line shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-app-bg border-b border-line text-xs font-bold text-fg-muted uppercase tracking-wider">
                <th className="py-3 px-3.5 whitespace-nowrap">Reference</th>
                <th className="py-3 px-3 whitespace-nowrap">Submitted & Waiting</th>
                <th className="py-3 px-3 whitespace-nowrap">Source</th>
                <th className="py-3 px-3 whitespace-nowrap">Priority</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Patient & Caller</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Route (Pickup → Drop)</th>
                <th className="py-3 px-3 whitespace-nowrap">Timing</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Status</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bookings.map((b) => (
                <tr
                  key={b.id}
                  onClick={() => navigate(`/staff/customer-care/bookings/${b.id}`)}
                  className="hover:bg-surface-hover cursor-pointer transition-colors group"
                >
                  {/* Reference */}
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-400 group-hover:underline">
                      {b.reference}
                    </span>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-medium">
                      {b.serviceType}
                    </div>
                  </td>

                  {/* Submitted & Waiting */}
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      <Clock size={12} className={isOldWaiting(b.createdAt) ? 'text-red-500' : 'text-slate-500 dark:text-slate-400'} />
                      <span className={isOldWaiting(b.createdAt) ? 'text-red-600 dark:text-red-400 font-bold' : ''}>
                        {getWaitingTime(b.createdAt)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(b.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>

                  {/* Source */}
                  <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    <span className="text-[11px] font-medium">
                      {getIntakeSourceLabel(b.intakeSource)}
                    </span>
                  </td>

                  {/* Priority */}
                  <td className="py-3 px-3 whitespace-nowrap">
                    <PriorityBadge priority={b.priority} source={b.prioritySource} />
                  </td>

                  {/* Patient & Caller */}
                  <td className="py-3 px-3.5 max-w-[200px]">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {b.patient.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Caller: {b.caller.name} ({b.caller.phone})
                    </div>
                  </td>

                  {/* Route */}
                  <td className="py-3 px-3.5 max-w-[240px]">
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate" title={b.route.pickupAddress}>
                      From: {b.route.pickupAddress}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={b.route.destinationHospital}>
                      To: {b.route.destinationHospital} ({b.route.distanceKm} km)
                    </div>
                  </td>

                  {/* Timing */}
                  <td className="py-3 px-3 whitespace-nowrap">
                    {b.timing.isImmediate ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Immediate
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        Scheduled
                      </span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <StatusBadge status={b.status} />
                  </td>

                  {/* Primary Action Button */}
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    {renderPrimaryAction(b)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="lg:hidden space-y-3">
        {bookings.map((b) => (
          <div
            key={b.id}
            onClick={() => navigate(`/staff/customer-care/bookings/${b.id}`)}
            className="bg-surface text-fg p-4 rounded-xl border border-line shadow-sm space-y-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm text-teal-700 dark:text-teal-400">
                  {b.reference}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 uppercase font-medium">
                  {b.serviceType}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                <Clock size={12} className={isOldWaiting(b.createdAt) ? 'text-red-500' : 'text-slate-500 dark:text-slate-400'} />
                <span className={isOldWaiting(b.createdAt) ? 'text-red-600 font-bold' : ''}>
                  Waiting {getWaitingTime(b.createdAt)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <PriorityBadge priority={b.priority} source={b.prioritySource} />
              <StatusBadge status={b.status} />
            </div>

            <div className="text-xs space-y-1">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Patient: </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {b.patient.name} ({b.patient.age}y, {b.patient.gender})
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-400 truncate">
                <span className="text-slate-500 dark:text-slate-400">Route: </span>
                {b.route.pickupAddress} → {b.route.destinationHospital}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-medium">
                {getIntakeSourceLabel(b.intakeSource)} · {b.timing.isImmediate ? 'Immediate' : 'Scheduled'}
              </span>
              {renderPrimaryAction(b)}
            </div>
          </div>
        ))}
      </div>

      {/* Pagination Bar */}
      <div className="flex items-center justify-between px-2 py-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
        <div className="tabular-nums">
          Showing <span className="font-semibold text-slate-800 dark:text-slate-200">{bookings.length}</span> of{' '}
          <span className="font-semibold text-slate-800 dark:text-slate-200">{total}</span> cases
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onFilterChange({ ...filters, page: Math.max(1, currentPage - 1) })}
            disabled={currentPage <= 1 || isLoading}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="tabular-nums px-2 font-medium">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => onFilterChange({ ...filters, page: Math.min(totalPages, currentPage + 1) })}
            disabled={currentPage >= totalPages || isLoading}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
