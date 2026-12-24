import React from 'react';
import { FolderOpen, RotateCw, AlertTriangle, ShieldAlert, Clock } from 'lucide-react';

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({
  title = 'No records found',
  description = 'There are no items matching your criteria.',
  actionLabel,
  onAction,
  icon,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center bg-white rounded-[14px] border border-[#ECEEF3]">
      <div className="w-12 h-12 rounded-[12px] bg-[#F1F5FD] text-[#596273] flex items-center justify-center mb-3">
        {icon || <FolderOpen className="w-6 h-6 stroke-[1.5]" />}
      </div>
      <h3 className="text-[15px] font-semibold text-[#111827]">{title}</h3>
      <p className="text-[13px] text-[#596273] max-w-sm mt-1">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 px-3.5 py-1.5 text-[13px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px] hover:bg-[#F8FAFC] transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

export const ErrorState: React.FC<{
  title?: string;
  message?: string;
  onRetry?: () => void;
}> = ({
  title = 'Unable to load operational data',
  message = 'A secure service error occurred while fetching information. No records were modified.',
  onRetry,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center bg-[#FEF2F2] rounded-[14px] border border-[#FDE3E3]">
      <div className="w-12 h-12 rounded-[12px] bg-[#FDE3E3] text-[#B91C1C] flex items-center justify-center mb-3">
        <AlertTriangle className="w-6 h-6 stroke-[1.5]" />
      </div>
      <h3 className="text-[15px] font-semibold text-[#991B1B]">{title}</h3>
      <p className="text-[13px] text-[#B91C1C] max-w-md mt-1">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium text-[#991B1B] bg-white border border-[#FCA5A5] rounded-[8px] hover:bg-[#FEF2F2] transition-colors shadow-xs"
        >
          <RotateCw className="w-4 h-4" />
          <span>Retry request</span>
        </button>
      )}
    </div>
  );
};

export const PermissionDenied: React.FC<{
  title?: string;
  message?: string;
}> = ({
  title = 'Access Restricted',
  message = "You don't have permission to view or manage this operational record.",
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-10 text-center bg-[#F3F4F6] rounded-[14px] border border-[#E5E7EB]">
      <div className="w-12 h-12 rounded-[12px] bg-white text-[#4B5563] flex items-center justify-center mb-3 border border-[#E5E7EB]">
        <ShieldAlert className="w-6 h-6 stroke-[1.5]" />
      </div>
      <h3 className="text-[16px] font-semibold text-[#111827]">{title}</h3>
      <p className="text-[13px] text-[#596273] max-w-md mt-1">{message}</p>
      <div className="mt-4 text-[12px] text-[#667085]">
        Role boundary enforced: Admin role cannot access or override records owned by other modules.
      </div>
    </div>
  );
};

export const StaleDataBanner: React.FC<{
  lastUpdated?: string;
  onRefresh?: () => void;
}> = ({ lastUpdated = 'a while ago', onRefresh }) => {
  return (
    <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 px-4 py-2.5 bg-[#FFF8EB] border border-[#FDE68A] rounded-[10px] text-[#92400E] text-[13px] mb-4">
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 text-[#B45309] shrink-0 stroke-[1.5]" />
        <span>
          <strong>Data may be stale:</strong> Operations cache was last synchronized {lastUpdated}.
        </span>
      </div>
      {onRefresh && (
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium bg-white border border-[#FCD34D] rounded-[6px] hover:bg-[#FEF3C7] transition-colors text-[#78350F]"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      )}
    </div>
  );
};
