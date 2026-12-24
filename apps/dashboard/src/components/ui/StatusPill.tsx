import React from 'react';

export type StatusPillVariant = 'danger' | 'warning' | 'success' | 'info' | 'neutral';

interface StatusPillProps {
  label: string;
  variant?: StatusPillVariant;
  size?: 'sm' | 'md';
  className?: string;
  title?: string;
}

const variantClasses: Record<StatusPillVariant, string> = {
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
  success: 'bg-success-soft text-success',
  info: 'bg-info-soft text-info',
  neutral: 'bg-surface-hover text-fg-muted',
};

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  variant = 'neutral',
  size = 'sm',
  className = '',
  title,
}) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap ${
      size === 'sm' ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-sm'
    } ${variantClasses[variant]} ${className}`}
  >
    <span className="h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
    {label}
  </span>
);
