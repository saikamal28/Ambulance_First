import React, { useEffect, useRef } from 'react';
import { X, PhoneCall, CheckSquare, Calculator, Send, UserCheck, ShieldCheck, ChevronRight } from 'lucide-react';

interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  startTour?: () => void;
}

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({ isOpen, onClose, startTour }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      modalRef.current?.focus();
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden outline-none animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center text-teal-700 dark:text-teal-300 font-bold text-sm">
              AF
            </div>
            <div>
              <h2 id="help-guide-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                Customer Care 5-Step Operational Flow
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Single-owner procedure from first call to customer decision
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close help guide"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content - 5 Steps */}
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Step 1 */}
          <div className="flex gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0 font-bold text-xs">
              1
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">STEP 1</span>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Call the Requester
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Reach the caller immediately. Check patient urgency, consciousness, and verify if hospital transfer is active.
              </p>
            </div>
          </div>

          {/* Step 2 */}
          <div className="flex gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0 font-bold text-xs">
              2
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-teal-600 uppercase tracking-wider">STEP 2</span>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Verify Required Checklist
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Confirm patient condition, route addresses, oxygen/ventilator readiness, doctor requirement, and destination hospital bed.
              </p>
            </div>
          </div>

          {/* Step 3 */}
          <div className="flex gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-700 dark:text-sky-300 shrink-0 font-bold text-xs">
              3
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-sky-600 uppercase tracking-wider">STEP 3</span>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Prepare Quotation
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Use the Quote Builder to pick ambulance category (BLS/ALS/ICU/Ventilator), calculate mileage, add equipment/staff, and apply eligible discounts (discounts &gt; 10% require supervisor approval).
              </p>
            </div>
          </div>

          {/* Step 4 */}
          <div className="flex gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-700 dark:text-indigo-300 shrink-0 font-bold text-xs">
              4
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">STEP 4</span>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Send Quote to Customer
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Send the itemized quote to the Customer app. The customer gets a notification and accepts or declines it there. Pressing send twice does not create a second quote.
              </p>
            </div>
          </div>

          {/* Step 5 */}
          <div className="flex gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0 font-bold text-xs">
              5
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">STEP 5</span>
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Customer Decision & Follow-up
                </h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Track customer reply. On Accepted, status becomes "Accepted – ready for dispatch". If rejected or expired, offer Revise & resend.
              </p>
            </div>
          </div>

          {/* Operational Policy Box */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck size={16} className="text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <strong>Dispatch Rule:</strong> Accepted ≠ Paid ≠ Dispatched. Payment confirmation and vehicle assignment are handled outside this dashboard.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer"
          >
            Got it, return to dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
