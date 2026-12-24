import React from 'react';
import { Link } from 'react-router-dom';
import { RotateCw } from 'lucide-react';

export interface KpiTileProps {
  id?: string;
  label: string;
  value: string | number;
  delta?: {
    text: string;
    isPositiveGood?: boolean; // If false, an increase is bad (red), e.g. cancellations
    isUp?: boolean;
    comparisonText?: string;
  };
  caption?: string;
  tint: 'peach' | 'sage' | 'blue' | 'mint' | 'pink';
  href?: string;
  isLoading?: boolean;
  isUnavailable?: boolean;
  onRetry?: () => void;
}

const TINT_BG = {
  peach: '#FDF0E5',
  sage: '#EDF5E8',
  blue: '#E9EFFC',
  mint: '#E8F5EF',
  pink: '#F7E9EA',
};

export const KpiTile: React.FC<KpiTileProps> = ({
  label,
  value,
  delta,
  caption,
  tint,
  href,
  isLoading = false,
  isUnavailable = false,
  onRetry,
}) => {
  // Delta chip colors
  let deltaBg = '#DDF3E4';
  let deltaText = '#166534';

  if (delta) {
    const isUp = delta.isUp ?? true;
    const isPositiveGood = delta.isPositiveGood ?? true;
    // If an increase is bad (like cancellations going up), render red
    const isBad = (isUp && !isPositiveGood) || (!isUp && isPositiveGood);
    if (isBad) {
      deltaBg = '#FDE3E3';
      deltaText = '#B91C1C';
    } else {
      deltaBg = '#DDF3E4';
      deltaText = '#166534';
    }
  }

  const content = (
    <div
      className="p-5 rounded-[14px] flex flex-col justify-between h-[124px] min-w-[170px] w-full transition-transform hover:-translate-y-0.5 focus-within:ring-2 focus-within:ring-[#2563EB] relative group"
      style={{ backgroundColor: TINT_BG[tint] }}
    >
      {/* Top Label */}
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <span className="text-[13px] font-normal text-[#111827]">{label}</span>
      </div>

      {/* Metric Value */}
      <div className="my-auto">
        {isLoading ? (
          <div className="h-7 w-24 bg-black/10 rounded animate-pulse" />
        ) : isUnavailable ? (
          <div className="flex items-baseline gap-2">
            <span className="text-[26px] font-semibold text-[#596273] tracking-tight tabular-nums">—</span>
            <span className="text-[11px] text-[#596273]">Data unavailable</span>
            {onRetry && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRetry();
                }}
                className="text-[11px] text-[#1257D6] hover:underline inline-flex items-center gap-0.5"
              >
                <RotateCw className="w-2.5 h-2.5" /> Retry
              </button>
            )}
          </div>
        ) : (
          <span className="text-[26px] font-semibold text-[#111827] tracking-tight tabular-nums leading-none">
            {value}
          </span>
        )}
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-1.5 text-[11px]">
        {delta && !isUnavailable ? (
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center px-1.5 py-0.5 rounded-[4px] font-medium"
              style={{ backgroundColor: deltaBg, color: deltaText }}
            >
              {delta.text}
            </span>
            {delta.comparisonText && (
              <span className="text-[#596273] font-normal truncate">{delta.comparisonText}</span>
            )}
          </div>
        ) : caption && !isUnavailable ? (
          <span className="text-[#596273] font-normal truncate">{caption}</span>
        ) : (
          <span className="text-[#596273]">&nbsp;</span>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link to={href} className="block outline-none focus:outline-none rounded-[14px]">
        {content}
      </Link>
    );
  }

  return content;
};
