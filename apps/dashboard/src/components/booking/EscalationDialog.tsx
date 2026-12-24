import { showSaveError } from '../../shared/afBus';
import React, { useState } from 'react';
import { AlertTriangle, X, ShieldAlert, ArrowRight } from 'lucide-react';
import { CustomerCareBooking } from '../../features/customer-care/domain/types';

interface EscalationDialogProps {
  booking: CustomerCareBooking;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string, severity: string) => Promise<void>;
}

export const EscalationDialog: React.FC<EscalationDialogProps> = ({
  booking,
  isOpen,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState('CRITICAL');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;

    setIsSubmitting(true);
    try {
      await onConfirm(reason, severity);
      onClose();
    } catch (err) {
      showSaveError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="escalation-dialog-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-red-200 dark:border-red-900 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
            <AlertTriangle size={20} className="shrink-0" />
            <h2 id="escalation-dialog-title" className="text-sm font-bold">
              Escalate Request to Supervisor
            </h2>
          </div>
          <button
            aria-label="Close"
            onClick={onClose}
            className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Target Booking Summary */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                {booking.reference}
              </span>
              <span className="text-slate-500">{booking.route.pickupCity}</span>
            </div>
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Patient: {booking.patient.name} ({booking.patient.age}y, {booking.patient.gender})
            </div>
            <div className="text-slate-500 line-clamp-1">
              Condition: {booking.patient.conditionSummary}
            </div>
          </div>

          {/* Operational Disclaimer Note (Mandatory) */}
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert size={16} className="shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Notice:</strong> This escalation alerts the Customer Care Lead & Dispatch Supervisor. This is an operational workflow escalation, <em>not a clinical triage assessment</em>. In an immediate life threat, ensure the caller has been instructed to call 108/112.
            </p>
          </div>

          {/* Severity Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Escalation Severity
            </label>
            <select
              aria-label="Escalation Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="CRITICAL">Critical Emergency (Immediate Supervisor Intervention)</option>
              <option value="CLINICAL_DISCREPANCY">Clinical / Equipment Discrepancy (Doctor required)</option>
              <option value="RECEIVING_HOSPITAL_REFUSAL">Receiving Hospital Bed Unavailable</option>
              <option value="CALLER_DISTRESS">Extreme Caller Distress / Aggression</option>
              <option value="SYSTEM_EXCEPTION">Operational / Route Exception</option>
            </select>
          </div>

          {/* Reason & Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Confirmed Facts & Escalation Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              placeholder="State what facts were confirmed with the caller and why supervisor intervention is needed..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:bg-white focus:border-red-500"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <span>{isSubmitting ? 'Escalating...' : 'Confirm Escalation'}</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
