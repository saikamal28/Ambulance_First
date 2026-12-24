// Provider payouts: what Ambulance First owes home-care providers for completed visits, and the payouts recorded.
// Server: GET/POST /api/v1/admin/payouts (admin; supervisors may read). Home visits keep a 10% platform share,
// rehabilitation has no commission. Every provider is paid per visit, Ambulance First's own clinicians included.
import { useEffect, useState } from 'react';
import { apiSignedIn, authed } from './afApiSession';
import { useLiveRefresh } from './useLiveRefresh';

export interface ProviderEarning {
  bookingId: string;
  bookingReference: string;
  serviceName: string;
  category: 'HOME_SERVICE' | 'REHABILITATION';
  providerId: string;
  providerName: string;
  clinicianName?: string;
  completedAt?: string;
  fee: number;
  platformShare: number;
  providerShare: number;
  status: 'DUE' | 'PAID';
  payoutId?: string;
  paidOn?: string;
}

export interface ProviderPayout {
  id: string;
  providerId: string;
  providerName: string;
  bookingIds: string[];
  bookingReferences: string[];
  amount: number;
  method: string;
  reference: string;
  paidOn: string;
  notes?: string;
  recordedBy?: string;
  recordedAt?: string;
}

export interface PayoutsOverview { earnings: ProviderEarning[]; payouts: ProviderPayout[]; totalDue: number }

export const loadPayouts = () => authed<PayoutsOverview>('GET', '/api/v1/admin/payouts');

export const recordPayout = (body: { providerId: string; bookingIds: string[]; method: string; reference: string; paidOn?: string; notes?: string }) =>
  authed<ProviderPayout>('POST', '/api/v1/admin/payouts', body);

/** Server payouts, refreshed when the server says something changed. */
export function usePayouts() {
  const [data, setData] = useState<PayoutsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    if (!apiSignedIn()) return;
    try {
      setData(await loadPayouts());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load payouts.');
    }
  };
  useLiveRefresh(load);
  useEffect(() => {
    void load();
  }, []);
  return { data, error, reload: load };
}
