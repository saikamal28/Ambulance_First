import React, { useEffect, useState } from 'react';
import { Card, CardHeader } from '../ui/Card';
import { apiSignedIn } from '../../shared/afApiSession';
import {
  bookingPayments, createPaymentLink, createRefund, decideRefund, formatInr, recordPayment, REFUND_STATUS_LABEL,
  type BookingPayments, type OfflineMethod, type RefundMethod,
} from '../../shared/fieldOps';
import { apiMe } from '../../shared/opsServer';
import { useLiveRefresh } from '../../shared/useLiveRefresh';

const METHODS: { id: OfflineMethod; label: string }[] = [
  { id: 'cash', label: 'Cash' }, { id: 'upi', label: 'UPI' }, { id: 'card', label: 'Card' },
  { id: 'bank_transfer', label: 'Bank transfer' }, { id: 'insurance', label: 'Insurance' }, { id: 'other', label: 'Other' },
];

/** What the booking costs, what is paid (online and offline), and a form to record money taken offline. */
export const PaymentsPanel: React.FC<{ bookingId: string }> = ({ bookingId }) => {
  const [data, setData] = useState<BookingPayments | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<OfflineMethod>('cash');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<RefundMethod | ''>('');
  const [refundRef, setRefundRef] = useState('');
  const role = (apiMe()?.role ?? '').toUpperCase();
  const canApprove = role === 'SUPERVISOR' || role === 'ADMIN';

  const load = async () => {
    if (!apiSignedIn()) return;
    try {
      setData(await bookingPayments(bookingId));
    } catch {
      setData(null);
    }
  };
  useLiveRefresh(load);
  useEffect(() => {
    void load();
  }, [bookingId]);

  if (!data) return null;

  const record = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!value || value <= 0) return setMessage('Enter the amount received.');
    setBusy(true);
    setMessage(null);
    try {
      setData(await recordPayment(bookingId, { amount: value, method, reference: reference.trim() || undefined }));
      setAmount('');
      setReference('');
      setMessage('Payment recorded. The customer has been told.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not record the payment.');
    } finally {
      setBusy(false);
    }
  };

  const refundable = Math.max(0, (data.paid ?? 0) - (data.refunds ?? [])
    .filter((r) => !['rejected', 'failed'].includes(r.status)).reduce((s, r) => s + r.amount, 0));

  const refund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (refundReason.trim().length < 3) return setMessage('Give a reason for the refund.');
    setBusy(true);
    setMessage(null);
    try {
      await createRefund(bookingId, {
        amount: refundAmount ? Number(refundAmount) : undefined, reason: refundReason.trim(),
        method: refundMethod || undefined, reference: refundRef.trim() || undefined,
      });
      setRefundOpen(false);
      setRefundAmount('');
      setRefundReason('');
      setRefundRef('');
      setMessage(canApprove ? 'Refund recorded. The customer has been told.' : 'Refund requested. A supervisor will approve it.');
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not record the refund.');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (id: string, action: 'approve' | 'reject') => {
    setBusy(true);
    setMessage(null);
    try {
      await decideRefund(id, { action });
      setMessage(action === 'approve' ? 'Refund approved.' : 'Refund rejected.');
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not update the refund.');
    } finally {
      setBusy(false);
    }
  };

  const link = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await createPaymentLink(bookingId);
      setData(res);
      if (res.linkUrl) {
        await navigator.clipboard?.writeText(res.linkUrl).catch(() => undefined);
        setMessage(`Payment link copied: ${res.linkUrl}`);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not create a payment link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Payments"
        subtitle={data.total == null ? 'No accepted quote or fee yet' : `Total ${formatInr(data.total)} · Paid ${formatInr(data.paid)} · Due ${formatInr(data.due)}${data.refunded ? ` · Refunded ${formatInr(data.refunded)}` : ''}`}
        action={data.onlineAvailable && (data.due ?? 0) > 0 ? (
          <button type="button" disabled={busy} onClick={link}
                  className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover disabled:opacity-60">
            Copy payment link
          </button>
        ) : undefined}
      />
      {data.payments.length > 0 && (
        <ul className="mt-3 divide-y divide-line text-sm">
          {data.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>{formatInr(p.amount)} · {p.method ?? 'online'}</span>
              <span className="text-fg-muted">{p.status}{p.paidAt ? ` · ${new Date(p.paidAt).toLocaleString('en-IN')}` : ''}</span>
            </li>
          ))}
        </ul>
      )}
      {(data.refunds ?? []).length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Refunds</p>
          <ul className="mt-1 divide-y divide-line text-sm">
            {(data.refunds ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {formatInr(r.amount)} · {r.reason}
                  <span className="block text-xs text-fg-muted">
                    {r.reference}{r.requestedBy ? ` · asked by ${r.requestedBy}` : ''}{r.approvedBy ? ` · approved by ${r.approvedBy}` : ''}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-fg-muted">{REFUND_STATUS_LABEL[r.status] ?? r.status}</span>
                  {r.status === 'requested' && canApprove && (
                    <>
                      <button type="button" disabled={busy} onClick={() => decide(r.id, 'approve')}
                              className="rounded-md bg-teal-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-60">Approve</button>
                      <button type="button" disabled={busy} onClick={() => decide(r.id, 'reject')}
                              className="rounded-md border border-line px-2 py-1 text-xs font-semibold disabled:opacity-60">Reject</button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {refundable > 0 && !refundOpen && (
        <button type="button" onClick={() => setRefundOpen(true)}
                className="mt-3 rounded-md border border-line px-3 py-1.5 text-xs font-semibold hover:bg-surface-hover">
          {canApprove ? 'Refund customer' : 'Request a refund'}
        </button>
      )}
      {refundOpen && (
        <form onSubmit={refund} className="mt-3 flex flex-wrap items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-fg-muted">Amount (₹, up to {formatInr(refundable)})</span>
            <input type="number" min="1" max={refundable} step="0.01" value={refundAmount}
                   onChange={(e) => setRefundAmount(e.target.value)} placeholder={String(refundable)}
                   className="w-36 rounded-md border border-line bg-surface px-2 py-1.5" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-fg-muted">Reason</span>
            <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} maxLength={500} required
                   className="w-56 rounded-md border border-line bg-surface px-2 py-1.5" />
          </label>
          {canApprove && (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-fg-muted">Refund by</span>
                <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as RefundMethod | '')}
                        className="rounded-md border border-line bg-surface px-2 py-1.5">
                  <option value="">Same way as paid</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-fg-muted">Reference</span>
                <input value={refundRef} onChange={(e) => setRefundRef(e.target.value)} maxLength={100}
                       className="w-36 rounded-md border border-line bg-surface px-2 py-1.5" />
              </label>
            </>
          )}
          <button type="submit" disabled={busy}
                  className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60">
            {canApprove ? 'Refund now' : 'Send for approval'}
          </button>
          <button type="button" onClick={() => setRefundOpen(false)}
                  className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold">Cancel</button>
        </form>
      )}
      {data.total != null && (data.due ?? 0) > 0 && (
        <form onSubmit={record} className="mt-4 flex flex-wrap items-end gap-2 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-fg-muted">Amount received (₹)</span>
            <input type="number" min="1" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)}
                   placeholder={String(data.due ?? '')} className="w-36 rounded-md border border-line bg-surface px-2 py-1.5" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-fg-muted">Method</span>
            <select value={method} onChange={(e) => setMethod(e.target.value as OfflineMethod)}
                    className="rounded-md border border-line bg-surface px-2 py-1.5">
              {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-fg-muted">Reference (UPI / slip no.)</span>
            <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100}
                   className="w-44 rounded-md border border-line bg-surface px-2 py-1.5" />
          </label>
          <button type="submit" disabled={busy}
                  className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60">
            Record payment
          </button>
        </form>
      )}
      {message && <p className="mt-2 text-xs text-fg-muted break-all">{message}</p>}
    </Card>
  );
};
