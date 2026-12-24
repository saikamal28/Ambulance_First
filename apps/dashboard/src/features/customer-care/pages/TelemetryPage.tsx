import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Gauge,
  MapPin,
  Car,
  Phone,
  RefreshCw,
  Clock,
  ShieldCheck,
  Compass,
} from 'lucide-react';
import { CustomerCareBooking, AmbulanceAllocation, AmbulanceFleetResource } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const TelemetryPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [allocation, setAllocation] = useState<AmbulanceAllocation | null>(null);
  const [resource, setResource] = useState<AmbulanceFleetResource | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    if (!bookingId) return;
    try {
      const [b, a, fleet] = await Promise.all([
        customerCareApi.getBookingDetails(bookingId),
        customerCareApi.getAllocation(bookingId),
        customerCareApi.getFleetResources({ bookingId }),
      ]);
      setBooking(b);
      setAllocation(a);
      if (a) {
        const found = fleet.find((r) => r.id === a.vehicleId);
        setResource(found || null);
      }
    } catch (err) {
      console.error('Failed to load telemetry', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useLiveRefresh(() => loadData());
  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000); // 10s auto refresh
    return () => clearInterval(interval);
  }, [bookingId]);

  if (loading) {
    return <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading the vehicle's last position...</div>;
  }

  if (!booking) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200">
        <p className="text-red-500 font-medium">Booking not found</p>
        <button onClick={() => navigate('/ops/allocation')} className="mt-4 px-4 py-2 text-sm bg-slate-100 rounded-lg">
          Back
        </button>
      </div>
    );
  }

  // Calculate staleness
  const lastPing = resource?.lastTelemetryTime ? new Date(resource.lastTelemetryTime) : null;
  const diffMinutes = lastPing ? Math.max(0, Math.floor((Date.now() - lastPing.getTime()) / 60000)) : null;
  const isStale = diffMinutes === null || diffMinutes >= 3;

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-2 cursor-pointer"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Live ambulance position
            </h1>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200">
              OPS-S30
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Position sent by the driver app for <span className="font-semibold text-slate-700 dark:text-slate-300">{allocation?.vehicleNumber || 'Unassigned'}</span> ·
            Booking <span className="font-mono">{booking.reference}</span>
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

      {/* Freshness Status Banner */}
      <div
        className={`p-4 rounded-xl border flex items-center justify-between text-xs ${
          isStale
            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 text-amber-900 dark:text-amber-200'
            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-900 dark:text-emerald-200'
        }`}
      >
        <div className="flex items-center gap-2">
          <Activity size={16} className={isStale ? 'text-amber-600' : 'text-emerald-600'} />
          <span>
            {!lastPing
              ? 'No GPS received from the driver yet'
              : isStale
                ? `Last GPS from the driver ${diffMinutes} minutes ago (${lastPing.toLocaleTimeString()})`
                : `Live GPS from the driver, ${diffMinutes === 0 ? 'just now' : `${diffMinutes} min ago`}`}
          </span>
        </div>
        <span className="font-mono font-bold uppercase text-[11px]">
          {!lastPing ? 'NO GPS' : isStale ? 'OLD' : 'LIVE'}
        </span>
      </div>

      {/* Telemetry Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Speed */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Current Speed</span>
            <Gauge size={16} className="text-teal-600" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
            {resource?.speedKmh == null ? '-' : Math.round(resource.speedKmh)} <span className="text-sm font-normal text-slate-500">km/h</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {resource?.speedKmh == null ? 'Not reported yet' : resource.speedKmh >= 3 ? 'Moving' : 'Not moving'}
          </div>
        </div>

        {/* Proximity / ETA */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Distance to pickup</span>
            <Clock size={16} className="text-purple-600" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-white">
            {resource?.distanceKnown ? resource.etaMinutes : '-'} <span className="text-sm font-normal text-slate-500">mins</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {resource?.distanceKnown ? `${resource.distanceToPickupKm} km from the pickup` : 'Not known yet'}
          </div>
        </div>
      </div>

      {/* Driver & Route Info */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white uppercase tracking-wider">
          Assigned Vehicle & Crew
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-1.5">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Vehicle Details:</span>
            <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
              {allocation?.vehicleNumber || resource?.vehicleNumber || 'Not allocated'}{allocation?.tier ? ` (${allocation.tier})` : ''}
            </p>
            <p className="text-slate-500">Base Stand: {resource?.baseLocation || '-'}</p>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-1.5">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Driver:</span>
            <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
              {allocation?.driverName || resource?.driverName || '-'}
            </p>
            <p className="text-slate-500 flex items-center gap-1">
              <Phone size={11} /> {allocation?.driverPhone || resource?.driverPhone || '-'}
            </p>
          </div>
        </div>

        {/* Route Preview */}
        <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Active Destination:</span>
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            {booking.route.destinationHospital} ({booking.route.destinationCity})
          </p>
          <p className="text-slate-500">
            Pickup: {booking.route.pickupAddress}
          </p>
        </div>
      </div>
    </div>
  );
};
