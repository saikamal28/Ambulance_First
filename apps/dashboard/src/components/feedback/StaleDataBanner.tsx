import React, { useState, useEffect } from 'react';
import { RefreshCw, Clock } from 'lucide-react';

interface StaleDataBannerProps {
  lastUpdated: Date;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export const StaleDataBanner: React.FC<StaleDataBannerProps> = ({
  lastUpdated,
  onRefresh,
  isRefreshing = false,
}) => {
  const [elapsedText, setElapsedText] = useState('just now');

  useEffect(() => {
    const update = () => {
      const diffMs = Date.now() - lastUpdated.getTime();
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) {
        setElapsedText('just now');
      } else if (mins === 1) {
        setElapsedText('1 min ago');
      } else {
        setElapsedText(`${mins} mins ago`);
      }
    };

    update();
    const interval = setInterval(update, 15000);
    return () => clearInterval(interval);
  }, [lastUpdated]);

  return (
    <div className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100/80 dark:bg-slate-800/80 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
      <div className="flex items-center gap-1.5">
        <Clock size={12} className="shrink-0" />
        <span>Queue synchronized {elapsedText}</span>
      </div>
      <button
        onClick={onRefresh}
        disabled={isRefreshing}
        className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 disabled:opacity-50 cursor-pointer transition-colors"
      >
        <RefreshCw size={11} className={`shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
        <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
      </button>
    </div>
  );
};
