import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Navigation,
  Phone,
  Gauge,
  Clock,
  Car,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { ActiveTrip } from '../domain/types';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { StaleDataBanner } from '../../../components/feedback/StaleDataBanner';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const ActiveTripsPage: React.FC = () => {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<ActiveTrip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchTrips = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const data = await customerCareApi.getActiveTrips();
      setTrips(data);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err?.message || 'Failed to load active ambulance telemetry.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useLiveRefresh(() => fetchTrips());
  useEffect(() => {
    fetchTrips();
  }, []);

  const getTripStatusBadge = (status: ActiveTrip['tripStatus']) => {
    switch (status) {
      case 'DISPATCHED':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            Dispatched (Depot Departure)
          </span>
        );
      case 'EN_ROUTE_PICKUP':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-md bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
            En Route to Patient
          </span>
        );
      case 'AT_PICKUP':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            At Pickup Location
          </span>
        );
      case 'PATIENT_ON_BOARD':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            Patient On Board → Hospital
          </span>
        );
      case 'ARRIVED_DESTINATION':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            Arrived at Destination
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            Trip Coordinating
          </span>
        );
    }
  };

  const getTelemetryAgeMinutes = (isoString: string) => {
    const diffMs = Date.now() - new Date(isoString).getTime();
    return Math.floor(diffMs / 60000);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Active Ambulance Trips
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Read-only live telemetry for customer inquiries. Only vehicles confirmed dispatched are marked active.
          </p>
        </div>

        <StaleDataBanner
          lastUpdated={lastUpdated}
          onRefresh={() => fetchTrips(true)}
          isRefreshing={isRefreshing}
        />
      </div>

      {isLoading && trips.length === 0 ? (
        <LoadingState message="Connecting to fleet GPS..." rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchTrips(true)} isRetrying={isRefreshing} />
      ) : trips.length === 0 ? (
        <EmptyState
          title="No active ambulance trips currently"
          description="When operations dispatches an ambulance to a patient, real-time telemetry and ETA appear here automatically."
          onRefresh={() => fetchTrips(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trips.map((t) => {
            const ageMins = getTelemetryAgeMinutes(t.lastTelemetryUpdate);
            const isStaleGps = !t.lastTelemetryUpdate || ageMins > 5;

            return (
              <div
                key={t.bookingId}
                className="bg-surface text-fg rounded-xl border border-line p-4 shadow-sm space-y-3.5 hover:border-primary transition-all"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-sm text-teal-700 dark:text-teal-400">
                      {t.reference}
                    </span>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                      {t.vehicleNumber}
                    </div>
                  </div>
                  {getTripStatusBadge(t.tripStatus)}
                </div>

                {/* Assigned Resource info */}
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs space-y-1.5 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">Vehicle Type:</span>
                    <span className="font-medium">{t.vehicleType}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">Driver & Crew:</span>
                    <span className="font-medium">{t.driverName}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">Driver Contact:</span>
                    <a
                      href={`tel:${t.driverPhone}`}
                      className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium hover:underline"
                    >
                      <Phone size={11} />
                      <span>{t.driverPhone}</span>
                    </a>
                  </div>
                </div>

                {/* Telemetry info */}
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Current Position:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                      {t.currentLocationName || 'Waiting for the driver\'s GPS'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Calculated ETA:</span>
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                      {t.etaMinutes > 0 ? `~${t.etaMinutes} mins` : 'Not known yet'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Vehicle Speed:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {t.speedKmh == null ? 'Not known yet' : `${Math.round(t.speedKmh)} km/h`}
                    </span>
                  </div>
                  {t.oxygenPressurePsi && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 dark:text-slate-400">O2 Cylinder PSI:</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        {t.oxygenPressurePsi} PSI
                      </span>
                    </div>
                  )}
                </div>

                {/* GPS Freshness Indicator */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 tabular-nums">
                    <Clock size={11} />
                    <span>{t.lastTelemetryUpdate
                      ? <>GPS updated {ageMins < 1 ? 'less than 1 min ago' : `${ageMins} min ago`} · {new Date(t.lastTelemetryUpdate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</>
                      : 'No GPS from the Driver app yet'}</span>
                  </div>

                  {isStaleGps ? (
                    <span className="inline-flex items-center gap-1 text-amber-600 text-[10px] font-semibold">
                      <AlertCircle size={10} />
                      Stale GPS
                    </span>
                  ) : (
                    <button
                      onClick={() => navigate(`/staff/customer-care/bookings/${t.bookingId}`)}
                      className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 hover:underline font-semibold cursor-pointer"
                    >
                      <Eye size={12} />
                      <span>Booking details</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
