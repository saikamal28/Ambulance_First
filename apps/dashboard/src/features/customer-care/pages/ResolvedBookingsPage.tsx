import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, Clock, RotateCcw, Eye, Search } from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { CustomerCareBooking } from '../domain/types';
import { StatusBadge } from '../../../components/booking/StatusBadge';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

type DoneFilter = 'ALL' | 'COMPLETED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED';

export const ResolvedBookingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<CustomerCareBooking[]>([]);
  const [filter, setFilter] = useState<DoneFilter>('ALL');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchDoneBookings = async () => {
    setIsLoading(true);
    try {
      const res = await customerCareApi.getBookings({ pageSize: 100 });
      // Done includes completed trips, cancelled, customer rejected, and expired quotes
      const doneList = res.bookings.filter(
        (b) =>
          b.status === 'COMPLETED' ||
          b.status === 'CANCELLED' ||
          b.status === 'CUSTOMER_REJECTED' ||
          b.status === 'EXPIRED'
      );
      setBookings(doneList);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useLiveRefresh(() => fetchDoneBookings());
  useEffect(() => {
    fetchDoneBookings();
  }, []);

  const filtered = bookings.filter((b) => {
    if (filter === 'COMPLETED' && b.status !== 'COMPLETED') return false;
    if (filter === 'CANCELLED' && b.status !== 'CANCELLED') return false;
    if (filter === 'REJECTED' && b.status !== 'CUSTOMER_REJECTED') return false;
    if (filter === 'EXPIRED' && b.status !== 'EXPIRED') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        b.patient.name.toLowerCase().includes(q) ||
        b.reference.toLowerCase().includes(q) ||
        b.route.pickupCity.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4 max-w-[1200px] mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Done
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Audit archive of completed transports, customer rejections, expired quotes, and cancelled requests
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'COMPLETED', label: 'Completed' },
              { id: 'REJECTED', label: 'Rejected' },
              { id: 'EXPIRED', label: 'Expired' },
              { id: 'CANCELLED', label: 'Cancelled' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                filter === tab.id
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search size={14} className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search done records..."
          className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
        />
      </div>

      {isLoading ? (
        <LoadingState message="Loading archived requests..." rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No archived records in this view"
          description="Resolved cases will appear here for historical compliance and audit."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/20">
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">From → To</th>
                <th className="py-3 px-4">Resolution</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((b) => (
                <tr
                  key={b.id}
                  onClick={() => navigate(`/staff/customer-care/bookings/${b.id}`, { state: { fromDone: true } })}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors h-16"
                >
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {b.patient.name}, {b.patient.age}y
                    </span>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {b.reference} · {b.serviceType}
                    </div>
                  </td>

                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                    <span>{b.route.pickupCity}</span>
                    <span className="text-slate-500 dark:text-slate-400 mx-1.5">→</span>
                    <span>{b.route.destinationHospital}</span>
                  </td>

                  <td className="py-3 px-4 text-xs text-slate-500">
                    {b.cancellationReason || (b.status === 'COMPLETED' ? 'Trip finished successfully' : 'Quote expired / superseded')}
                  </td>

                  <td className="py-3 px-4">
                    <StatusBadge status={b.status} />
                  </td>

                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {(b.status === 'CUSTOMER_REJECTED' || b.status === 'EXPIRED') && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/staff/customer-care/bookings/${b.id}/quote/new`);
                          }}
                          className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-xs font-semibold rounded-xl flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          <span>Revise & resend</span>
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/staff/customer-care/bookings/${b.id}`, { state: { fromDone: true } });
                        }}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium rounded-xl flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={12} />
                        <span>View</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
