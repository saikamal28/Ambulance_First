import React from 'react';
import { useBookings } from '../hooks/useBookings';
import { BookingTable } from '../../../components/booking/BookingTable';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { StaleDataBanner } from '../../../components/feedback/StaleDataBanner';

export const IntakeQueuePage: React.FC = () => {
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
    status: 'ALL',
    pageSize: 10,
    sortBy: 'waitingTime',
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Intake Queue
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Incoming ambulance requests from customer app, emergency helpline, and live chat assistant
          </p>
        </div>

        <StaleDataBanner
          lastUpdated={lastUpdated}
          onRefresh={refetch}
          isRefreshing={isRefreshing}
        />
      </div>

      {isLoading && bookings.length === 0 ? (
        <LoadingState message="Loading intake queue..." rows={8} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} isRetrying={isRefreshing} />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="Intake queue is clear"
          description="There are currently no new unassigned booking requests. Any new request submitted via the app or chatbot will appear here instantly."
          onRefresh={refetch}
        />
      ) : (
        <BookingTable
          bookings={bookings}
          total={total}
          filters={filters}
          onFilterChange={setFilters}
          isLoading={isLoading}
          title="All Intake Cases"
        />
      )}
    </div>
  );
};
