import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Check,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import {
  CustomerCareBooking,
  CallOutcome,
  VerificationChecklist,
} from '../domain/types';
import { CALL_OUTCOMES } from '../domain/callOutcomes';
import { validateVerificationChecklist, VERIFICATION_ITEMS } from '../domain/verificationRules';
import { StatusBadge } from '../../../components/booking/StatusBadge';
import { EscalationDialog } from '../../../components/booking/EscalationDialog';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { showSaveError } from '../../../shared/afBus';
import { currentStaffId, currentStaffName } from '../../../shared/opsServer';

export const VerificationPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Modals
  const [isEscalateOpen, setIsEscalateOpen] = useState(false);

  // Step 1: Call state
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callDurationSeconds, setCallDurationSeconds] = useState(0);
  const [selectedOutcome, setSelectedOutcome] = useState<CallOutcome>('REACHED');
  const [callNotes, setCallNotes] = useState('');
  const [isSavingCall, setIsSavingCall] = useState(false);

  // Step 2: Verification checklist state (big toggles)
  const [checklist, setChecklist] = useState<VerificationChecklist>({
    patientConditionReviewed: false,
    supportNeedsReviewed: false,
    routeConfirmed: false,
    timingConfirmed: false,
    patientCondition: 'PENDING',
    oxygenTherapy: 'PENDING',
    ventilatorReadiness: 'PENDING',
    doctorRequirement: 'PENDING',
    receivingBedSecured: 'PENDING',
    routePriorityCleared: 'PENDING',
    clinicalNotes: '',
  });

  // Step 3: Submitting
  const [isSubmittingVerification, setIsSubmittingVerification] = useState(false);
  const [isVerifiedSuccess, setIsVerifiedSuccess] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const loadBooking = async () => {
    if (!bookingId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await customerCareApi.getBookingDetails(bookingId);
      setBooking(data);

      if (data.verification) {
        setChecklist((prev) => ({
          ...prev,
          ...data.verification,
        }));
      }

      if (data.status === 'VERIFIED') {
        setCurrentStep(3);
        setIsVerifiedSuccess(true);
      } else if (data.callAttemptsCount > 0) {
        setCurrentStep(2);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load booking.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBooking();
  }, [bookingId]);

  // Stopwatch timer
  useEffect(() => {
    if (isTimerRunning) {
      timerRef.current = setInterval(() => {
        setCallDurationSeconds((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning]);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStartCall = () => {
    setIsTimerRunning(true);
    if (booking?.caller.phone) {
      window.location.href = `tel:${booking.caller.phone}`;
    }
  };

  // Step 1 -> Step 2
  const handleSaveCallAndNext = async () => {
    if (!booking) return;
    setIsSavingCall(true);
    try {
      await customerCareApi.saveCallLog({
        bookingId: booking.id,
        agentId: currentStaffId(),
        agentName: currentStaffName(),
        durationSeconds: callDurationSeconds,
        outcome: selectedOutcome,
        notes: callNotes.trim(),
      });

      setIsTimerRunning(false);

      // Outcome routing
      if (selectedOutcome === 'REACHED' || selectedOutcome === 'DETAILS_CHANGED') {
        setCurrentStep(2);
      } else {
        // If no answer or customer cancelled, return to request
        navigate(`/staff/customer-care/bookings/${booking.id}`);
      }
    } catch (err) {
      showSaveError(err);
    } finally {
      setIsSavingCall(false);
    }
  };

  // Checklist validation
  const validationResult = validateVerificationChecklist(checklist, booking);
  const completedChecklistItems = new Set(
    validationResult.problems.map((problem) => problem.itemId)
  );
  const completedChecklistCount = VERIFICATION_ITEMS.length - completedChecklistItems.size;

  // Step 2 -> Step 3
  const handleSubmitVerification = async () => {
    if (!booking || !validationResult.isValid) return;
    setIsSubmittingVerification(true);
    try {
      const result = await customerCareApi.verifyBooking({
        bookingId: booking.id,
        agentId: currentStaffId(),
        agentName: currentStaffName(),
        checklist,
      });

      setBooking(result);
      setIsVerifiedSuccess(true);
      setCurrentStep(3);
    } catch (err: any) {
      setError(err?.message || 'Verification rejected by server.');
    } finally {
      setIsSubmittingVerification(false);
    }
  };

  if (isLoading && !booking) {
    return <LoadingState message="Loading call console..." rows={5} />;
  }

  if (error || !booking) {
    return <ErrorState message={error || 'Booking not found'} onRetry={loadBooking} />;
  }

  return (
    <div className="space-y-6 max-w-[800px] mx-auto pb-12">
      {/* Top Bar with back link and calm Escalate button */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => navigate(`/staff/customer-care/bookings/${booking.id}`)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
        >
          <ArrowLeft size={13} />
          <span>Back to booking</span>
        </button>

        <button
          onClick={() => setIsEscalateOpen(true)}
          className="text-xs font-semibold text-red-700 hover:text-red-800 hover:underline cursor-pointer flex items-center gap-1"
        >
          <AlertTriangle size={13} />
          <span>Escalate to supervisor</span>
        </button>
      </div>

      <nav aria-label="Booking workflow" className="grid grid-cols-3 gap-2">
        {[
          { step: 1, label: 'Contact requester' },
          { step: 2, label: 'Verify details' },
          { step: 3, label: 'Ready for quote' },
        ].map(({ step, label }) => {
          const isComplete = currentStep > step;
          const isCurrent = currentStep === step;
          return (
            <div
              key={step}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                isCurrent
                  ? 'border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200'
                  : isComplete
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/80 dark:bg-slate-800">
                {isComplete ? <Check size={13} /> : step}
              </span>
              <span>{label}</span>
            </div>
          );
        })}
      </nav>

      {/* 3-Step Progress Bar at top: 1 Call -> 2 Verify -> 3 Review */}
      <div className="bg-surface text-fg rounded-xl border border-line p-4 shadow-sm">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <div className={`flex items-center gap-2 ${currentStep === 1 ? 'text-teal-700 dark:text-teal-400 font-bold' : currentStep > 1 ? 'text-emerald-700' : ''}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${currentStep === 1 ? 'bg-teal-600 text-white' : currentStep > 1 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
              {currentStep > 1 ? <Check size={13} /> : '1'}
            </span>
            <span>1. Call</span>
          </div>

          <div className="flex-1 h-0.5 bg-slate-200 dark:bg-slate-800 mx-4" />

          <div className={`flex items-center gap-2 ${currentStep === 2 ? 'text-teal-700 dark:text-teal-400 font-bold' : currentStep > 2 ? 'text-emerald-700' : ''}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${currentStep === 2 ? 'bg-teal-600 text-white' : currentStep > 2 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
              {currentStep > 2 ? <Check size={13} /> : '2'}
            </span>
            <span>2. Verify</span>
          </div>

          <div className="flex-1 h-0.5 bg-slate-200 dark:bg-slate-800 mx-4" />

          <div className={`flex items-center gap-2 ${currentStep === 3 ? 'text-teal-700 dark:text-teal-400 font-bold' : ''}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${currentStep === 3 ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
              3
            </span>
            <span>3. Review</span>
          </div>
        </div>
      </div>

      {/* Patient header snippet */}
      <div className="bg-surface text-fg rounded-xl border border-line p-4 flex items-center justify-between text-xs shadow-sm">
        <div>
          <span className="font-semibold text-slate-900 dark:text-white text-sm">
            {booking.patient.name}, {booking.patient.age}y
          </span>
          <span className="text-slate-500 dark:text-slate-400 ml-2">({booking.patient.conditionSummary})</span>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      {/* STEP 1: CALL (shown only when currentStep === 1) */}
      {currentStep === 1 && (
        <div className="bg-surface text-fg rounded-xl border border-line p-6 space-y-5 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Call the requester
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Contact the caller to review the patient's condition and transport needs
            </p>
          </div>

          {/* Large Tappable Call Card */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                Caller: {booking.caller.name} ({booking.caller.relationship})
              </div>
              <div className="text-base font-bold text-slate-900 dark:text-white font-mono mt-0.5">
                {booking.caller.phone}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {formatTimer(callDurationSeconds)}
              </span>

              <button
                type="button"
                onClick={handleStartCall}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <Phone size={15} />
                <span>Call now</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTimerRunning(!isTimerRunning)}
                className="p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                title={isTimerRunning ? 'Pause timer' : 'Start timer'}
              >
                {isTimerRunning ? <Pause size={15} /> : <Play size={15} />}
              </button>
            </div>
          </div>

          {/* Outcome Selector with large tappable buttons */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Call outcome
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[
                { code: 'REACHED', label: 'Reached and spoke with caller' },
                { code: 'NO_ANSWER', label: 'No answer / Ringing' },
                { code: 'BUSY_UNAVAILABLE', label: 'Busy / Switched off' },
                { code: 'DETAILS_CHANGED', label: 'Details or condition changed' },
                { code: 'CUSTOMER_WANTS_TO_CANCEL', label: 'Customer wants to cancel' },
                { code: 'ESCALATION_NEEDED', label: 'Escalation required' },
              ].map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setSelectedOutcome(item.code as CallOutcome)}
                  className={`p-3 text-left rounded-xl border transition-colors cursor-pointer ${
                    selectedOutcome === item.code
                      ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 font-semibold ring-1 ring-teal-600'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Call notes
            </label>
            <textarea
              rows={2}
              value={callNotes}
              onChange={(e) => setCallNotes(e.target.value)}
              placeholder="Spoke with caller, confirmed patient condition and address..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Step 1 Action */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={handleSaveCallAndNext}
              disabled={isSavingCall}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
            >
              <span>{isSavingCall ? 'Saving...' : 'Next: Verify checklist'}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: VERIFY CHECKLIST (shown only when currentStep === 2) */}
      {currentStep === 2 && (
        <div className="bg-surface text-fg rounded-xl border border-line p-6 space-y-6 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Verify required details
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review all business and safety checks before moving this booking to Ready for quote.
            </p>
          </div>

          {/* Simple Checklist with Big Toggles */}
          <div className="space-y-3 text-xs">
            {/* 1. Patient condition */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white text-sm">
                  Patient condition reviewed
                </div>
                <div className="text-slate-500 text-xs">
                  Consciousness, mobility, and reported symptoms verified
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setChecklist((current) => {
                    const confirmed = !current.patientConditionReviewed;
                    return {
                      ...current,
                      patientConditionReviewed: confirmed,
                      patientCondition: confirmed ? 'CONFIRMED' : 'PENDING',
                    };
                  })
                }
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  checklist.patientConditionReviewed && checklist.patientCondition === 'CONFIRMED'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {checklist.patientConditionReviewed && checklist.patientCondition === 'CONFIRMED' ? '✓ Confirmed' : 'Confirm'}
              </button>
            </div>

            {/* 2. Medical support needs */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white text-sm">
                  Medical & equipment needs
                </div>
                <div className="text-slate-500 text-xs">
                  Oxygen (4 LPM), ventilator, and doctor-on-board requirements
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setChecklist((current) => {
                    const confirmed = !current.supportNeedsReviewed;
                    const requirements = booking.requirements;
                    const itemNotes = { ...current.itemNotes };
                    const statusForRequirement = (
                      required: boolean,
                      itemId: 'oxygenTherapy' | 'ventilatorReadiness' | 'doctorRequirement'
                    ) => {
                      if (required) {
                        delete itemNotes[itemId];
                        return 'CONFIRMED' as const;
                      }
                      itemNotes[itemId] = 'Not required for this booking';
                      return 'NOT_APPLICABLE' as const;
                    };

                    return {
                      ...current,
                      supportNeedsReviewed: confirmed,
                      oxygenTherapy: confirmed
                        ? statusForRequirement(
                            Boolean(requirements?.oxygenRequired || booking.flags.oxygenRequired),
                            'oxygenTherapy'
                          )
                        : 'PENDING',
                      ventilatorReadiness: confirmed
                        ? statusForRequirement(
                            Boolean(requirements?.ventilatorRequired || booking.flags.ventilatorRequired),
                            'ventilatorReadiness'
                          )
                        : 'PENDING',
                      doctorRequirement: confirmed
                        ? statusForRequirement(Boolean(requirements?.doctorRequired), 'doctorRequirement')
                        : 'PENDING',
                      itemNotes: confirmed ? itemNotes : {
                        ...itemNotes,
                        oxygenTherapy: '',
                        ventilatorReadiness: '',
                        doctorRequirement: '',
                      },
                    };
                  })
                }
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  checklist.supportNeedsReviewed &&
                  !['PENDING', 'UNABLE_TO_CONFIRM'].includes(checklist.oxygenTherapy) &&
                  !['PENDING', 'UNABLE_TO_CONFIRM'].includes(checklist.ventilatorReadiness) &&
                  !['PENDING', 'UNABLE_TO_CONFIRM'].includes(checklist.doctorRequirement)
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {checklist.supportNeedsReviewed &&
                !['PENDING', 'UNABLE_TO_CONFIRM'].includes(checklist.oxygenTherapy) &&
                !['PENDING', 'UNABLE_TO_CONFIRM'].includes(checklist.ventilatorReadiness) &&
                !['PENDING', 'UNABLE_TO_CONFIRM'].includes(checklist.doctorRequirement)
                  ? '✓ Confirmed'
                  : 'Confirm'}
              </button>
            </div>

            {/* 3. Pickup & Destination */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white text-sm">
                  Pickup & destination hospital
                </div>
                <div className="text-slate-500 text-xs">
                  {booking.route.pickupAddress} → {booking.route.destinationHospital}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChecklist((current) => ({
                    ...current,
                    routeConfirmed: !current.routeConfirmed,
                  }));
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  checklist.routeConfirmed
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {checklist.routeConfirmed ? '✓ Confirmed' : 'Confirm'}
              </button>
            </div>

          </div>

          <div
            className={`rounded-xl border px-3.5 py-3 text-xs ${
              validationResult.isValid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
            role="status"
          >
            {validationResult.isValid ? (
              <p className="font-semibold">
                All required checks are complete. You can submit verification.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-semibold">
                  {completedChecklistCount} of {VERIFICATION_ITEMS.length} checks complete
                  <span className="font-normal">
                    {' '}· {VERIFICATION_ITEMS.length - completedChecklistCount} need review
                  </span>
                </p>
                <details className="group">
                  <summary className="w-fit cursor-pointer list-none font-semibold underline decoration-dotted underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
                    View missing items
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 border-t border-amber-200 pt-2 pl-4 dark:border-amber-800">
                    {validationResult.problems.map((problem, index) => (
                      <li key={`${problem.itemId}-${index}`}>{problem.message}</li>
                    ))}
                  </ul>
                </details>
              </div>
            )}
          </div>

          {/* Step 2 Actions */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              ← Back to call step
            </button>

            <button
              type="button"
              onClick={handleSubmitVerification}
              disabled={!validationResult.isValid || isSubmittingVerification}
              aria-describedby="verification-submit-hint"
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:opacity-70 rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              <span>{isSubmittingVerification ? 'Submitting verification...' : 'Submit verification'}</span>
              <ArrowRight size={15} />
            </button>
          </div>
          <p id="verification-submit-hint" className="text-right text-[11px] text-slate-500">
            Submitting saves the verified checklist and moves this booking to Ready for quote.
          </p>
        </div>
      )}

      {/* STEP 3: REVIEW & PROCEED TO QUOTE (shown only when currentStep === 3) */}
      {currentStep === 3 && (
        <div className="bg-surface text-fg rounded-xl border border-line p-6 space-y-6 shadow-sm">
          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex items-start gap-3">
            <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold">
                Booking details verified
              </h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                Status is confirmed as <strong>Ready for quote</strong>. You can now build and dispatch the quotation to the customer.
              </p>
            </div>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-2">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Verified details summary
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-400 text-xs">
              <div>Patient: <strong>{booking.patient.name} ({booking.patient.age}y)</strong></div>
              <div>Route: <strong>{booking.route.pickupCity} → {booking.route.destinationHospital}</strong></div>
              <div>Timing: <strong>{booking.timing.isImmediate ? 'Immediate' : 'Scheduled'}</strong></div>
              <div>Verified by: <strong>{booking.verification?.verifiedBy ?? currentStaffName()}</strong></div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/staff/customer-care/requests')}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Return to requests
            </button>

            <button
              type="button"
              onClick={() => navigate(`/staff/customer-care/bookings/${booking.id}/quote/new`)}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              <span>Prepare quote</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Immediate Escalation Modal */}
      <EscalationDialog
        booking={booking}
        isOpen={isEscalateOpen}
        onClose={() => setIsEscalateOpen(false)}
        onConfirm={async (reason, severity) => {
          await customerCareApi.escalateBooking(booking.id, reason, severity, currentStaffName());
          loadBooking();
        }}
      />
    </div>
  );
};
