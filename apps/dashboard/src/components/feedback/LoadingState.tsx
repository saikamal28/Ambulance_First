import React from 'react';

interface LoadingStateProps {
  message?: string;
  rows?: number;
}

export const LoadingState: React.FC<LoadingStateProps> = ({ message = 'Loading requests...', rows = 5 }) => {
  return (
    <div className="w-full space-y-3 p-4 animate-pulse">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/4"></div>
        <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/6"></div>
      </div>
      <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{message}</div>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex items-center justify-between gap-4"
        >
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/5"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/6"></div>
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/6"></div>
        </div>
      ))}
    </div>
  );
};
