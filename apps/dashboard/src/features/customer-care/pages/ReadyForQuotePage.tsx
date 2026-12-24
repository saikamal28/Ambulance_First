import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  FileText,
  Clock,
  Search,
  Filter,
  ArrowRight,
  ShieldCheck,
  MapPin,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';
import { CustomerCareBooking } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const ReadyForQuotePage: React.FC = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<CustomerCareBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const { bookings: allBookings } = await customerCareApi.getBookings();
      // Filter items ready for quotation
      const readyList = allBookings.filter(
        (b) =>
          b.status === 'READY_FOR_QUOTE' ||
          b.status === 'VERIFIED' ||
          b.status === 'QUOTE_DRAFT'
      );
      setBookings(readyList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useLiveRefresh(() => loadData());
  useEffect(() => {
    loadData();
  }, []);

  const filteredBookings = bookings.filter((b) => {
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        b.reference.toLowerCase().includes(q) ||
        b.patient.name.toLowerCase().includes(q) ||
        b.route.destinationHospital.toLowerCase().includes(q) ||
        b.route.pickupCity.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Ready-for-Quotation Queue
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              OPS-S14
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Eligible verified cases awaiting official tariff calculation, line-item pricing, and customer delivery.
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

      {/* Internal Transition Architecture Notice */}
      <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-3">
        <ShieldCheck className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" size={20} />
        <div className="text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
          <p className="font-semibold">Internal Operations Stage Transition (Architectural Rule):</p>
          <p>
            Advancing from "Verified" to "Ready for Quotation" is an internal workflow stage within this unified Operations app,
            not a cross-app handoff between Customer Care and Team Lead. Operations manages the single lifecycle from first call to quotation and allocation.
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
        <Search size={16} className="absolute left-6 top-5 text-slate-500 dark:text-slate-400" />
        <input
          type="text"
          placeholder="Search by reference, patient name, hospital..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {/* List */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading ready cases...</div>
      ) : filteredBookings.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <CheckCircle2 size={36} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <h3 className="font-semibold text-slate-700 dark:text-slate-300">No requests ready for quote</h3>
          <p className="text-xs text-slate-500 mt-1">
            Bookings will move here once the 4 business confirmations and 6 operational checklist items are completed in verification.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                      {b.reference}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200">
                      {b.serviceType}
                    </span>
                    {b.isReturnFromQuote && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Returned for Clarification
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {b.patient.name} ({b.patient.age}y · {b.patient.gender})
                  </h3>

                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <MapPin size={12} className="shrink-0" />
                    <span>{b.route.pickupAddress}</span>
                    <ArrowRight size={10} className="shrink-0" />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{b.route.destinationHospital}</span>
                    <span>({b.route.distanceKm} km)</span>
                  </div>
                </div>

                <div className="text-left sm:text-right space-y-1 text-xs">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center sm:justify-end gap-1">
                    <CheckCircle2 size={13} />
                    <span>Verified by {b.verification.verifiedBy || 'Operations'}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Requested: {new Date(b.timing.requestedAt).toLocaleTimeString()}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <div className="text-xs text-slate-500">
                  Equipment: {b.requirements.oxygenRequired ? 'Oxygen · ' : ''}
                  {b.requirements.ventilatorRequired ? 'Ventilator · ' : ''}
                  {b.requirements.doctorRequired ? 'Doctor Onboard · ' : ''}
                  Bed: {b.requirements.receivingBedStatus}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigate(`/ops/bookings/${b.id}/review`)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Quote Review Checklist
                  </button>

                  <button
                    onClick={() => navigate(`/ops/bookings/${b.id}/quote/new`)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
                  >
                    <FileText size={13} />
                    <span>Launch Quote Builder</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
