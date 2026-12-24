import React from 'react';
import { useBookings } from '../hooks/useBookings';
import { BookingTable } from '../../../components/booking/BookingTable';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { StaleDataBanner } from '../../../components/feedback/StaleDataBanner';

export const VerifiedBookingsPage: React.FC = () => {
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
    status: 'VERIFIED',
    pageSize: 10,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Verified Bookings (Ready for Handover)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cases where all mandatory checklist criteria are satisfied and documented. Ready for Team Lead handover.
          </p>
        </div>

        <StaleDataBanner
          lastUpdated={lastUpdated}
          onRefresh={refetch}
          isRefreshing={isRefreshing}
        />
      </div>

      {isLoading && bookings.length === 0 ? (
        <LoadingState message="Fetching verified bookings..." rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} isRetrying={isRefreshing} />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No verified bookings awaiting handover"
          description="All verified cases have been transferred to the Operations Team Lead."
          onRefresh={refetch}
        />
      ) : (
        <BookingTable
          bookings={bookings}
          total={total}
          filters={filters}
          onFilterChange={setFilters}
          isLoading={isLoading}
          title="Verified Queue"
          defaultStatusLock="VERIFIED"
        />
      )}
    </div>
  );
};
