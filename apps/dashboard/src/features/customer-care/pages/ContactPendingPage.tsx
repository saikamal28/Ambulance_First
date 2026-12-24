import React from 'react';
import { useBookings } from '../hooks/useBookings';
import { BookingTable } from '../../../components/booking/BookingTable';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { StaleDataBanner } from '../../../components/feedback/StaleDataBanner';

export const ContactPendingPage: React.FC = () => {
  const {
    bookings,
    total,
    filters,
    setFilters,
    isLoading,
    error,
    lastUpdated,
    isRefreshing,
    refetch,
  } = useBookings({
    status: 'CUSTOMER_CARE_CONTACT_PENDING',
    pageSize: 10,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Waiting for First Contact Call
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cases requiring initial outreach to speak with requester and confirm medical transport urgency
          </p>
        </div>

        <StaleDataBanner
          lastUpdated={lastUpdated}
          onRefresh={refetch}
          isRefreshing={isRefreshing}
        />
      </div>

      {isLoading && bookings.length === 0 ? (
        <LoadingState message="Fetching pending calls..." rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} isRetrying={isRefreshing} />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No pending first calls"
          description="Every incoming customer request has already been contacted. Great job keeping the response time under 3 minutes!"
          onRefresh={refetch}
        />
      ) : (
        <BookingTable
          bookings={bookings}
          total={total}
          filters={filters}
          onFilterChange={setFilters}
          isLoading={isLoading}
          title="Contact Pending Queue"
          defaultStatusLock="CUSTOMER_CARE_CONTACT_PENDING"
        />
      )}
    </div>
  );
};
