import React from 'react';
import { FleetAvailabilityPanel } from '../components/FleetAvailabilityPanel';
import { useAuth } from '../../../app/auth/AuthContext';

export const AffectedBookingsPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="w-full min-w-0 pb-8">
      <FleetAvailabilityPanel staffName={user?.name || 'Operations Staff'} />
    </div>
  );
};
