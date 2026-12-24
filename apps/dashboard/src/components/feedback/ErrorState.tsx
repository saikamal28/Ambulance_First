import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry: () => void;
  isRetrying?: boolean;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to synchronize requests',
  message,
  onRetry,
  isRetrying = false,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-xl my-4">
      <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/50 flex items-center justify-center text-red-600 dark:text-red-400 mb-3">
        <AlertTriangle size={24} aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-red-900 dark:text-red-200 mb-1">{title}</h3>
      <p className="text-xs text-red-700 dark:text-red-300 max-w-md mb-4">{message}</p>
      <button
        onClick={onRetry}
        disabled={isRetrying}
        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-sm"
      >
        <RotateCcw size={14} className={isRetrying ? 'animate-spin' : ''} />
        <span>{isRetrying ? 'Retrying...' : 'Retry operation'}</span>
      </button>
    </div>
  );
};
