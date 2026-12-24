import React from 'react';

export const LoadingSkeleton: React.FC<{
  className?: string;
  lines?: number;
  height?: string;
}> = ({ className = '', lines = 3, height = 'h-5' }) => {
  return (
    <div className={`space-y-3 animate-pulse ${className}`}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className={`${height} bg-[#E5E7EB]/70 rounded-[8px] w-full ${
            i === lines - 1 && lines > 1 ? 'w-3/4' : ''
          }`}
        />
      ))}
    </div>
  );
};

export const TableLoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div className="w-full divide-y divide-[#ECEEF3] animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-3.5 px-4">
          <div className="w-8 h-8 rounded-[8px] bg-[#E5E7EB]/60 shrink-0" />
          <div className="w-28 h-4 rounded bg-[#E5E7EB]/60" />
          <div className="w-36 h-4 rounded bg-[#E5E7EB]/50 hidden sm:block" />
          <div className="w-24 h-4 rounded bg-[#E5E7EB]/50 ml-auto" />
          <div className="w-16 h-5 rounded-[6px] bg-[#E5E7EB]/60" />
        </div>
      ))}
    </div>
  );
};
