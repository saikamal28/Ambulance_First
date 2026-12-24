import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Info, Download, Filter } from 'lucide-react';
import { FilterBar } from '../../components/data-display/FilterBar';
import { Pagination } from '../../components/data-display/FilterBar';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { adminApi as mockApi } from '../../data/adminApi';
import { Booking, Ambulance } from '../../types';
import { allBookings, bookingsSince, dashboardKpis, inr, isAcceptedQuote, isLiveTrip } from '../../../shared/adminMetrics';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

export const KpiDrilldownPage: React.FC = () => {
  const { metric } = useParams<{ metric: string }>();

  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const version = useLiveVersion();
  const kpi = dashboardKpis();

  useEffect(() => {
    const load = async () => {
      const [bData, aData] = await Promise.all([
        mockApi.getBookings(),
        mockApi.getAmbulances(),
      ]);
      setBookings(bData);
      setAmbulances(aData);
      setIsLoading(false);
    };
    void load();
  }, [version]);

  // Determine metadata based on metric key
  let meta = {
    title: 'Metric Overview',
    definition: 'Operational performance breakdown for the selected operations indicator.',
    source: 'af_service_requests',
    period: 'All bookings · Times in IST',
    statValue: String(bookings.length),
    statUnit: 'total records',
  };

  if (metric === 'bookings') {
    meta = {
      title: 'Total Bookings Metric Drill-Down',
      definition: 'Count of unique service requests submitted in the last 7 days.',
      source: 'af_service_requests',
      period: 'Last 7 days · Times in IST',
      statValue: kpi.bookings7.toLocaleString('en-IN'),
      statUnit: 'bookings in the last 7 days',
    };
  } else if (metric === 'trips') {
    meta = {
      title: 'Active Trips Metric Drill-Down',
      definition: 'Trips a driver has been given that are not finished yet.',
      source: 'af_trip_assignments',
      period: 'Now',
      statValue: String(kpi.liveTrips),
      statUnit: 'live trips in progress',
    };
  } else if (metric === 'fleet') {
    meta = {
      title: 'Fleet Availability Drill-Down',
      definition: 'Ambulances that are free to take a trip now, out of all registered ambulances.',
      source: 'af_ambulances',
      period: 'Now',
      statValue: `${kpi.fleetAvailable} / ${kpi.fleetTotal}`,
      statUnit: `ambulances available (${kpi.fleetTotal ? Math.round((kpi.fleetAvailable / kpi.fleetTotal) * 100) : 0}%)`,
    };
  } else if (metric === 'commercial') {
    meta = {
      title: 'Accepted Quotation Value Drill-Down',
      definition: 'Cumulative sum of quotation values accepted by customers. Note: Represents agreed contractual value, NOT collected revenue.',
      source: 'af_quotations',
      period: 'All bookings · Times in IST',
      statValue: inr(kpi.acceptedValue),
      statUnit: 'quoted & accepted value',
    };
  } else if (metric === 'cancellations') {
    meta = {
      title: 'Cancellations Metric Drill-Down',
      definition: 'Bookings terminated prior to trip completion by customer withdrawal or non-fulfillment.',
      source: 'af_service_requests',
      period: 'Last 7 days · Times in IST',
      statValue: String(kpi.cancelled7),
      statUnit: 'cancellations in the last 7 days',
    };
  }

  const search = searchQuery.trim().toLowerCase();
  const inMetric = new Set(
    (metric === 'bookings' ? bookingsSince(7)
      : metric === 'cancellations' ? bookingsSince(7).filter((b) => b.status === 'CANCELLED')
        : metric === 'trips' ? allBookings().filter(isLiveTrip)
          : metric === 'commercial' ? allBookings().filter(isAcceptedQuote)
            : allBookings()
    ).map((b) => b.reference)
  );
  const filteredBookings = bookings.filter((b) => inMetric.has(b.id) && (!search || b.id.toLowerCase().includes(search)));
  const filteredFleet = ambulances.filter((a) => !search || `${a.id} ${a.registrationNumber}`.toLowerCase().includes(search));
  const totalRecords = metric === 'fleet' ? filteredFleet.length : filteredBookings.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const page = Math.min(currentPage, totalPages);
  const from = (page - 1) * pageSize;
  const pageRows = filteredBookings.slice(from, from + pageSize);
  const pageFleet = filteredFleet.slice(from, from + pageSize);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/admin/dashboard"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1257D6] hover:underline"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          <span>Back to Operations Dashboard</span>
        </Link>
      </div>

      {/* Metric Definition Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider">
              How this figure is counted
            </span>
            <h1 className="text-[20px] font-semibold text-[#111827]">{meta.title}</h1>
            <p className="text-[13px] text-[#596273] max-w-2xl leading-relaxed">
              {meta.definition}
            </p>
          </div>

          <div className="bg-[#F8FAFC] rounded-[10px] p-4 border border-[#ECEEF3] min-w-0 sm:min-w-[200px] text-right">
            <div className="text-[12px] text-[#596273]">Metric Value</div>
            <div className="text-[28px] font-semibold text-[#111827] tabular-nums mt-0.5">
              {meta.statValue}
            </div>
            <div className="text-[11px] text-[#596273]">{meta.statUnit}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-6 pt-4 border-t border-[#ECEEF3] text-[12px]">
          <div>
            <span className="text-[#596273]">Database table:</span>
            <div className="font-mono text-[#111827] mt-0.5">{meta.source}</div>
          </div>
          <div>
            <span className="text-[#596273]">Period:</span>
            <div className="font-medium text-[#111827] mt-0.5">{meta.period}</div>
          </div>
          <div>
            <span className="text-[#596273]">Access:</span>
            <div className="font-medium text-[#111827] mt-0.5">Read only</div>
          </div>
        </div>
      </div>

      {/* Drill-down Records Table */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5">
        <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
          <h2 className="text-[16px] font-semibold text-[#111827]">Underlying Operational Records</h2>
          <span className="text-[12px] text-[#596273]">
            {metric === 'fleet' ? 'All ambulances' : 'Newest first'}
          </span>
        </div>

        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={(q) => { setSearchQuery(q); setCurrentPage(1); }}
          searchPlaceholder="Search by reference ID..."
          onReset={() => setSearchQuery('')}
        />

        <div className="overflow-x-auto">
          {metric === 'fleet' ? (
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                  <th scope="col" className="pb-3 font-medium">Ambulance</th>
                  <th scope="col" className="pb-3 font-medium">Registration</th>
                  <th scope="col" className="pb-3 font-medium">Level</th>
                  <th scope="col" className="pb-3 font-medium">Driver</th>
                  <th scope="col" className="pb-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {pageFleet.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3">
                      <Link to={`/admin/fleet/${a.id}`} className="text-[#1257D6] hover:underline font-mono text-[12px] font-medium">{a.id}</Link>
                    </td>
                    <td className="py-3 text-[#111827]">{a.registrationNumber}</td>
                    <td className="py-3 text-[#596273]">{a.level ?? '-'}</td>
                    <td className="py-3 text-[#596273]">{a.currentDriverName ?? '-'}</td>
                    <td className="py-3"><StatusBadge kind="fleet" value={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
  <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                  <th scope="col" className="pb-3 font-medium">Reference</th>
                  <th scope="col" className="pb-3 font-medium">Service Category</th>
                  <th scope="col" className="pb-3 font-medium">Client Summary</th>
                  <th scope="col" className="pb-3 font-medium">Timestamp</th>
                  <th scope="col" className="pb-3 font-medium">Booking Status</th>
                  <th scope="col" className="pb-3 font-medium">Quotation</th>
                  <th scope="col" className="pb-3 font-medium">Trip Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {pageRows.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3">
                      <Link
                        to={`/admin/bookings/${b.id}`}
                        className="text-[#1257D6] hover:underline font-mono text-[12px] font-medium"
                      >
                        {b.id}
                      </Link>
                    </td>
                    <td className="py-3 text-[#111827] font-medium">{b.serviceCategory}</td>
                    <td className="py-3 text-[#596273]">{b.customerSummary}</td>
                    <td className="py-3 text-[#596273] tabular-nums">{b.requestedDate}</td>
                    <td className="py-3">
                      <StatusBadge kind="booking" value={b.bookingStatusRaw ?? b.bookingStatus} />
                    </td>
                    <td className="py-3">
                      <StatusBadge kind="quotation" value={b.quotationStatus} />
                    </td>
                    <td className="py-3">
                      <StatusBadge kind="trip" value={b.tripStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!isLoading && totalRecords === 0 && (
            <p className="py-6 text-center text-[13px] text-[#596273]">No records for this figure.</p>
          )}
        </div>

        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalRecords={totalRecords}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); }}
        />
      </div>
    </div>
  );
};
