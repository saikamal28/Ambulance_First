import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Car,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  MapPin,
  Clock,
  Phone,
  User,
  Activity,
  ShieldCheck,
  Send,
  X,
} from 'lucide-react';
import { CustomerCareBooking, AmbulanceFleetResource, AmbulanceAllocation, FleetAvailabilityRecord } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { currentStaffName, apiNearestDrivers, type NearestShape, type NearestDriver } from '../../../shared/opsServer';
import { AF_REALTIME_EVENT, busBooking } from '../../../shared/afBus';

/** The Driver app sends GPS every 120 s while on duty; the list refreshes on the same beat (and on each live fix). */
const FLEET_REFRESH_MS = 120_000;

/** Ready first, then nearest by the driver's last GPS fix. */
const byReadyThenNearest = (a: AmbulanceFleetResource, b: AmbulanceFleetResource) =>
  Number(b.currentStatus === 'AVAILABLE') - Number(a.currentStatus === 'AVAILABLE')
  || Number(b.distanceKnown) - Number(a.distanceKnown)
  || a.distanceToPickupKm - b.distanceToPickupKm;

export const AllocationWorkspacePage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [fleet, setFleet] = useState<AmbulanceFleetResource[]>([]);
  const [fleetAvailabilityRecord, setFleetAvailabilityRecord] = useState<FleetAvailabilityRecord | null>(null);
  const [currentAllocation, setCurrentAllocation] = useState<AmbulanceAllocation | null>(null);
  const [selectedResourceId, setSelectedResourceId] = useState<string>('');
  const [operatorNotes, setOperatorNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shape, setShape] = useState<NearestShape>('square');
  const [radiusKm, setRadiusKm] = useState(15);
  const [nearest, setNearest] = useState<NearestDriver[] | null>(null);
  const [nearestError, setNearestError] = useState<string | null>(null);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);

  // Live GPS: refresh the fleet every 120 s and whenever a driver's fix arrives.
  useEffect(() => {
    if (!bookingId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = async () => {
      try {
        const latest = await customerCareApi.getFleetResources({ bookingId });
        setFleet((prev) => (prev.length === 0 ? prev : latest.filter((r) => prev.some((p) => p.id === r.id)).sort(byReadyThenNearest)));
        setRefreshedAt(new Date());
      } catch { /* keep the last list */ }
    };
    const interval = setInterval(refresh, FLEET_REFRESH_MS);
    const onLive = (e: Event) => {
      if ((e as CustomEvent).detail?.type !== 'location') return;
      clearTimeout(timer);
      timer = setTimeout(refresh, 1500);
    };
    window.addEventListener(AF_REALTIME_EVENT, onLive);
    return () => { clearInterval(interval); clearTimeout(timer); window.removeEventListener(AF_REALTIME_EVENT, onLive); };
  }, [bookingId]);

  // Nearest drivers inside the chosen square / rhombus around the pickup (server, Redis live GPS).
  useEffect(() => {
    if (!bookingId) return;
    const pickup = busBooking(bookingId)?.pickup;
    if (pickup?.lat == null || pickup?.lng == null) {
      setNearest(null);
      setNearestError('The pickup has no map position yet, so the nearest-driver search cannot run.');
      return;
    }
    let alive = true;
    apiNearestDrivers(pickup.lat, pickup.lng, shape, radiusKm)
      .then((r) => { if (alive) { setNearest(r.drivers); setNearestError(null); } })
      .catch((e: Error) => { if (alive) { setNearest(null); setNearestError(e.message); } });
    return () => { alive = false; };
  }, [bookingId, shape, radiusKm, refreshedAt]);

  useEffect(() => {
    if (!bookingId) return;
    const fetch = async () => {
      try {
        const [b, allFleet, a, fleetCases] = await Promise.all([
          customerCareApi.getBookingDetails(bookingId),
          customerCareApi.getFleetResources({ bookingId }),
          customerCareApi.getAllocation(bookingId),
          customerCareApi.getFleetAvailabilityCases(),
        ]);
        const affectedCase = fleetCases.find((record) => record.booking.id === bookingId) || null;
        const eligibleFleet = affectedCase
          ? affectedCase.case.status === 'READY_FOR_ALLOCATION' &&
            affectedCase.case.consent?.decision === 'ACCEPTED' &&
            affectedCase.case.alternativeTier &&
            affectedCase.case.alternativeResourceId
            ? allFleet.filter((resource) =>
                resource.id === affectedCase.case.alternativeResourceId &&
                resource.tier === affectedCase.case.alternativeTier &&
                (resource.currentStatus === 'AVAILABLE' || resource.id === a?.vehicleId)
              )
            : []
          : allFleet;
        setBooking(b);
        eligibleFleet.sort(byReadyThenNearest);
        setFleet(eligibleFleet);
        setRefreshedAt(new Date());
        setCurrentAllocation(a);
        setFleetAvailabilityRecord(affectedCase);
        if (a) {
          setSelectedResourceId(eligibleFleet.some((resource) => resource.id === a.vehicleId) ? a.vehicleId : '');
        } else if (affectedCase?.case.alternativeResourceId && eligibleFleet.length > 0) {
          setSelectedResourceId(affectedCase.case.alternativeResourceId);
        } else if (!affectedCase && eligibleFleet.length > 0) {
          // preselect closest available vehicle
          const available = eligibleFleet.filter((x) => x.currentStatus === 'AVAILABLE');
          if (available.length > 0) {
            setSelectedResourceId(available[0].id);
          }
        }
        if (affectedCase && eligibleFleet.length === 0) {
          setError(
            affectedCase.case.status !== 'READY_FOR_ALLOCATION' || affectedCase.case.consent?.decision !== 'ACCEPTED'
              ? 'This booking has no verified customer-approved alternative ready for allocation.'
              : 'The exact customer-approved vehicle is no longer available. Do not substitute another vehicle without renewed customer approval.'
          );
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load booking and fleet resources');
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [bookingId]);

  if (loading) {
    return <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading allocation workspace...</div>;
  }

  if (!booking) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200">
        <p className="text-red-500 font-medium">Booking not found</p>
        <button
          onClick={() => navigate('/ops/allocation')}
          className="mt-4 px-4 py-2 text-sm bg-slate-100 rounded-lg"
        >
          Back to Allocation Queue
        </button>
      </div>
    );
  }

  const selectedResource = fleet.find((f) => f.id === selectedResourceId);
  /** 1 = nearest driver inside the search area, 0 = outside it (or no live GPS). */
  const nearestRank = (r: AmbulanceFleetResource) =>
    (nearest?.findIndex((d) => d.driverId === r.driverId || (d.vehicleId != null && d.vehicleId === r.id)) ?? -1) + 1;

  // Equipment validation check
  const needsVentilator = booking.requirements.ventilatorRequired || booking.flags.ventilatorRequired;
  const needsOxygen = booking.requirements.oxygenRequired || booking.flags.oxygenRequired;
  const isSelectedMissingVentilator = needsVentilator && selectedResource && !selectedResource.hasVentilator;
  const isSelectedMissingOxygen = needsOxygen && selectedResource && !selectedResource.hasOxygen;

  const handleConfirmAllocation = async () => {
    if (!selectedResource) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await customerCareApi.allocateAmbulance({
        bookingId: booking.id,
        resourceId: selectedResource.id,
        notes: operatorNotes,
        operatorName: currentStaffName(),
      });
      setShowConfirmModal(false);
      // The trip shows in Active Trips once the driver accepts it in the Driver app.
      navigate(`/ops/bookings/${booking.id}`);
    } catch (err: any) {
      setShowConfirmModal(false);
      setError(err.message || 'Failed to allocate ambulance');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            onClick={() => navigate('/ops/allocation')}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-2 cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Allocation Queue
          </button>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Operations Allocation Workspace
            </h1>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
              OPS-S26
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Booking Reference: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{booking.reference}</span> ·
            Patient: <span className="font-semibold text-slate-700 dark:text-slate-300">{booking.patient.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/ops/bookings/${booking.id}/readiness`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50"
          >
            <ShieldCheck size={14} className="text-teal-600" />
            <span>Readiness Checklist</span>
          </button>
          <button
            onClick={() => navigate(`/ops/bookings/${booking.id}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50"
          >
            <span>View Booking 360</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-xl text-red-800 dark:text-red-200 text-sm flex items-center gap-2">
          <AlertTriangle size={18} className="text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {fleetAvailabilityRecord && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
          <strong>Customer-approved alternative:</strong>{' '}
          {fleetAvailabilityRecord.case.alternativeTier === 'NEONATAL'
            ? 'NICU / Neonatal'
            : fleetAvailabilityRecord.case.alternativeTier || 'Not set'} at ₹{(fleetAvailabilityRecord.case.revisedTotal || 0).toLocaleString('en-IN')}.
          Allocation is locked to the exact approved vehicle
          {fleetAvailabilityRecord.alternativeResource
            ? ` ${fleetAvailabilityRecord.alternativeResource.vehicleNumber} (${fleetAvailabilityRecord.alternativeResource.driverName})`
            : ''}.
        </div>
      )}

      {/* Grid: Booking Requirements vs Fleet Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Requirements & Patient Summary */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Patient & Route Requirements
            </h2>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Condition Summary:</span>
                <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                  {booking.patient.conditionSummary}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Pickup Location:</span>
                <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 flex items-start gap-1">
                  <MapPin size={13} className="text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" />
                  <span>{booking.route.pickupAddress}, {booking.route.pickupCity}</span>
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Destination Hospital:</span>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {booking.route.destinationHospital}
                </p>
                <p className="text-slate-500">
                  Distance: {booking.route.distanceKm ? `${booking.route.distanceKm} km` : 'Not known (no map location)'}
                  {booking.route.durationMinutes ? ` · about ${Math.floor(booking.route.durationMinutes / 60) ? `${Math.floor(booking.route.durationMinutes / 60)} h ` : ''}${booking.route.durationMinutes % 60} min drive` : ''}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Hospital Receiving Bed:</span>
                <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                  {booking.requirements.receivingBedStatus}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1">
                <span className="text-slate-500 dark:text-slate-400">Clinical Equipment Mandates:</span>
                <div className="flex flex-col gap-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span>Oxygen Support:</span>
                    <span className={needsOxygen ? 'font-bold text-blue-600' : 'text-slate-500'}>
                      {needsOxygen ? (booking.requirements.oxygenLpm ? `YES (${booking.requirements.oxygenLpm} LPM)` : 'YES') : 'NO'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>ICU Ventilator:</span>
                    <span className={needsVentilator ? 'font-bold text-purple-600' : 'text-slate-500'}>
                      {needsVentilator ? 'MANDATORY' : 'Not Required'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Doctor on Board:</span>
                    <span className={booking.requirements.doctorRequired ? 'font-bold text-rose-600' : 'text-slate-500'}>
                      {booking.requirements.doctorRequired ? 'REQUIRED' : 'No'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Current Allocation Status Card */}
          {currentAllocation && (
            <div className="bg-teal-50 dark:bg-teal-950/40 rounded-xl border border-teal-200 dark:border-teal-800 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-teal-600" /> Current Assignment
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-teal-200 dark:bg-teal-900 text-teal-800 dark:text-teal-200 font-mono">
                  {currentAllocation.status}
                </span>
              </div>
              <div className="text-xs text-teal-900 dark:text-teal-200 space-y-1">
                <p>
                  <strong>Ambulance:</strong> {currentAllocation.vehicleNumber} ({currentAllocation.tier})
                </p>
                <p>
                  <strong>Driver:</strong> {currentAllocation.driverName} ({currentAllocation.driverPhone})
                </p>
                {currentAllocation.paramedicName && (
                  <p>
                    <strong>Paramedic:</strong> {currentAllocation.paramedicName}
                  </p>
                )}
                <p className="text-[11px] text-teal-700 dark:text-teal-300">
                  Allocated at: {new Date(currentAllocation.allocatedAt).toLocaleTimeString()}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Columns: Fleet Availability & Allocation Action */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {fleetAvailabilityRecord ? 'Customer-approved vehicle' : 'Available Fleet Resources in Sector'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {fleetAvailabilityRecord
                    ? 'Only the ambulance and crew included in the customer-approved alternative can be allocated.'
                    : 'Select an eligible vehicle and driver. Operations allocates; Driver app receives confirmed dispatch.'}
                </p>
              </div>
              <span className="text-xs font-semibold px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                {fleet.filter((f) => f.currentStatus === 'AVAILABLE').length} Available
              </span>
            </div>

            {!fleetAvailabilityRecord && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Nearest drivers around the pickup:</span>
                  {(['square', 'rhombus'] as NearestShape[]).map((sh) => (
                    <button key={sh} type="button" onClick={() => setShape(sh)}
                      className={`px-2 py-1 rounded-md border ${shape === sh ? 'border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200' : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300'}`}>
                      {sh === 'square' ? '\u25A1 Square' : '\u25C7 Rhombus'}
                    </button>
                  ))}
                  <select aria-label="Nearest drivers around the pickup" value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800">
                    {[5, 10, 15, 25, 50, 100].map((r) => <option key={r} value={r}>{r} km</option>)}
                  </select>
                  <span className="text-slate-500 dark:text-slate-400 ml-auto">
                    GPS refreshes every 2 min{refreshedAt ? ` \u00B7 updated ${refreshedAt.toLocaleTimeString()}` : ''}
                  </span>
                </div>
                {nearestError ? (
                  <p className="text-amber-700 dark:text-amber-300">{nearestError}</p>
                ) : nearest && nearest.length === 0 ? (
                  <p className="text-slate-500">No on-duty driver with live GPS inside this {shape} ({radiusKm} km). Widen the area.</p>
                ) : nearest ? (
                  <p className="text-slate-600 dark:text-slate-300">
                    {nearest.slice(0, 3).map((d, i) => `${i + 1}. ${d.driverName} (${d.distanceKm} km)`).join('   ')}
                  </p>
                ) : null}
              </div>
            )}

            {/* Warning if selected missing equipment */}
            {isSelectedMissingVentilator && (
              <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-600 shrink-0" />
                <span>
                  <strong>Compatibility Warning:</strong> Selected ambulance ({selectedResource?.vehicleNumber}) does NOT have a transport ventilator onboard. Patient requires ICU ventilator.
                </span>
              </div>
            )}

            {/* List of Fleet Vehicles */}
            <div className="space-y-3">
              {fleetAvailabilityRecord && fleet.length === 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  No allocation option is available for this case. Reconfirm availability and obtain customer approval before selecting a replacement.
                </p>
              )}
              {fleet.map((resource) => {
                const isSelected = selectedResourceId === resource.id;
                const isCurrent = currentAllocation?.vehicleId === resource.id;
                const isAvailable = resource.currentStatus === 'AVAILABLE';
                const canPick = Boolean(resource.driverId) && (isAvailable || isCurrent);

                return (
                  <div
                    key={resource.id}
                    onClick={() => canPick && setSelectedResourceId(resource.id)}
                    className={`p-4 rounded-xl border transition-all ${canPick ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'} ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/30 ring-2 ring-teal-500/20'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Vehicle & Tier */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                            {resource.vehicleNumber}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 font-semibold text-slate-700 dark:text-slate-300">
                            {resource.tier === 'NEONATAL' ? 'NICU / NEONATAL' : resource.tier}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              resource.currentStatus === 'AVAILABLE'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : resource.currentStatus === 'UNAVAILABLE'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {resource.currentStatus === 'ON_TRIP' ? 'ON A TRIP' : resource.currentStatus === 'UNAVAILABLE' ? 'NOT READY' : resource.currentStatus}
                          </span>
                          {nearestRank(resource) > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                              {nearestRank(resource) === 1 ? `Nearest in ${shape}` : `#${nearestRank(resource)} in ${shape}`}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                              Currently Assigned
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <span className="flex items-center gap-1">
                            <User size={13} className="text-slate-500 dark:text-slate-400" />
                            Driver: <strong>{resource.driverName || 'No driver linked'}</strong>
                          </span>
                          <span className="flex items-center gap-1">
                            <Phone size={12} className="text-slate-500 dark:text-slate-400" />
                            {resource.driverPhone}
                          </span>
                        </div>

                        {resource.statusReason && !isAvailable && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300">{resource.statusReason}</div>
                        )}
                        {resource.paramedicName && (
                          <div className="text-xs text-slate-500">
                            Paramedic: {resource.paramedicName}
                          </div>
                        )}
                      </div>

                      {/* Distance & Telemetry */}
                      <div className="text-left sm:text-right space-y-1 text-xs">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center sm:justify-end gap-1">
                          <Clock size={13} className="text-teal-600" />
                          {resource.distanceKnown ? (
                            <>
                              <span>ETA: ~{resource.etaMinutes} mins</span>
                              <span className="text-slate-500 dark:text-slate-400 font-normal">({resource.distanceToPickupKm} km away)</span>
                            </>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400 font-normal">No GPS from the driver yet</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Station: {resource.baseLocation}
                        </div>
                        <div className="flex items-center sm:justify-end gap-2 text-[11px]">
                          <span className={resource.hasOxygen ? 'text-blue-600 font-medium' : 'text-slate-500 dark:text-slate-400 line-through'}>
                            Oxygen
                          </span>
                          <span>·</span>
                          <span className={resource.hasVentilator ? 'text-purple-600 font-medium' : 'text-slate-500 dark:text-slate-400 line-through'}>
                            Ventilator
                          </span>
                          <span>·</span>
                          <span className={resource.hasCardiacMonitor ? 'text-emerald-600 font-medium' : 'text-slate-500 dark:text-slate-400 line-through'}>
                            Cardiac Monitor
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Operator Notes */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-700 space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Operations Handover / Route Notes for Driver:
              </label>
              <textarea
                rows={2}
                value={operatorNotes}
                onChange={(e) => setOperatorNotes(e.target.value)}
                placeholder="e.g. Enter through Gate 3 Indiranagar, lift available to 4th floor, patient ready with medical records..."
                className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* Allocation CTA */}
            <div className="pt-2 flex items-center justify-between">
              <div className="text-xs text-slate-500">
                Selected: <strong className="text-slate-800 dark:text-slate-200">{selectedResource ? `${selectedResource.vehicleNumber} (${selectedResource.driverName})` : 'None'}</strong>
              </div>

              <button
                disabled={!selectedResource || !selectedResource.driverId || submitting}
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <Send size={14} />
                <span>{currentAllocation ? 'Reassign Ambulance' : 'Allocate & Dispatch to Driver'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* OPS-S27: Allocation Confirmation Dialog */}
      {showConfirmModal && selectedResource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Car className="text-teal-600" size={20} />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Confirm Ambulance Allocation
                </h3>
              </div>
              <button
                aria-label="Close"
                onClick={() => setShowConfirmModal(false)}
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-600 rounded"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              You are assigning the following vehicle and crew to booking{' '}
              <strong className="text-slate-900 dark:text-white">{booking.reference}</strong>.
              Upon confirmation, this allocation is published to the driver's mobile app.
            </p>

            <div className="bg-slate-50 dark:bg-slate-900 p-3.5 rounded-xl text-xs space-y-2 border border-slate-200 dark:border-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">Ambulance:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {selectedResource.vehicleNumber} ({selectedResource.tier === 'NEONATAL' ? 'NICU / NEONATAL' : selectedResource.tier})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Driver:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {selectedResource.driverName} ({selectedResource.driverPhone})
                </span>
              </div>
              {selectedResource.paramedicName && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Paramedic:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedResource.paramedicName}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Estimated Proximity:</span>
                <span className="text-teal-700 dark:text-teal-300 font-semibold">
                  {selectedResource.distanceKnown
                    ? `~${selectedResource.etaMinutes} mins (${selectedResource.distanceToPickupKm} km)`
                    : 'Not known (no GPS from the driver yet)'}
                </span>
              </div>
            </div>

            {isSelectedMissingVentilator && (
              <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 text-xs text-red-800 dark:text-red-300 rounded-lg">
                ⚠️ Caution: Vehicle does not have a ventilator. Proceed only if doctor brought portable unit.
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={submitting}
                onClick={handleConfirmAllocation}
                className="px-5 py-2 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
              >
                {submitting ? 'Confirming...' : 'Confirm Allocation & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
