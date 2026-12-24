import { useState, useEffect, useCallback } from 'react';
import { CustomerCareBooking, BookingFilters } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export function useBookings(initialFilters: BookingFilters = {}) {
  const [filters, setFilters] = useState<BookingFilters>(initialFilters);
  const [bookings, setBookings] = useState<CustomerCareBooking[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchBookings = useCallback(async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const res = await customerCareApi.getBookings(filters);
      setBookings(res.bookings);
      setTotal(res.total);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err?.message || 'Failed to load queue bookings.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filters]);

  useLiveRefresh(() => fetchBookings());
  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  return {
    bookings,
    total,
    filters,
    setFilters,
    isLoading,
    error,
    lastUpdated,
    isRefreshing,
    refetch: () => fetchBookings(true),
  };
}
