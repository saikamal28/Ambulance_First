import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  FileText,
  X,
  Send,
} from 'lucide-react';
import { CustomerCareBooking } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { currentStaffName } from '../../../shared/opsServer';

export const ReviewChecklistPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returning, setReturning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) return;
    const fetch = async () => {
      try {
        const b = await customerCareApi.getBookingDetails(bookingId);
        setBooking(b);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [bookingId]);

  if (loading) {
    return <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading quote eligibility checklist...</div>;
  }

  if (!booking) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200">
        <p className="text-red-500 font-medium">Booking not found</p>
        <button onClick={() => navigate('/ops/ready-for-quote')} className="mt-4 px-4 py-2 text-sm bg-slate-100 rounded-lg">
          Back
        </button>
      </div>
    );
  }

  const v = booking.verification;

  const businessConfirmations = [
    { label: 'Patient Condition Reviewed with Requester', confirmed: v.patientConditionReviewed },
    { label: 'Transport Equipment & Support Needs Reviewed', confirmed: v.supportNeedsReviewed },
    { label: 'Pickup Address & Destination Hospital Confirmed', confirmed: v.routeConfirmed },
  ];

  const safetyChecks = [
    { label: 'Patient Clinical Status as Reported', status: v.patientCondition },
    { label: 'Oxygen Therapy Mandate', status: v.oxygenTherapy },
    { label: 'ICU Ventilator Readiness', status: v.ventilatorReadiness },
    { label: 'Doctor Requirement Designation', status: v.doctorRequirement },
  ];

  const handleReturnToVerification = async () => {
    if (!returnReason.trim()) {
      setError('Please provide an operational reason for returning to verification.');
      return;
    }
    setReturning(true);
    try {
      await customerCareApi.returnToVerification(
        booking.id,
        returnReason,
        currentStaffName()
      );
      setShowReturnModal(false);
      navigate(`/ops/bookings/${booking.id}/verify`);
    } catch (err: any) {
      setError(err.message || 'Failed to return to verification');
    } finally {
      setReturning(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate('/ops/ready-for-quote')}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-2 cursor-pointer"
        >
          <ArrowLeft size={14} /> Back to Ready-for-Quote Queue
        </button>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Quote-Eligibility Review Checklist
          </h1>
          <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            OPS-S15
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Booking <span className="font-mono font-semibold">{booking.reference}</span> · Patient:{' '}
          <span className="font-semibold">{booking.patient.name}</span>
        </p>
      </div>

      {/* Review Box */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-6">
        {/* Section 1: Business confirmations */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            1. Mandatory Business Confirmations
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {businessConfirmations.map((item, idx) => (
              <div
                key={idx}
                className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl flex items-center justify-between text-xs"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                {item.confirmed ? (
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <CheckCircle2 size={14} /> Confirmed
                  </span>
                ) : (
                  <span className="text-amber-600 font-bold flex items-center gap-1">
                    <AlertTriangle size={14} /> Pending
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Section 2: Safety checks */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-700 space-y-3">
          <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            2. Operational Safety Checks
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {safetyChecks.map((item, idx) => (
              <div
                key={idx}
                className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl flex items-center justify-between text-xs"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                    item.status === 'CONFIRMED'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : item.status === 'NOT_APPLICABLE'
                      ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Section 3: Route & Patient Specifics */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-700 p-4 bg-slate-50 dark:bg-slate-900 rounded-xl text-xs space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Pickup:</span>{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{booking.route.pickupAddress}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Destination:</span>{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{booking.route.destinationHospital}</span> ({booking.route.distanceKm} km)
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowReturnModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 cursor-pointer"
          >
            <RotateCcw size={14} />
            <span>Return to Verification (OPS-S16)</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/ops/bookings/${booking.id}/quote/new`)}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
          >
            <FileText size={14} />
            <span>Proceed to Quote Builder</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Return to Verification Dialog (OPS-S16) */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <RotateCcw className="text-amber-600" size={18} />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Return to Verification
                </h3>
              </div>
              <button aria-label="Close" onClick={() => setShowReturnModal(false)} className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Returning booking <strong className="text-slate-900 dark:text-white">{booking.reference}</strong> back to
              Verification Pending. All previous call logs and quote drafts will be preserved in history.
            </p>

            {error && (
              <div className="p-2.5 bg-red-50 text-red-800 border border-red-200 rounded-lg text-xs">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reason for Clarification *
              </label>
              <textarea
                rows={3}
                required
                placeholder="e.g. Destination hospital CCU bed availability changed; need to re-verify receiving facility before quoting."
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowReturnModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={returning}
                onClick={handleReturnToVerification}
                className="px-5 py-2 text-xs font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {returning ? 'Returning...' : 'Confirm Return'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
