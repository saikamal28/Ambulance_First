import React from 'react';
import { usePrototype } from '../../lib/prototypeContext';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = usePrototype();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-[360px] w-full pointer-events-none">
      {toasts.map((toast) => {
        let Icon = Info;
        let bg = 'bg-white border-[#ECEEF3] text-[#111827]';
        let iconColor = 'text-[#1257D6]';

        if (toast.type === 'success') {
          Icon = CheckCircle2;
          iconColor = 'text-[#16A34A]';
        } else if (toast.type === 'error') {
          Icon = AlertCircle;
          iconColor = 'text-[#E5393B]';
        } else if (toast.type === 'warning') {
          Icon = AlertTriangle;
          iconColor = 'text-[#F59E0B]';
        }

        return (
          <div
            key={toast.id}
            role="alert"
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-[12px] border shadow-[0_8px_24px_rgba(17,24,39,0.08)] bg-white ${bg} animate-in fade-in slide-in-from-top-2 duration-200`}
          >
            <Icon className={`w-5 h-5 shrink-0 mt-0.5 stroke-[1.5] ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <h4 className="text-[13px] font-semibold text-[#111827]">{toast.title}</h4>
              {toast.message && (
                <p className="text-[12px] text-[#596273] mt-0.5 leading-snug">{toast.message}</p>
              )}
            </div>
            <button
              aria-label="Close"
              onClick={() => removeToast(toast.id)}
              className="p-1 text-[#667085] hover:text-[#111827] rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
