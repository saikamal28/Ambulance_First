import { showSaveError } from '../../shared/afBus';
import React, { useState } from 'react';
import { XCircle, X } from 'lucide-react';
import { CustomerCareBooking } from '../../features/customer-care/domain/types';

interface CancelResolveDialogProps {
  booking: CustomerCareBooking;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export const CancelResolveDialog: React.FC<CancelResolveDialogProps> = ({
  booking,
  isOpen,
  onClose,
  onConfirm,
}) => {
  const [reasonCategory, setReasonCategory] = useState('CUSTOMER_ARRANGED_ALTERNATE');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const fullReason = `[${reasonCategory}] ${notes.trim() || 'No additional notes'}`;
      await onConfirm(fullReason);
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
      aria-labelledby="cancel-dialog-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
            <XCircle size={18} />
            <h2 id="cancel-dialog-title" className="text-sm font-bold">
              Cancel / Resolve Booking {booking.reference}
            </h2>
          </div>
          <button aria-label="Close" onClick={onClose} className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-600 rounded cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Record the confirmed cancellation reason. This action terminates active dispatch tracking and logs an immutable audit event. No records are deleted.
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Cancellation Category
            </label>
            <select
              aria-label="Cancellation Category"
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="CUSTOMER_ARRANGED_ALTERNATE">Requester arranged alternate private vehicle</option>
              <option value="GOVT_AMBULANCE_REACHED">State 108 / 112 emergency ambulance arrived first</option>
              <option value="PATIENT_DECLINED_TRANSPORT">Patient refused transport / condition stabilized</option>
              <option value="HOSPITAL_ADMISSION_CANCELLED">Receiving hospital admission cancelled</option>
              <option value="DUPLICATE_ENTRY">Duplicate request resolved to existing booking</option>
              <option value="OTHER">Other operational reason</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Operational Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Spoke with caller... confirmed details..."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
