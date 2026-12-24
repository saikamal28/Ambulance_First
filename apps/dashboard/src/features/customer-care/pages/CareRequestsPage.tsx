import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Filter,
  RefreshCw,
  HeartHandshake,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Calendar,
  MapPin,
  User,
} from 'lucide-react';
import { CustomerCareBooking } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const CareRequestsPage: React.FC = () => {
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<CustomerCareBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [elapsedMinutes, setElapsedMinutes] = useState(0);

  // Filters
  const [activeTab, setActiveTab] = useState<'ALL' | 'HOME_SERVICE' | 'REHABILITATION'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const loadData = async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await customerCareApi.getCareRequests();
      setBookings(data);
      setElapsedMinutes(0);
    } catch (err: any) {
      setError(err?.message || 'Failed to load care bookings.');
    } finally {
      setLoading(false);
      setRefreshing(false);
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

  // Counts for tabs
  const tabCounts = useMemo(() => {
    const all = bookings.length;
    const home = bookings.filter(
      (b) => b.serviceType === 'HOME_SERVICE' || b.careRequest?.category === 'HOME_SERVICE'
    ).length;
    const rehab = bookings.filter(
      (b) => b.serviceType === 'REHABILITATION' || b.careRequest?.category === 'REHABILITATION'
    ).length;
    return { all, home, rehab };
  }, [bookings]);

  // Filtering and sorting
  const filteredBookings = useMemo(() => {
    return bookings
      .filter((b) => {
        if (b.careRequest?.providerRecovery) return false;
        // Tab filter
        const isHome = b.serviceType === 'HOME_SERVICE' || b.careRequest?.category === 'HOME_SERVICE';
        const isRehab = b.serviceType === 'REHABILITATION' || b.careRequest?.category === 'REHABILITATION';

        if (activeTab === 'HOME_SERVICE' && !isHome) return false;
        if (activeTab === 'REHABILITATION' && !isRehab) return false;

        // Status filter
        if (statusFilter !== 'ALL') {
          const st = b.careRequest?.status;
          if (st !== statusFilter) return false;
        }

        // Search filter: reference, patient, requester, phone, service
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchRef = b.reference.toLowerCase().includes(q);
          const matchPatient = b.patient.name.toLowerCase().includes(q);
          const matchCaller = b.caller.name.toLowerCase().includes(q);
          const matchPhone =
            b.caller.phone.replace(/[^0-9]/g, '').includes(q.replace(/[^0-9]/g, '')) ||
            b.caller.phone.toLowerCase().includes(q);
          const matchService =
            b.careRequest?.preferredSpecialty?.toLowerCase().includes(q) ||
            b.patient.conditionSummary?.toLowerCase().includes(q);

          if (!matchRef && !matchPatient && !matchCaller && !matchPhone && !matchService) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        // Sort: "Needs attention" first, then newest
        const aIsAttention = a.careRequest?.status === 'EXCEPTION';
        const bIsAttention = b.careRequest?.status === 'EXCEPTION';
        if (aIsAttention && !bIsAttention) return -1;
        if (!aIsAttention && bIsAttention) return 1;

        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [bookings, activeTab, statusFilter, searchTerm]);

  const providerCancelledBookings = useMemo(() => {
    return bookings.filter((booking) => {
      if (!booking.careRequest?.providerRecovery) return false;
      const isHome = booking.serviceType === 'HOME_SERVICE' || booking.careRequest.category === 'HOME_SERVICE';
      if (activeTab === 'HOME_SERVICE' && !isHome) return false;
      if (activeTab === 'REHABILITATION' && isHome) return false;
      if (!searchTerm.trim()) return true;
      const query = searchTerm.toLowerCase();
      return [
        booking.reference,
        booking.patient.name,
        booking.caller.name,
        booking.caller.phone,
        booking.careRequest.providerRecovery.cancelledProviderName,
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [bookings, activeTab, searchTerm]);

  // Pagination
  const totalPages = Math.ceil(filteredBookings.length / pageSize) || 1;
  const paginatedBookings = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBookings.slice(start, start + pageSize);
  }, [filteredBookings, currentPage, pageSize]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, statusFilter, searchTerm]);

  const handleResetFilters = () => {
    setActiveTab('ALL');
    setStatusFilter('ALL');
    setSearchTerm('');
    setCurrentPage(1);
  };

  const hasActiveFilters = activeTab !== 'ALL' || statusFilter !== 'ALL' || Boolean(searchTerm.trim());

  // Helper for status dot and text
  const getStatusInfo = (status?: string) => {
    switch (status) {
      case 'PENDING_VERIFICATION':
        return { text: 'Being verified', dot: 'bg-amber-500' };
      case 'READY_FOR_OFFER':
        return { text: 'Waiting for Operations', dot: 'bg-teal-500' };
      case 'OFFERED':
        return { text: 'Waiting for provider reply', dot: 'bg-amber-500' };
      case 'SCHEDULED':
        return { text: 'Visit scheduled', dot: 'bg-emerald-500' };
      case 'COMPLETED':
        return { text: 'Completed', dot: 'bg-emerald-600' };
      case 'EXCEPTION':
        return { text: 'Needs attention', dot: 'bg-red-500' };
      default:
        return { text: 'Status under review', dot: 'bg-slate-400' };
    }
  };

  const getAreaName = (pickupAddress: string) => {
    const parts = pickupAddress.split(',');
    if (parts.length >= 2) {
      return parts[parts.length - 2].trim();
    }
    return pickupAddress.trim();
  };

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-16">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Home Care & Rehab Bookings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            View-only oversight. Home Care bookings route directly to the selected eligible provider; Operations does not assign or schedule routine care.
          </p>
        </div>

        <button
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer self-start sm:self-auto py-1"
        >
          <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
          <span>
            {refreshing
              ? 'Refreshing...'
              : elapsedMinutes === 0
              ? 'Updated just now'
              : `Updated ${elapsedMinutes}m ago`}
          </span>
        </button>
      </div>

      {/* 2. Tabs + Filters + Search Bar */}
      <div className="bg-surface text-fg rounded-xl border border-line p-3 space-y-3 shadow-sm">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Tabs */}
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800/60 p-1 rounded-xl self-start">
            <button
              onClick={() => setActiveTab('ALL')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              All ({tabCounts.all})
            </button>
            <button
              onClick={() => setActiveTab('HOME_SERVICE')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'HOME_SERVICE'
                  ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Home Care ({tabCounts.home})
            </button>
            <button
              onClick={() => setActiveTab('REHABILITATION')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'REHABILITATION'
                  ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Rehab ({tabCounts.rehab})
            </button>
          </div>

          {/* Search and Status Dropdown */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400" />
              <input
                type="text"
                placeholder="Search reference, patient, service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Filter size={13} className="text-slate-500 dark:text-slate-400" />
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 cursor-pointer focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-teal-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_VERIFICATION">Being verified</option>
                <option value="READY_FOR_OFFER">Waiting for Operations</option>
                <option value="OFFERED">Waiting for provider reply</option>
                <option value="SCHEDULED">Visit scheduled</option>
                <option value="COMPLETED">Completed</option>
                <option value="EXCEPTION">Needs attention</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="text-xs text-teal-600 hover:text-teal-800 hover:underline px-1 cursor-pointer font-medium"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {providerCancelledBookings.length > 0 && (
        <section className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/20 overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-red-200 dark:border-red-900">
            <div>
              <h2 className="text-sm font-bold text-red-800 dark:text-red-300">
                Provider Cancelled · Call Customer
              </h2>
              <p className="text-xs text-red-700/80 dark:text-red-300/80">
                {providerCancelledBookings.length} booking{providerCancelledBookings.length === 1 ? '' : 's'} need a replacement provider.
              </p>
            </div>
            <span className="rounded-full bg-red-100 dark:bg-red-900 px-2.5 py-1 text-xs font-bold text-red-800 dark:text-red-200">
              {providerCancelledBookings.length}
            </span>
          </div>
          <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {providerCancelledBookings.map((booking) => {
              const recovery = booking.careRequest?.providerRecovery;
              if (!recovery) return null;
              return (
                <article
                  key={booking.id}
                  className="rounded-lg border border-red-100 dark:border-red-900/70 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{booking.patient.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{booking.reference}</p>
                    </div>
                    <span className="rounded-full bg-red-50 dark:bg-red-950 px-2 py-1 text-[10px] font-bold text-red-700 dark:text-red-300">
                      PROVIDER CANCELLED
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Cancelled provider: <strong>{recovery.cancelledProviderName}</strong>
                  </p>
                  <a
                    href={`tel:${booking.caller.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    <span aria-hidden="true">☎</span>
                    Call {booking.caller.name} · {booking.caller.phone}
                  </a>
                  <button
                    onClick={() => navigate(`/ops/care/bookings/${booking.id}`)}
                    className="block w-full rounded-lg bg-teal-700 hover:bg-teal-800 px-3 py-2 text-xs font-semibold text-white"
                  >
                    Call & choose replacement
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Bookings Content */}
      {loading ? (
        <div className="bg-surface text-fg rounded-xl border border-line p-8 space-y-4 shadow-sm">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 bg-slate-100 dark:bg-slate-800 animate-pulse rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900 p-8 text-center space-y-3">
          <AlertCircle size={32} className="mx-auto text-red-500" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Unable to load care bookings</h3>
          <p className="text-xs text-slate-500">{error}</p>
          <button
            onClick={() => loadData(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="bg-surface text-fg rounded-xl border border-line p-12 text-center space-y-3 shadow-sm">
          <HeartHandshake size={36} className="mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {hasActiveFilters ? 'No results found' : 'No care bookings yet'}
          </h3>
          <p className="text-xs text-slate-500">
            {hasActiveFilters
              ? 'Try modifying your search query or status filter.'
              : 'New Home Care and Rehabilitation requests will appear here.'}
          </p>
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="px-3.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg cursor-pointer transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="bg-surface text-fg rounded-xl border border-line overflow-hidden shadow-sm">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/75 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Place</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedBookings.map((b) => {
                  const care = b.careRequest;
                  const isHomeCare = b.serviceType === 'HOME_SERVICE' || care?.category === 'HOME_SERVICE';
                  const serviceCategoryLabel = isHomeCare ? 'Home Care' : 'Rehab';
                  const specialty = care?.preferredSpecialty || (isHomeCare ? 'General Home Care' : 'Rehabilitation Facility');
                  const area = getAreaName(b.route.pickupAddress);
                  const dateTimeLabel = care?.visitSlot
                    ? `${care.visitDate ? `${care.visitDate} · ` : ''}${care.visitSlot}`
                    : care?.visitDate || 'Not scheduled yet';
                  const providerName = care?.clinicianName || care?.selectedProviderName || 'Not assigned yet';
                  const providerOrg = care?.clinicianName ? care?.selectedProviderName : undefined;
                  const statusInfo = care?.providerRecovery
                    ? { text: 'Provider cancelled · Operations action', dot: 'bg-red-500' }
                    : getStatusInfo(care?.status);
                  const consentMissing = care?.consent?.hasExplicitConsent === false;

                  return (
                    <tr
                      key={b.id}
                      className="h-[68px] hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      {/* Patient */}
                      <td className="py-3 px-4 min-w-[170px]">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {b.patient.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {b.patient.age}y · {b.patient.gender} · {b.reference}
                        </div>
                      </td>

                      {/* Service */}
                      <td className="py-3 px-4 min-w-[190px]">
                        <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                          {serviceCategoryLabel}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300 truncate max-w-[200px]" title={specialty}>
                          {specialty}
                        </div>
                      </td>

                      {/* Place */}
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="text-slate-800 dark:text-slate-200 font-medium truncate max-w-[150px]">
                          {area}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {b.route.pickupCity}
                        </div>
                      </td>

                      {/* Date & Time */}
                      <td className="py-3 px-4 min-w-[160px]">
                        <div className="text-slate-700 dark:text-slate-300 font-medium">
                          {dateTimeLabel}
                        </div>
                      </td>

                      {/* Provider */}
                      <td className="py-3 px-4 min-w-[170px]">
                        <div className="text-slate-800 dark:text-slate-200 font-medium truncate max-w-[180px]">
                          {providerName}
                        </div>
                        {providerOrg && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">{providerOrg}</div>
                        )}
                      </td>

                      {/* Status + Badges (max 2 badges) */}
                      <td className="py-3 px-4 min-w-[180px]">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dot}`} />
                            <span>{statusInfo.text}</span>
                          </span>
                          {consentMissing && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              Consent pending
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => navigate(`/ops/care/bookings/${b.id}`)}
                          className="px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/80 rounded-lg transition-colors cursor-pointer"
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards View */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {paginatedBookings.map((b) => {
              const care = b.careRequest;
              const isHomeCare = b.serviceType === 'HOME_SERVICE' || care?.category === 'HOME_SERVICE';
              const serviceCategoryLabel = isHomeCare ? 'Home Care' : 'Rehab';
              const specialty = care?.preferredSpecialty || (isHomeCare ? 'General Home Care' : 'Rehab Facility');
              const statusInfo = care?.providerRecovery
                ? { text: 'Provider cancelled · Operations action', dot: 'bg-red-500' }
                : getStatusInfo(care?.status);
              const consentMissing = care?.consent?.hasExplicitConsent === false;

              return (
                <div key={b.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {b.patient.name} ({b.patient.age}y · {b.patient.gender})
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {b.reference} · {b.route.pickupCity}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold shrink-0">
                      <span className={`w-2 h-2 rounded-full ${statusInfo.dot}`} />
                      <span>{statusInfo.text}</span>
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <div>
                      <span className="font-semibold text-teal-700 dark:text-teal-400">{serviceCategoryLabel}:</span>{' '}
                      {specialty}
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Provider:</span>{' '}
                      {care?.clinicianName
                        ? `${care.clinicianName}${care.selectedProviderName ? ` (${care.selectedProviderName})` : ''}`
                        : care?.selectedProviderName || 'Not assigned yet'}
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Date/Time:</span>{' '}
                      {care?.visitSlot || care?.visitDate || 'Not scheduled yet'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {consentMissing ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                        Consent pending
                      </span>
                    ) : (
                      <span />
                    )}

                    <button
                      onClick={() => navigate(`/ops/care/bookings/${b.id}`)}
                      className="px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg cursor-pointer"
                    >
                      View details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
            <div>
              Showing{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * pageSize + 1}
              </strong>{' '}
              to{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {Math.min(currentPage * pageSize, filteredBookings.length)}
              </strong>{' '}
              of{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {filteredBookings.length}
              </strong>{' '}
              bookings
            </div>

            <div className="flex items-center gap-1">
              <button
                aria-label="Previous page"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2 font-medium">
                {currentPage} / {totalPages}
              </span>
              <button
                aria-label="Next page"
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
