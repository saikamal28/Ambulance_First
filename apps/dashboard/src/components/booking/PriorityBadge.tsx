import React from 'react';
import { PriorityLevel } from '../../features/customer-care/domain/types';
import { StatusPill } from '../ui/StatusPill';

interface PriorityBadgeProps {
  priority: PriorityLevel;
  source?: string;
  showSource?: boolean;
  onlyUrgent?: boolean;
}

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({ priority, onlyUrgent = true }) => {
  const isUrgent = priority === 'CRITICAL' || priority === 'HIGH';

  if (onlyUrgent && !isUrgent) {
    return null;
  }

  if (isUrgent) {
    return <StatusPill label="Urgent" variant="danger" />;
  }

  return <StatusPill label="Routine" variant="neutral" />;
};
