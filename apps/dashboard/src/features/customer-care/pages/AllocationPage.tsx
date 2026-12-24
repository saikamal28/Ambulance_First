import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Car,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
  Filter,
  ArrowRight,
  ShieldAlert,
  MapPin,
  RefreshCw,
  PhoneCall,
} from 'lucide-react';
import { CustomerCareBooking, AmbulanceAllocation } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const AllocationPage: React.FC = () => {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<CustomerCareBooking[]>([]);
  const [allocations, setAllocations] = useState<AmbulanceAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTier, setFilterTier] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [{ bookings: allBookings }, allAllocations] = await Promise.all([
        customerCareApi.getBookings(),
        customerCareApi.getAllocations(),
      ]);
      // Filter bookings that are either accepted by customer, allocated, driver assigned, or ready for quote/allocation
      const allocationCandidates = allBookings.filter(
        (b) =>
          b.status === 'CUSTOMER_ACCEPTED' ||
          b.status === 'ALLOCATION_PENDING' ||
          b.status === 'DRIVER_ASSIGNED' ||
          b.status === 'READY_FOR_QUOTE' ||
          b.status === 'EN_ROUTE_PICKUP'
      );
      setBookings(allocationCandidates);
      setAllocations(allAllocations);
    } catch (err) {
      console.error('Failed to load allocation queue', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useLiveRefresh(() => loadData());
  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const filteredBookings = bookings.filter((b) => {
    if (filterTier !== 'ALL' && b.serviceType !== filterTier) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchRef = b.reference.toLowerCase().includes(q);
      const matchPatient = b.patient.name.toLowerCase().includes(q);
      const matchCity = b.route.pickupCity.toLowerCase().includes(q);
      const matchHospital = b.route.destinationHospital.toLowerCase().includes(q);
      if (!matchRef && !matchPatient && !matchCity && !matchHospital) return false;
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
              Ambulance Allocation Queue
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
              OPS-S25
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Operations-owned dispatch coordination. Assign and reassign ambulances and drivers based on real-time vehicle equipment and proximity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Info Notice on Ownership */}
      <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 flex items-start gap-3">
        <Car className="text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" size={20} />
        <div className="text-xs text-teal-900 dark:text-teal-200 space-y-1">
          <p className="font-semibold">Operations Allocation Boundary (Architectural Rule):</p>
          <p>
            Operations owns ambulance allocation. The Driver app reads its assigned allocation and controls trip execution milestones; drivers cannot create, change, or reassign fleet allocations.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-500 dark:text-slate-400" />
          <input
            type="text"
            placeholder="Search booking ref, patient name, hospital, city..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-teal-500 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-slate-500 dark:text-slate-400" />
          <span className="text-xs text-slate-500">Service:</span>
          <select
            aria-label="Service"
            value={filterTier}
            onChange={(e) => setFilterTier(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Categories</option>
            <option value="ALS">Advanced Life Support (ALS)</option>
            <option value="BLS">Basic Life Support (BLS)</option>
            <option value="PEDIATRIC">Neonatal / Pediatric</option>
            <option value="PATIENT_TRANSPORT">Patient Transport</option>
          </select>
        </div>
      </div>

      {/* Bookings Table / List */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading allocation candidates...</div>
      ) : filteredBookings.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <Car size={36} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <h3 className="font-semibold text-slate-700 dark:text-slate-300">No requests requiring allocation</h3>
          <p className="text-xs text-slate-500 mt-1">
            All current confirmed bookings have ambulances assigned, or no bookings match your search filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredBookings.map((b) => {
            const alloc = allocations.find((a) => a.bookingId === b.id) || b.allocation;
            const isAssigned = Boolean(alloc && alloc.status !== 'CANCELLED');
            const hasVentilatorReq = b.requirements.ventilatorRequired || b.flags.ventilatorRequired;
            const hasOxygenReq = b.requirements.oxygenRequired || b.flags.oxygenRequired;

            return (
              <div
                key={b.id}
                className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 hover:border-teal-300 dark:hover:border-teal-700 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left Column: Reference, Patient, Status */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                        {b.reference}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                        {b.serviceType}
                      </span>
                      {b.priority === 'CRITICAL' && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 flex items-center gap-1">
                          <AlertTriangle size={12} /> CRITICAL
                        </span>
                      )}
                      {isAssigned ? (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 size={12} /> Assigned: {alloc?.vehicleNumber}
                        </span>
                      ) : (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 flex items-center gap-1">
                          <Clock size={12} /> Allocation Needed
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-base text-slate-900 dark:text-white">
                        {b.patient.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({b.patient.age}y · {b.patient.gender})
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">·</span>
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        Caller: {b.caller.name} ({b.caller.phone})
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Condition:</span>{' '}
                      {b.patient.conditionSummary}
                    </div>

                    {/* Route */}
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <MapPin size={13} className="text-slate-500 dark:text-slate-400 shrink-0" />
                      <span className="truncate max-w-xs">{b.route.pickupAddress}</span>
                      <ArrowRight size={12} className="text-slate-500 dark:text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {b.route.destinationHospital}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">({b.route.distanceKm} km)</span>
                    </div>

                    {/* Equipment badges */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {hasOxygenReq && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-medium">
                          O2 Support Required
                        </span>
                      )}
                      {hasVentilatorReq && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 font-medium">
                          ICU Ventilator Mandatory
                        </span>
                      )}
                      {b.requirements.doctorRequired && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-medium">
                          Doctor Onboard
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-end justify-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-700">
                    {isAssigned ? (
                      <div className="text-right mb-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          Driver: {alloc?.driverName}
                        </div>
                        <div className="text-[11px] text-slate-500">{alloc?.driverPhone}</div>
                      </div>
                    ) : null}

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => navigate(`/ops/bookings/${b.id}/allocation`)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg shadow-xs cursor-pointer ${
                          isAssigned
                            ? 'bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200'
                            : 'bg-teal-600 hover:bg-teal-700 text-white'
                        }`}
                      >
                        <Car size={14} />
                        <span>{isAssigned ? 'Reassign / View Allocation' : 'Allocate Ambulance'}</span>
                      </button>

                      <button
                        onClick={() => navigate(`/ops/bookings/${b.id}/readiness`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                        title="Operational Readiness Checklist"
                      >
                        <CheckCircle2 size={13} className="text-teal-600" />
                        <span>Readiness</span>
                      </button>

                      {isAssigned && (
                        <button
                          onClick={() => navigate(`/ops/bookings/${b.id}/telemetry`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 cursor-pointer"
                          title="Live Vehicle Telemetry"
                        >
                          <RefreshCw size={13} />
                          <span>Telemetry</span>
                        </button>
                      )}
                    </div>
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
