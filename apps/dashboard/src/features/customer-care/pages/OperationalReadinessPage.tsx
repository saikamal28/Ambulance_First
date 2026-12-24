import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Car,
  FileText,
  PhoneCall,
  Check,
} from 'lucide-react';
import { CustomerCareBooking, OperationalReadinessCheck } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';

export const OperationalReadinessPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [readiness, setReadiness] = useState<OperationalReadinessCheck | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!bookingId) return;
    const fetch = async () => {
      try {
        const [b, r] = await Promise.all([
          customerCareApi.getBookingDetails(bookingId),
          customerCareApi.getOperationalReadiness(bookingId),
        ]);
        setBooking(b);
        setReadiness(r);
      } catch (err) {
        console.error('Failed to load readiness check', err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [bookingId]);

  if (loading) {
    return <div className="p-12 text-center text-slate-500 dark:text-slate-400">Evaluating operational readiness...</div>;
  }

  if (!booking || !readiness) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200">
        <p className="text-red-500 font-medium">Booking not found</p>
        <button
          onClick={() => navigate('/ops/allocation')}
          className="mt-4 px-4 py-2 text-sm bg-slate-100 rounded-lg"
        >
          Back
        </button>
      </div>
    );
  }

  const checklistItems = [
    {
      id: 'contact',
      title: 'Caller Contact & Patient Condition Verified',
      description: 'First contact call completed and reported medical status confirmed with requester.',
      passed: readiness.isContactVerified,
      actionText: 'Go to Verification',
      actionRoute: `/ops/bookings/${booking.id}/verify`,
    },
    {
      id: 'requirements',
      title: 'Equipment & Medical Support Requirements Confirmed',
      description: 'Oxygen LPM, ventilator readiness, and doctor/paramedic mandates reviewed.',
      passed: readiness.isRequirementsConfirmed,
      actionText: 'Review Requirements',
      actionRoute: `/ops/bookings/${booking.id}/verify`,
    },
    {
      id: 'route',
      title: 'Pickup Location & Destination Facility Cleared',
      description: 'Physical pickup address, landmark, and receiving facility confirmed.',
      passed: readiness.isRouteCleared,
      actionText: 'View Route Details',
      actionRoute: `/ops/bookings/${booking.id}`,
    },
    {
      id: 'quote',
      title: 'Tariff Quotation Accepted by Customer',
      description: 'Official quote version sent to customer and customer acceptance recorded.',
      passed: readiness.isQuoteAccepted,
      actionText: 'View Quote Decision',
      actionRoute: `/ops/bookings/${booking.id}/quote/new`,
    },
    {
      id: 'bed',
      title: 'Receiving Hospital Bed Status Confirmed',
      description: 'Emergency or CCU bed availability secured at destination facility.',
      passed: readiness.isReceivingBedSecured,
      actionText: 'Update Bed Status',
      actionRoute: `/ops/bookings/${booking.id}/verify`,
    },
    {
      id: 'allocation',
      title: 'Ambulance Vehicle & Driver Allocated',
      description: 'Compatible vehicle tier and driver assigned by Operations and published to Driver app.',
      passed: readiness.isAmbulanceAllocated,
      actionText: 'Allocate Ambulance',
      actionRoute: `/ops/bookings/${booking.id}/allocation`,
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-2 cursor-pointer"
        >
          <ArrowLeft size={14} /> Back
        </button>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Pre-Dispatch Operational Readiness
          </h1>
          <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
            OPS-S28
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Booking Reference: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{booking.reference}</span> ·
          Patient: <span className="font-semibold text-slate-700 dark:text-slate-300">{booking.patient.name}</span>
        </p>
      </div>

      {/* Main Readiness Banner */}
      <div
        className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          readiness.canDispatch
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
        }`}
      >
        <div className="flex items-start gap-3">
          {readiness.canDispatch ? (
            <ShieldCheck size={32} className="text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert size={32} className="text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <h2 className="text-lg font-bold">
              {readiness.canDispatch
                ? 'All Operational Gates Cleared — Ready for Dispatch'
                : `${readiness.blockers.length} Operational Blocker(s) Remaining`}
            </h2>
            <p className="text-xs mt-1 opacity-90">
              {readiness.canDispatch
                ? 'All verification, pricing, hospital receiving bed, and ambulance assignment prerequisites are satisfied.'
                : 'Resolve outstanding gates below before the ambulance is cleared for active patient pickup.'}
            </p>
          </div>
        </div>

        {readiness.canDispatch && (
          <button
            onClick={() => navigate('/ops/active-trips')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs shrink-0 cursor-pointer"
          >
            <Car size={15} />
            <span>Track Active Trips</span>
          </button>
        )}
      </div>

      {/* Checklist Grid */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
        {checklistItems.map((item, idx) => (
          <div key={item.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                {item.passed ? (
                  <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    <Check size={14} />
                  </div>
                ) : (
                  <div className="w-6 h-6 rounded-full bg-red-100 text-red-700 flex items-center justify-center font-bold">
                    <XCircle size={14} />
                  </div>
                )}
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">#{idx + 1}</span>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 sm:pl-9">
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  item.passed
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                }`}
              >
                {item.passed ? 'PASSED' : 'REQUIRED'}
              </span>

              {!item.passed && (
                <button
                  onClick={() => navigate(item.actionRoute)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400 cursor-pointer"
                >
                  <span>{item.actionText}</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
