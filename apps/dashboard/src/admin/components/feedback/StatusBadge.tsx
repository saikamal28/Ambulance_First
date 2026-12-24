import React from 'react';
import { getStatusMeta, VARIANT_STYLES } from '../../lib/statusMap';

interface StatusBadgeProps {
  kind: 'booking' | 'quotation' | 'trip' | 'fleet' | 'staff' | 'general';
  value: string | undefined | null;
  className?: string;
  showDot?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  kind,
  value,
  className = '',
  showDot = true,
}) => {
  const meta = getStatusMeta(kind, value);
  const styles = VARIANT_STYLES[meta.variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-[12px] font-medium leading-5 select-none ${className}`}
      style={{
        backgroundColor: styles.bg,
        color: styles.text,
      }}
      title={meta.description || meta.label}
    >
      {showDot && (
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: styles.dot }}
          aria-hidden="true"
        />
      )}
      <span>{meta.label}</span>
    </span>
  );
};
