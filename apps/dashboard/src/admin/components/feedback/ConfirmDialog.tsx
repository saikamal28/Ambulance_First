import { errorMessage } from '../../../shared/errors';
import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  variant?: 'danger' | 'warning' | 'info';
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm Action',
  cancelLabel = 'Cancel',
  isDestructive = false,
  variant,
  requireReason = false,
  reasonPlaceholder = 'Enter required operational justification or reason...',
}) => {
  const [reason, setReason] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
      setIsPending(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isPending, onClose]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (requireReason && !reason.trim()) {
      setError('A reason is required to execute this operational change.');
      return;
    }
    setError(null);
    setIsPending(true);
    try {
      await onConfirm(reason);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Operation failed. Please try again.');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40 backdrop-blur-[2px] transition-opacity"
    >
      <div className="bg-white rounded-[14px] w-full max-w-[440px] border border-[#ECEEF3] shadow-[0_8px_24px_rgba(17,24,39,0.12)] p-6 relative">
        <button
          onClick={onClose}
          disabled={isPending}
          className="absolute top-4 right-4 p-1 text-[#667085] hover:text-[#111827] rounded-md transition-colors"
          aria-label="Close dialog"
        >
          <X className="w-5 h-5 stroke-[1.5]" />
        </button>

        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 ${
              isDestructive ? 'bg-[#FDE3E3] text-[#B91C1C]' : 'bg-[#E9EFFC] text-[#1D4ED8]'
            }`}
          >
            <AlertTriangle className="w-5 h-5 stroke-[1.5]" />
          </div>
          <div>
            <h3 className="text-[17px] font-semibold text-[#111827] leading-snug">{title}</h3>
            <p className="text-[13px] text-[#596273] mt-1.5 leading-relaxed">{description}</p>
          </div>
        </div>

        {requireReason && (
          <div className="mt-4">
            <label className="block text-[12px] font-medium text-[#374151] mb-1">
              Operational Justification <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea
              ref={inputRef}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              rows={3}
              placeholder={reasonPlaceholder}
              className="w-full text-[13px] rounded-[8px] border border-[#D9DDE5] p-2.5 bg-white text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        )}

        {error && (
          <div className="mt-3 p-2 bg-[#FEF2F2] border border-[#FDE3E3] rounded-[6px] text-[12px] text-[#B91C1C]">
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isPending}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium rounded-[8px] text-white transition-colors shadow-xs ${
              isDestructive
                ? 'bg-[#D92D2F] hover:bg-[#DC2626]'
                : 'bg-[#111318] hover:bg-[#23242B]'
            }`}
          >
            {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const EscalateDialog: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  bookingRef: string;
  /** Resolves once the server has the escalation; a rejection is shown in the dialog. */
  onEscalate: (role: string, note: string) => Promise<void>;
}> = ({ isOpen, onClose, bookingRef, onEscalate }) => {
  const [targetDesk, setTargetDesk] = useState<'Duty Operator' | 'Senior Dispatch Operator'>('Duty Operator');
  const [note, setNote] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPending(true);
    setError(null);
    try {
      await onEscalate('Operator', `[Desk: ${targetDesk}] ${note}`);
      setNote('');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/40 backdrop-blur-[2px]"
    >
      <div className="bg-white rounded-[14px] w-full max-w-[440px] border border-[#ECEEF3] shadow-[0_8px_24px_rgba(17,24,39,0.12)] p-6 relative">
        <button
          aria-label="Close"
          onClick={onClose}
          className="absolute top-4 right-4 p-1 text-[#667085] hover:text-[#111827] rounded-md"
        >
          <X className="w-5 h-5 stroke-[1.5]" />
        </button>

        <h3 className="text-[17px] font-semibold text-[#111827]">
          Escalate {bookingRef}
        </h3>
        <p className="text-[13px] text-[#596273] mt-1">
          This opens a record in the Operations exceptions queue.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
              Escalate to Operator Desk
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetDesk('Duty Operator')}
                className={`p-2.5 text-left rounded-[8px] border text-[13px] transition-colors ${
                  targetDesk === 'Duty Operator'
                    ? 'border-[#2563EB] bg-[#E9EFFC] text-[#1D4ED8] font-medium'
                    : 'border-[#ECEEF3] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                }`}
              >
                Duty Operator
                <span className="block text-[11px] text-[#596273] mt-0.5 font-normal">
                  Booking verification & triage
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTargetDesk('Senior Dispatch Operator')}
                className={`p-2.5 text-left rounded-[8px] border text-[13px] transition-colors ${
                  targetDesk === 'Senior Dispatch Operator'
                    ? 'border-[#2563EB] bg-[#E9EFFC] text-[#1D4ED8] font-medium'
                    : 'border-[#ECEEF3] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                }`}
              >
                Senior Operator
                <span className="block text-[11px] text-[#596273] mt-0.5 font-normal">
                  Quotations & handover override
                </span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">
              Escalation Note / Context <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Explain the operational block or requested override..."
              className="w-full text-[13px] rounded-[8px] border border-[#D9DDE5] p-2.5 bg-white text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          {error && <p role="alert" className="text-[12px] text-[#B91C1C]">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || !note.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium rounded-[8px] text-white bg-[#111318] hover:bg-[#23242B] disabled:opacity-40"
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Send Escalation</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
