// What drivers send from the road (SOS alerts, vehicle checks) and booking payments, for the dashboards.
// All of it comes from the API (migration 002); nothing here is stored in the browser.

import { afApiBase } from './afApi';
import { apiAccessToken, apiSignedIn, authed } from './afApiSession';

export type SosStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export interface SosAlert {
  id: string;
  status: SosStatus;
  raisedAt: string;
  driverId: string;
  driverName?: string | null;
  driverPhone?: string | null;
  vehicleId?: string | null;
  vehicleNumber?: string | null;
  bookingId?: string | null;
  bookingReference?: string | null;
  lat?: number | null;
  lng?: number | null;
  note?: string | null;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  acknowledgeNote?: string | null;
  resolution?: string | null;
}

export interface VehicleCheckItem {
  id: string;
  label: string;
  category?: string;
  status: 'OK' | 'MISSING' | 'DAMAGED' | 'LOW' | 'EXPIRED' | 'NOT_CHECKED';
  note?: string;
}

export interface VehicleCheck {
  id: string;
  submittedAt: string;
  driverId: string;
  driverName?: string | null;
  vehicleId?: string | null;
  vehicleNumber?: string | null;
  items: VehicleCheckItem[];
  okCount: number;
  issueCount: number;
  notCheckedCount: number;
  remarks?: string | null;
}

export async function listSos(openOnly = false): Promise<SosAlert[]> {
  if (!apiSignedIn()) return [];
  const res = await authed<{ alerts: SosAlert[] }>('GET', `/api/v1/sos${openOnly ? '?open_only=true' : ''}`);
  return res.alerts;
}

export function updateSos(id: string, status: Exclude<SosStatus, 'OPEN'>, note?: string): Promise<SosAlert> {
  return authed<SosAlert>('PUT', `/api/v1/sos/${encodeURIComponent(id)}`, { status, note: note || undefined });
}

export async function listVehicleChecks(): Promise<VehicleCheck[]> {
  if (!apiSignedIn()) return [];
  const res = await authed<{ records: { id: string; data: VehicleCheck }[] }>('GET', '/api/v1/ops/records?kind=VEHICLE_CHECK');
  return res.records.map((r) => r.data).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export interface BookingPayment {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  method?: string;
  status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled';
  paidAt?: string;
  createdAt: string;
  linkUrl?: string;
}

export interface BookingPayments {
  bookingId: string;
  bookingReference: string;
  currency: string;
  total: number | null;
  paid: number;
  due: number | null;
  onlineAvailable: boolean;
  payments: BookingPayment[];
  linkUrl?: string;
  /** Completed refunds, in rupees. */
  refunded?: number;
  refunds?: Refund[];
}

export interface Refund {
  id: string;
  reference: string;
  paymentId: string;
  paymentReference?: string;
  amount: number;
  reason?: string;
  status: 'requested' | 'approved' | 'processing' | 'completed' | 'rejected' | 'failed';
  method?: string;
  notes?: string;
  requestedBy?: string;
  approvedBy?: string;
  requestedAt?: string;
  processedAt?: string;
  bookingId?: string;
  bookingReference?: string;
}

export type RefundMethod = 'razorpay' | 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other';

/** Operators ask for a refund; supervisors and admins refund at once (Razorpay payments go back through Razorpay). */
export const createRefund = (bookingId: string, body: { amount?: number; reason: string; paymentId?: string; method?: RefundMethod; reference?: string }) =>
  authed<{ refunds: Refund[] }>('POST', `/api/v1/bookings/${encodeURIComponent(bookingId)}/refunds`, body);

export const decideRefund = (refundId: string, body: { action: 'approve' | 'reject'; method?: RefundMethod; reference?: string; note?: string }) =>
  authed<Refund>('PUT', `/api/v1/refunds/${encodeURIComponent(refundId)}`, body);

export const listRefunds = (status?: string) =>
  authed<{ refunds: Refund[] }>('GET', `/api/v1/admin/refunds${status ? `?status=${encodeURIComponent(status)}` : ''}`);

export const REFUND_STATUS_LABEL: Record<Refund['status'], string> = {
  requested: 'Waiting for approval', approved: 'Approved', processing: 'Being refunded', completed: 'Refunded',
  rejected: 'Not approved', failed: 'Refund failed',
};

export type OfflineMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'insurance' | 'other';

export const bookingPayments = (bookingId: string) =>
  authed<BookingPayments>('GET', `/api/v1/bookings/${encodeURIComponent(bookingId)}/payments`);

export const recordPayment = (bookingId: string, body: { amount: number; method: OfflineMethod; reference?: string; notes?: string }) =>
  authed<BookingPayments>('POST', `/api/v1/bookings/${encodeURIComponent(bookingId)}/payments`, body);

export const createPaymentLink = (bookingId: string) =>
  authed<BookingPayments>('POST', `/api/v1/bookings/${encodeURIComponent(bookingId)}/payment-link`, {});

/** A private uploaded document (verification files), fetched with the staff token into a blob URL. */
export async function openDocumentFile(fileUrl: string): Promise<string> {
  const url = fileUrl.startsWith('http') ? fileUrl : `${afApiBase}${fileUrl}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${apiAccessToken() ?? ''}` } });
  if (!res.ok) throw new Error(res.status === 404 ? 'The file was not found.' : 'You cannot open this file.');
  return URL.createObjectURL(await res.blob());
}

export const formatInr = (n: number | null | undefined) =>
  n == null ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
