import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, FileSpreadsheet, Eye, ChevronRight } from 'lucide-react';
import { FilterBar } from '../../components/data-display/FilterBar';
import { Pagination } from '../../components/data-display/FilterBar';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { EmptyState, ErrorState } from '../../components/feedback/FeedbackStates';
import { TableLoadingSkeleton } from '../../components/feedback/LoadingState';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { Booking } from '../../types';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const BOOKING_COLUMNS: CsvColumn<Booking>[] = [
  { header: 'Booking Ref', value: (b) => b.id },
  { header: 'Service Category', value: (b) => b.serviceCategory },
  { header: 'Customer Summary', value: (b) => b.customerSummary },
  { header: 'Pickup', value: (b) => b.pickupRegion },
  { header: 'Destination', value: (b) => b.destinationRegion },
  { header: 'Distance (km)', value: (b) => b.distanceKm },
  { header: 'Requested', value: (b) => b.requestedDate },
  { header: 'Booking Status', value: (b) => b.bookingStatusRaw ?? b.bookingStatus },
  { header: 'Quotation Status', value: (b) => b.quotationStatus },
  { header: 'Quoted Amount (INR)', value: (b) => b.quotationAmount },
  { header: 'Customer Decision', value: (b) => b.quotationDecision },
  { header: 'Trip Status', value: (b) => b.tripStatus },
  { header: 'Ambulance', value: (b) => b.assignedAmbulanceId },
  { header: 'Driver', value: (b) => b.assignedDriverName },
];

export const BookingsListPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';

  const { config, refreshData } = usePrototype();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isLoading, setIsLoading] = useState(true);

  const live = useLiveVersion();

  useEffect(() => {
    let isMounted = true;
    const fetch = async () => {
      try {
        const data = await mockApi.getBookings();
        if (isMounted) {
          setBookings(data);
          setIsLoading(false);
        }
      } catch (err) {
        if (isMounted) setIsLoading(false);
      }
    };
    fetch();
    return () => {
      isMounted = false;
    };
  }, [config.viewState, live]);

  const filteredBookings = bookings.filter((b) => {
    if (searchQuery && !b.id.toLowerCase().includes(searchQuery.toLowerCase()) && !b.customerSummary.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (statusFilter !== 'all' && (b.bookingStatusRaw ?? b.bookingStatus) !== statusFilter) {
      return false;
    }
    if (serviceFilter !== 'all' && b.serviceCategory !== serviceFilter) {
      return false;
    }
    return true;
  });

  const totalRecords = config.viewState === 'empty' ? 0 : filteredBookings.length;
  const paginatedRows = config.viewState === 'empty'
    ? []
    : filteredBookings.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const totalPages = Math.ceil(totalRecords / pageSize);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Bookings Registry</h1>
            {/* Read-Only Pill */}
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
              <Lock className="w-3 h-3 stroke-[1.5]" />
              <span>Read-Only Oversight</span>
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Canonical view of all emergency and planned medical transfer bookings across modules.
          </p>
        </div>
        <ExportCsvButton
          fileName={statusFilter === 'Completed' ? 'bookings-completed' : 'bookings'}
          rows={config.viewState === 'empty' ? [] : filteredBookings}
          columns={BOOKING_COLUMNS}
        />
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        {/* FilterBar */}
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search reference (AF-2026-...) or client summary..."
          filters={[
            {
              key: 'status',
              label: 'Booking Statuses',
              options: [
                { label: 'Submitted', value: 'Submitted' },
                { label: 'Verified', value: 'Verified' },
                { label: 'Handed over', value: 'Handed over' },
                { label: 'Completed', value: 'Completed' },
                { label: 'Cancelled', value: 'Cancelled' },
                { label: 'Unmapped (ESCALATED_X)', value: 'ESCALATED_X' },
              ],
            },
            {
              key: 'service',
              label: 'Service Categories',
              options: [
                { label: 'Road Ambulance', value: 'Road Ambulance' },
                { label: 'Air Ambulance', value: 'Air Ambulance' },
                { label: 'Train Transport', value: 'Train Transport' },
                { label: 'Neonatal Care', value: 'Neonatal Care' },
                { label: 'Patient Transfer', value: 'Patient Transfer' },
                { label: 'Home Care', value: 'Home Care' },
                { label: 'Rehabilitation', value: 'Rehabilitation' },
              ],
            },
          ]}
          activeFilters={{ status: statusFilter, service: serviceFilter }}
          onFilterChange={(k, v) => {
            if (k === 'status') setStatusFilter(v);
            if (k === 'service') setServiceFilter(v);
            setCurrentPage(1);
          }}
          onReset={() => {
            setSearchQuery('');
            setStatusFilter('all');
            setServiceFilter('all');
            setCurrentPage(1);
          }}
        />

        {/* State Rendering */}
        {config.viewState === 'loading' || isLoading ? (
          <TableLoadingSkeleton rows={6} />
        ) : config.viewState === 'error' ? (
          <ErrorState onRetry={refreshData} />
        ) : paginatedRows.length === 0 ? (
          <EmptyState
            title="No matching bookings"
            description="No canonical bookings match your filter criteria. Try adjusting or clearing search parameters."
            actionLabel="Reset filters"
            onAction={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setServiceFilter('all');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                  <th scope="col" className="pb-3 font-medium">Booking Ref</th>
                  <th scope="col" className="pb-3 font-medium">Service Category</th>
                  <th scope="col" className="pb-3 font-medium">Customer Summary</th>
                  <th scope="col" className="pb-3 font-medium">Route Region</th>
                  <th scope="col" className="pb-3 font-medium">Requested</th>
                  <th scope="col" className="pb-3 font-medium">Booking</th>
                  <th scope="col" className="pb-3 font-medium">Quotation</th>
                  <th scope="col" className="pb-3 font-medium">Trip</th>
                  <th scope="col" className="pb-3 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {paginatedRows.map((booking) => (
                  <tr
                    key={booking.id}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                    onClick={() => navigate(`/admin/bookings/${booking.id}`)}
                  >
                    <td className="py-3.5 pr-3">
                      <Link
                        to={`/admin/bookings/${booking.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#1257D6] hover:underline font-mono text-[12px] font-semibold"
                      >
                        {booking.id}
                      </Link>
                    </td>

                    <td className="py-3.5 pr-3 font-medium text-[#111827]">
                      {booking.serviceCategory}
                    </td>

                    <td className="py-3.5 pr-3 text-[#596273] truncate max-w-[140px]">
                      {booking.customerSummary}
                    </td>

                    <td className="py-3.5 pr-3 text-[#596273] text-[12px] truncate max-w-[130px]">
                      {booking.pickupRegion} → {booking.destinationRegion}
                      {booking.distanceKm != null && <span className="block text-[11px] text-[#667085]">{booking.distanceKm} km</span>}
                    </td>

                    <td className="py-3.5 pr-3 text-[#596273] tabular-nums whitespace-nowrap">
                      {booking.requestedDate}
                    </td>

                    <td className="py-3.5 pr-2">
                      <StatusBadge kind="booking" value={booking.bookingStatusRaw ?? booking.bookingStatus} />
                    </td>

                    <td className="py-3.5 pr-2">
                      <StatusBadge kind="quotation" value={booking.quotationStatus} />
                    </td>

                    <td className="py-3.5 pr-2">
                      <StatusBadge kind="trip" value={booking.tripStatus} />
                    </td>

                    <td className="py-3.5 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/admin/bookings/${booking.id}`);
                        }}
                        className="p-1 text-[#667085] group-hover:text-[#1257D6] rounded"
                        title="View Operational 360"
                      >
                        <ChevronRight className="w-4 h-4 stroke-[1.5]" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Server Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalRecords={totalRecords}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </div>
  );
};
