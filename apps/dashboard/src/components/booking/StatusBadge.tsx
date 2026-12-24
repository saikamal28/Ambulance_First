import React from 'react';
import { getStatusMeta } from '../../features/customer-care/domain/statusMapping';
import { StatusPill, StatusPillVariant } from '../ui/StatusPill';

interface StatusBadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  // Legacy API rows may still contain VERIFIED; render the canonical quote stage.
  const displayStatus = status === 'VERIFIED' ? 'READY_FOR_QUOTE' : status;
  const meta = getStatusMeta(displayStatus);

  let variant: StatusPillVariant = 'neutral';
  if (
    status === 'CUSTOMER_CARE_CONTACT_PENDING' ||
    status === 'NEW' ||
    status === 'QUOTE_SENT' ||
    status === 'QUOTE_DRAFT'
  ) {
    variant = 'warning';
  } else if (status === 'VERIFICATION_PENDING' || status === 'CUSTOMER_CARE_CONTACTED') {
    variant = 'info';
  } else if (
    status === 'READY_FOR_QUOTE' ||
        status === 'CUSTOMER_ACCEPTED' ||
    status === 'ALLOCATION_PENDING' ||
    status === 'DRIVER_ASSIGNED' ||
    status === 'EN_ROUTE_PICKUP' ||
    status === 'PATIENT_ON_BOARD' ||
    status === 'COMPLETED'
  ) {
    variant = 'success';
  } else if (status === 'ESCALATED') {
    variant = 'danger';
  }

  return (
    <StatusPill
      label={meta.label}
      variant={variant}
      size={size}
      title={meta.description}
      className="shrink-0"
    />
  );
};
