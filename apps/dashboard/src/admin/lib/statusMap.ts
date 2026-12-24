// Central Status Mapping per domain
// Hard rule: Unknown/unmapped status renders as a neutral gray chip with no inferred actions.

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatusMeta {
  label: string;
  variant: BadgeVariant;
  description?: string;
}

// Booking status mappings
const bookingStatusMap: Record<string, StatusMeta> = {
  'Submitted': { label: 'Submitted', variant: 'info' },
  'Verified': { label: 'Verified', variant: 'info' },
  'Handed over': { label: 'Handed over', variant: 'warning' },
  'Completed': { label: 'Completed', variant: 'success' },
  'Cancelled': { label: 'Cancelled', variant: 'danger' },
};

// Quotation status mappings
const quotationStatusMap: Record<string, StatusMeta> = {
  'Not issued': { label: 'Not issued', variant: 'neutral' },
  'Issued': { label: 'Issued', variant: 'warning' },
  'Accepted': { label: 'Accepted', variant: 'success' },
  'Rejected': { label: 'Rejected', variant: 'danger' },
  'Expired': { label: 'Expired', variant: 'neutral' },
};

// Trip status mappings
const tripStatusMap: Record<string, StatusMeta> = {
  'Not assigned': { label: 'Not assigned', variant: 'neutral' },
  'Assigned': { label: 'Assigned', variant: 'info' },
  'En route': { label: 'En route', variant: 'info' },
  'Completed': { label: 'Completed', variant: 'success' },
};

// Fleet vehicle status mappings
const fleetStatusMap: Record<string, StatusMeta> = {
  'Available': { label: 'Available', variant: 'success' },
  'On trip': { label: 'On trip', variant: 'info' },
  'Maintenance': { label: 'Maintenance', variant: 'warning' },
  'Out of service': { label: 'Out of service', variant: 'danger' },
};

// Staff account status mappings
const staffStatusMap: Record<string, StatusMeta> = {
  'Active': { label: 'Active', variant: 'success' },
  'Suspended': { label: 'Suspended', variant: 'danger' },
  'Invited': { label: 'Invited', variant: 'warning' },
};

// Domain selector
export function getStatusMeta(
  kind: 'booking' | 'quotation' | 'trip' | 'fleet' | 'staff' | 'general',
  rawValue: string | undefined | null
): StatusMeta {
  if (!rawValue) {
    return { label: 'None', variant: 'neutral' };
  }

  let mapped: StatusMeta | undefined;

  switch (kind) {
    case 'booking':
      mapped = bookingStatusMap[rawValue];
      break;
    case 'quotation':
      mapped = quotationStatusMap[rawValue];
      break;
    case 'trip':
      mapped = tripStatusMap[rawValue];
      break;
    case 'fleet':
      mapped = fleetStatusMap[rawValue];
      break;
    case 'staff':
      mapped = staffStatusMap[rawValue];
      break;
    default:
      mapped = undefined;
  }

  // Fallback for unknown or unmapped status values (e.g. ESCALATED_X)
  if (!mapped) {
    return {
      label: rawValue.replace(/_/g, ' '),
      variant: 'neutral',
      description: 'Unmapped operational state',
    };
  }

  return mapped;
}

export const VARIANT_STYLES: Record<
  BadgeVariant,
  { bg: string; text: string; dot: string; border?: string }
> = {
  success: {
    bg: 'var(--chip-success-bg, #DDF3E4)',
    text: 'var(--chip-success-fg, #166534)',
    dot: '#15803D',
  },
  warning: {
    bg: 'var(--chip-warning-bg, #FFF1DC)',
    text: 'var(--chip-warning-fg, #B45309)',
    dot: '#B45309',
  },
  danger: {
    bg: 'var(--chip-danger-bg, #FDE3E3)',
    text: 'var(--chip-danger-fg, #B91C1C)',
    dot: '#B91C1C',
  },
  info: {
    bg: 'var(--chip-info-bg, #E9EFFC)',
    text: 'var(--chip-info-fg, #1D4ED8)',
    dot: '#1D4ED8',
  },
  neutral: {
    bg: 'var(--chip-neutral-bg, #EEF0F4)',
    text: 'var(--chip-neutral-fg, #4B5563)',
    dot: '#6B7280',
  },
};
