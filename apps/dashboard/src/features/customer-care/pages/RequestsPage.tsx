import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  X,
  Phone,
  ClipboardCheck,
  Eye,
  MoreVertical,
  AlertTriangle,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { CustomerCareBooking } from '../domain/types';
import { StatusBadge } from '../../../components/booking/StatusBadge';
import { EscalationDialog } from '../../../components/booking/EscalationDialog';
import { CancelResolveDialog } from '../../../components/booking/CancelResolveDialog';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { currentStaffName } from '../../../shared/opsServer';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

// Important tabs focused solely on Intake & Verification (quotation stages live in Quotation Management)
type RequestTab = 'ALL' | 'NEW' | 'CALL' | 'VERIFY';

export const RequestsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Tab state synced with URL ?tab=
  const initialTabParam = searchParams.get('tab');
  const getInitialTab = (): RequestTab => {
    if (initialTabParam === 'new') return 'NEW';
    if (initialTabParam === 'call' || initialTabParam === 'waiting') return 'CALL';
    if (initialTabParam === 'verify' || initialTabParam === 'verification') return 'VERIFY';
    return 'ALL';
  };

  // If someone lands with legacy quotation tabs, smoothly redirect to Quotation Management
  useEffect(() => {
    if (initialTabParam === 'quote' || initialTabParam === 'ready') {
      navigate('/ops/ready-for-quote', { replace: true });
    } else if (initialTabParam === 'waiting_customer' || initialTabParam === 'sent') {
      navigate('/ops/quotes/awaiting-customer', { replace: true });
    } else if (initialTabParam === 'accepted') {
      navigate('/ops/quotes/accepted', { replace: true });
    }
  }, [initialTabParam, navigate]);

  const [activeTab, setActiveTab] = useState<RequestTab>(getInitialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [allBookings, setAllBookings] = useState<CustomerCareBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filter drawer state
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [filterPriority, setFilterPriority] = useState<string>(searchParams.get('priority') || 'ALL');
  const [filterService, setFilterService] = useState<string>('ALL');
  const [filterImmediateOnly, setFilterImmediateOnly] = useState(false);
  const [filterOxygenOnly, setFilterOxygenOnly] = useState(false);
  const [filterVentilatorOnly, setFilterVentilatorOnly] = useState(false);

  // Dialogs
  const [selectedBookingForAction, setSelectedBookingForAction] = useState<CustomerCareBooking | null>(null);
  const [isEscalateOpen, setIsEscalateOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  const fetchBookings = async () => {
    setIsLoading(true);
    try {
      const res = await customerCareApi.getBookings({ pageSize: 100 });
      setAllBookings(res.bookings);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useLiveRefresh(() => fetchBookings());
  useEffect(() => {
    fetchBookings();
  }, []);

  // Update tab in URL query
  const handleTabChange = (tab: RequestTab) => {
    setActiveTab(tab);
    const newParams = new URLSearchParams(searchParams);
    if (tab === 'ALL') newParams.delete('tab');
    else if (tab === 'NEW') newParams.set('tab', 'new');
    else if (tab === 'CALL') newParams.set('tab', 'call');
    else if (tab === 'VERIFY') newParams.set('tab', 'verify');
    setSearchParams(newParams);
  };

  // Tab counts for Intake & Verification only
  const tabCounts = useMemo(() => {
    const counts = {
      ALL: 0,
      NEW: 0,
      CALL: 0,
      VERIFY: 0,
    };

    allBookings.forEach((b) => {
      if (b.status === 'NEW') {
        counts.NEW += 1;
        counts.CALL += 1; // a new request is still waiting for its first call
        counts.ALL += 1;
      } else if (b.status === 'CUSTOMER_CARE_CONTACT_PENDING') {
        counts.CALL += 1;
        counts.ALL += 1;
      } else if (b.status === 'VERIFICATION_PENDING' || b.status === 'CUSTOMER_CARE_CONTACTED') {
        counts.VERIFY += 1;
        counts.ALL += 1;
      }
    });

    return counts;
  }, [allBookings]);

  // Filtered & sorted bookings strictly for Intake & Verification
  const filteredBookings = useMemo(() => {
    let list = allBookings.filter(
      (b) =>
        b.status === 'NEW' ||
        b.status === 'CUSTOMER_CARE_CONTACT_PENDING' ||
        b.status === 'CUSTOMER_CARE_CONTACTED' ||
        b.status === 'VERIFICATION_PENDING'
    );

    // Tab filter
    if (activeTab === 'NEW') {
      list = list.filter((b) => b.status === 'NEW');
    } else if (activeTab === 'CALL') {
      list = list.filter((b) => b.status === 'NEW' || b.status === 'CUSTOMER_CARE_CONTACT_PENDING');
    } else if (activeTab === 'VERIFY') {
      list = list.filter(
        (b) => b.status === 'VERIFICATION_PENDING' || b.status === 'CUSTOMER_CARE_CONTACTED'
      );
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (b) =>
          b.patient.name.toLowerCase().includes(q) ||
          b.caller.phone.includes(q) ||
          b.reference.toLowerCase().includes(q) ||
          b.route.pickupAddress.toLowerCase().includes(q) ||
          b.route.destinationHospital.toLowerCase().includes(q)
      );
    }

    // Drawer Filters
    if (filterPriority !== 'ALL') {
      list = list.filter((b) => b.priority === filterPriority);
    }
    if (filterService !== 'ALL') {
      list = list.filter((b) => b.serviceType === filterService);
    }
    if (filterImmediateOnly) {
      list = list.filter((b) => b.timing.isImmediate);
    }
    if (filterOxygenOnly) {
      list = list.filter((b) => b.flags.oxygenRequired);
    }
    if (filterVentilatorOnly) {
      list = list.filter((b) => b.flags.ventilatorRequired);
    }

    // Sort: Urgent first, then longest waiting
    return list.sort((a, b) => {
      const aUrgent = a.priority === 'CRITICAL' || a.flags.isUrgent;
      const bUrgent = b.priority === 'CRITICAL' || b.flags.isUrgent;
      if (aUrgent && !bUrgent) return -1;
      if (!aUrgent && bUrgent) return 1;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [
    allBookings,
    activeTab,
    searchQuery,
    filterPriority,
    filterService,
    filterImmediateOnly,
    filterOxygenOnly,
    filterVentilatorOnly,
  ]);

  const getWaitTime = (b: CustomerCareBooking) => {
    const diffMs = Date.now() - new Date(b.createdAt).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return '< 1m';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  };

  const hasActiveFilters =
    filterPriority !== 'ALL' ||
    filterService !== 'ALL' ||
    filterImmediateOnly ||
    filterOxygenOnly ||
    filterVentilatorOnly;

  const clearFilters = () => {
    setFilterPriority('ALL');
    setFilterService('ALL');
    setFilterImmediateOnly(false);
    setFilterOxygenOnly(false);
    setFilterVentilatorOnly(false);
  };

  // Primary action button based on Intake & Verification workflow
  const renderActionButton = (b: CustomerCareBooking) => {
    if (b.status === 'NEW' || b.status === 'CUSTOMER_CARE_CONTACT_PENDING') {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/ops/bookings/${b.id}/verify`);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs whitespace-nowrap"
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
            navigate(`/ops/bookings/${b.id}/verify`);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs whitespace-nowrap"
        >
          <ClipboardCheck size={13} />
          <span>Continue verification</span>
        </button>
      );
    }

    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          navigate(`/ops/bookings/${b.id}`);
        }}
        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
      >
        <Eye size={13} />
        <span>Open</span>
      </button>
    );
  };

  return (
    <div className="space-y-4 max-w-[1200px] mx-auto pb-12">
      {/* Header & Tabs */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Requests
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Intake and verification queue · New customer requests requiring caller contact and operational verification
            </p>
          </div>
        </div>

        {/* Clean, Focused Tabs: All · New · Call · Verify */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
          {[
            { id: 'ALL', label: 'All', count: tabCounts.ALL },
            { id: 'NEW', label: 'New', count: tabCounts.NEW },
            { id: 'CALL', label: 'Call', count: tabCounts.CALL },
            { id: 'VERIFY', label: 'Verify', count: tabCounts.VERIFY },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id as RequestTab)}
              className={`px-3 py-2 rounded-lg whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11px] px-1.5 py-0.2 rounded-full tabular-nums ${
                  activeTab === tab.id
                    ? 'bg-teal-200/60 dark:bg-teal-900 text-teal-900 dark:text-teal-100 font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Helper bar pointing to Quotation Management */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Looking for quotation stages? Go to <strong className="text-slate-700 dark:text-slate-300">Quotation Management</strong>:
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/ops/ready-for-quote')}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Ready for Quote</span>
              <ArrowRight size={12} />
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              onClick={() => navigate('/ops/quotes/awaiting-customer')}
              className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Awaiting Customer</span>
              <ArrowRight size={12} />
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              onClick={() => navigate('/ops/quotes/accepted')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Accepted Quotes</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filters Controls */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search patient, phone, address..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-teal-500 text-slate-900 dark:text-slate-100 shadow-2xs"
          />
        </div>

        <button
          onClick={() => setIsFilterDrawerOpen(true)}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer shadow-2xs ${
            hasActiveFilters
              ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border-teal-300'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal size={13} />
          <span>Filters</span>
          {hasActiveFilters && (
            <span className="w-2 h-2 rounded-full bg-teal-600" />
          )}
        </button>
      </div>

      {/* Main Clean Table */}
      {isLoading ? (
        <LoadingState message="Loading requests..." rows={6} />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title="No requests in this view"
          description="There are currently no active intake or verification requests matching the selected tab or filter criteria."
          onAction={hasActiveFilters ? clearFilters : undefined}
          actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
        />
      ) : (
        <div className="bg-surface text-fg rounded-xl border border-line shadow-sm overflow-hidden">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/20">
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">From → To</th>
                  <th className="py-3 px-4">Wait Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBookings.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => navigate(`/ops/bookings/${b.id}`)}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors h-16 group"
                  >
                    {/* Patient */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {b.priority === 'CRITICAL' && (
                          <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" title="Urgent case" />
                        )}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {b.patient.name}, {b.patient.age}y
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {b.reference} · {b.serviceType}
                      </div>
                    </td>

                    {/* From -> To */}
                    <td className="py-3 px-4 max-w-xs truncate text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {b.route.pickupCity}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 mx-1.5">→</span>
                      <span className="truncate">
                        {b.route.destinationHospital}
                      </span>
                    </td>

                    {/* Wait Time */}
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {getWaitTime(b)}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={b.status} />
                    </td>

                    {/* Action Button & ⋯ menu */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {renderActionButton(b)}

                        {/* Secondary ⋯ menu */}
                        <div className="relative">
                          <button
                            aria-label="More actions"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenDropdownId(openDropdownId === b.id ? null : b.id);
                            }}
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                          >
                            <MoreVertical size={16} />
                          </button>

                          {openDropdownId === b.id && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-full mt-1 w-36 bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 z-50 p-1 text-xs"
                            >
                              <button
                                onClick={() => {
                                  setSelectedBookingForAction(b);
                                  setIsEscalateOpen(true);
                                  setOpenDropdownId(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer flex items-center gap-1.5"
                              >
                                <AlertTriangle size={13} />
                                <span>Escalate</span>
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedBookingForAction(b);
                                  setIsCancelOpen(true);
                                  setOpenDropdownId(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer flex items-center gap-1.5"
                              >
                                <XCircle size={13} />
                                <span>Cancel</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredBookings.map((b) => (
              <div
                key={b.id}
                onClick={() => navigate(`/ops/bookings/${b.id}`)}
                className="p-4 space-y-2.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {b.priority === 'CRITICAL' && (
                      <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                    )}
                    <span className="font-semibold text-slate-900 dark:text-white text-sm">
                      {b.patient.name}, {b.patient.age}y
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {getWaitTime(b)}
                  </span>
                </div>

                <div className="text-xs text-slate-500 truncate">
                  {b.route.pickupCity} → {b.route.destinationHospital}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <StatusBadge status={b.status} />
                  {renderActionButton(b)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Side Panel / Drawer */}
      {isFilterDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/30 backdrop-blur-xs flex justify-end animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Filter Requests
                </h3>
                <button
                  aria-label="Close"
                  onClick={() => setIsFilterDrawerOpen(false)}
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Priority Filter */}
              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Priority
                </label>
                <select
                  aria-label="Priority"
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="ALL">All Priorities</option>
                  <option value="CRITICAL">Critical / Urgent Only</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Routine</option>
                </select>
              </div>

              {/* Service Category */}
              <div className="space-y-1.5 text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Ambulance Service Type
                </label>
                <select
                  aria-label="Ambulance Service Type"
                  value={filterService}
                  onChange={(e) => setFilterService(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  <option value="ALL">All Services</option>
                  <option value="ALS">Advanced Life Support (ALS)</option>
                  <option value="BLS">Basic Life Support (BLS)</option>
                  <option value="PEDIATRIC">Pediatric / Neonatal</option>
                  <option value="PATIENT_TRANSPORT">Patient Transport</option>
                </select>
              </div>

              {/* Checkboxes */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterImmediateOnly}
                    onChange={(e) => setFilterImmediateOnly(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <span>Immediate dispatch cases only</span>
                </label>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterOxygenOnly}
                    onChange={(e) => setFilterOxygenOnly(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <span>Oxygen therapy required</span>
                </label>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterVentilatorOnly}
                    onChange={(e) => setFilterVentilatorOnly(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500"
                  />
                  <span>Ventilator required</span>
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={clearFilters}
                className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(false)}
                className="px-5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl cursor-pointer"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Escalation Dialog */}
      {selectedBookingForAction && (
        <EscalationDialog
          booking={selectedBookingForAction}
          isOpen={isEscalateOpen}
          onClose={() => {
            setIsEscalateOpen(false);
            setSelectedBookingForAction(null);
          }}
          onConfirm={async (reason, severity) => {
            await customerCareApi.escalateBooking(selectedBookingForAction.id, reason, severity, currentStaffName());
            fetchBookings();
          }}
        />
      )}

      {/* Cancel Dialog */}
      {selectedBookingForAction && (
        <CancelResolveDialog
          booking={selectedBookingForAction}
          isOpen={isCancelOpen}
          onClose={() => {
            setIsCancelOpen(false);
            setSelectedBookingForAction(null);
          }}
          onConfirm={async (reason) => {
            await customerCareApi.cancelBooking(selectedBookingForAction.id, reason, currentStaffName());
            fetchBookings();
          }}
        />
      )}
    </div>
  );
};
