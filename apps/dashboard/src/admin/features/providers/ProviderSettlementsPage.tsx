/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, DollarSign } from 'lucide-react';
import { usePrototype } from '../../lib/prototypeContext';
import { recordPayout, usePayouts, type ProviderEarning, type ProviderPayout } from '../../../shared/payoutsApi';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';

const EARNING_COLUMNS: CsvColumn<ProviderEarning>[] = [
  { header: 'Visit Ref', value: (e) => e.bookingReference },
  { header: 'Completed', value: (e) => e.completedAt },
  { header: 'Provider', value: (e) => e.providerName },
  { header: 'Clinician', value: (e) => e.clinicianName },
  { header: 'Service', value: (e) => e.serviceName },
  { header: 'Category', value: (e) => (e.category === 'REHABILITATION' ? 'Rehabilitation' : 'Home service') },
  { header: 'Fee (INR)', value: (e) => e.fee },
  { header: 'Platform Share (INR)', value: (e) => e.platformShare },
  { header: 'Provider Share (INR)', value: (e) => e.providerShare },
  { header: 'Status', value: (e) => (e.status === 'PAID' ? 'Paid' : 'Due') },
  { header: 'Payout Ref', value: (e) => e.payoutId },
  { header: 'Paid On', value: (e) => e.paidOn },
];

const PAYOUT_COLUMNS: CsvColumn<ProviderPayout>[] = [
  { header: 'Payout', value: (p) => p.id },
  { header: 'Provider', value: (p) => p.providerName },
  { header: 'Visits', value: (p) => p.bookingReferences.join(' ') },
  { header: 'Method', value: (p) => p.method.replace('_', ' ') },
  { header: 'Reference', value: (p) => p.reference },
  { header: 'Paid On', value: (p) => p.paidOn },
  { header: 'Amount (INR)', value: (p) => p.amount },
  { header: 'Notes', value: (p) => p.notes },
  { header: 'Recorded By', value: (p) => p.recordedBy },
];

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

/**
 * Provider settlements from the server: every completed home-care / rehab visit with a fee, the platform share
 * (10% on home visits, none on rehabilitation), what the provider is owed, and the payouts Admin recorded.
 */
export const ProviderSettlementsPage: React.FC = () => {
  const { can } = usePrototype();
  const { data, error, reload } = usePayouts();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [method, setMethod] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const earnings = data?.earnings ?? [];
  const picked = earnings.filter((e) => selected.has(e.bookingId));
  const pickedProvider = picked[0]?.providerId;
  const pickedTotal = picked.reduce((s, e) => s + e.providerShare, 0);
  const byProvider = useMemo(() => {
    const m = new Map<string, { name: string; due: number; paid: number }>();
    for (const e of earnings) {
      const row = m.get(e.providerId) ?? { name: e.providerName, due: 0, paid: 0 };
      if (e.status === 'DUE') row.due += e.providerShare;
      else row.paid += e.providerShare;
      m.set(e.providerId, row);
    }
    return [...m.entries()];
  }, [earnings]);

  if (!can('finance.view')) {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 space-y-4 bg-white p-8 rounded-[14px] border border-[#ECEEF3] shadow-xs">
        <DollarSign className="w-12 h-12 text-[#667085] mx-auto" />
        <h2 className="text-[18px] font-bold text-[#111827]">Settlements are for finance administrators</h2>
        <Link to="/admin/providers" className="inline-block px-4 py-2 bg-[#1565F0] text-white rounded-[8px] text-[13px]">
          Return to Provider Governance
        </Link>
      </div>
    );
  }

  const toggle = (e: ProviderEarning) => {
    if (e.status !== 'DUE') return;
    setMessage(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(e.bookingId)) next.delete(e.bookingId);
      else {
        // One payout is for one provider.
        if (pickedProvider && pickedProvider !== e.providerId) next.clear();
        next.add(e.bookingId);
      }
      return next;
    });
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!pickedProvider || picked.length === 0) return setMessage('Tick the visits this payout covers.');
    if (reference.trim().length < 2) return setMessage('Enter the bank UTR, UPI or cheque reference.');
    setBusy(true);
    setMessage(null);
    try {
      const po = await recordPayout({
        providerId: pickedProvider, bookingIds: picked.map((e) => e.bookingId), method, reference: reference.trim(),
        paidOn, notes: notes.trim() || undefined,
      });
      setMessage(`Payout ${po.id} of ${inr(po.amount)} recorded. The provider has been told.`);
      setSelected(new Set());
      setReference('');
      setNotes('');
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not record the payout.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-12">
      <div className="flex flex-wrap items-center gap-3">
        <Link aria-label="Back" to="/admin/providers" className="p-2 bg-white border border-[#D9DDE5] rounded-[8px] text-[#374151] hover:bg-[#F9FAFB]">
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <div className="flex items-center gap-2 text-[12px] font-medium text-[#596273]">
            <span>Care Provider Governance</span>
            <span>/</span>
            <span className="text-[#1257D6]">Settlements &amp; Payouts</span>
          </div>
          <h1 className="text-[22px] font-bold text-[#111827] mt-0.5">Provider Settlements &amp; Payouts</h1>
          <p className="text-[13px] text-[#596273] mt-1">
            Completed visits with a fee. Partner home visits keep a 10% platform share; Ambulance First&apos;s own staff and rehabilitation keep the full fare.
            Every provider is paid per visit: tick the visits of one person to pay them.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ExportCsvButton fileName="provider-visits" label="Export visits" rows={earnings} columns={EARNING_COLUMNS} />
          <ExportCsvButton fileName="provider-payouts" label="Export payouts" rows={data?.payouts ?? []} columns={PAYOUT_COLUMNS} />
        </div>
      </div>

      {error && <div className="p-3 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C]">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-[12px] border border-[#ECEEF3]">
          <div className="text-[12px] text-[#596273]">Owed to providers</div>
          <div className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">{inr(data?.totalDue ?? 0)}</div>
        </div>
        <div className="bg-white p-4 rounded-[12px] border border-[#ECEEF3]">
          <div className="text-[12px] text-[#596273]">Payouts recorded</div>
          <div className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">{data?.payouts.length ?? 0}</div>
        </div>
        <div className="bg-white p-4 rounded-[12px] border border-[#ECEEF3]">
          <div className="text-[12px] text-[#596273]">Providers with completed visits</div>
          <div className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">{byProvider.length}</div>
        </div>
      </div>

      <div className="bg-white rounded-[14px] border border-[#ECEEF3] shadow-xs overflow-x-auto">
        <table className="w-full min-w-[900px] text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#ECEEF3] text-[11px] font-semibold text-[#596273] uppercase tracking-wider">
              <th className="py-3.5 px-4 w-10" />
              <th className="py-3.5 px-4">Visit Ref / Date</th>
              <th className="py-3.5 px-4">Provider / Clinician</th>
              <th className="py-3.5 px-4">Service</th>
              <th className="py-3.5 px-4">Fee</th>
              <th className="py-3.5 px-4">Platform Share</th>
              <th className="py-3.5 px-4">Provider Share</th>
              <th className="py-3.5 px-5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEEF3] text-[13px] text-[#374151]">
            {earnings.length === 0 && (
              <tr><td colSpan={8} className="py-10 text-center text-[#596273]">No completed partner visits with a fee yet.</td></tr>
            )}
            {earnings.map((e) => (
              <tr key={e.bookingId} className="hover:bg-[#F9FAFB]">
                <td className="py-4 px-4">
                  <input type="checkbox" aria-label={`Include ${e.bookingReference}`} disabled={e.status !== 'DUE'}
                         checked={selected.has(e.bookingId)} onChange={() => toggle(e)} />
                </td>
                <td className="py-4 px-4">
                  <div className="font-semibold text-[#111827]">{e.bookingReference}</div>
                  <div className="text-[11px] text-[#667085]">{e.completedAt?.slice(0, 10)}</div>
                </td>
                <td className="py-4 px-4">
                  <div className="font-medium text-[#111827]">{e.providerName}</div>
                  {e.clinicianName && <div className="text-[11px] text-[#596273]">{e.clinicianName}</div>}
                </td>
                <td className="py-4 px-4">{e.serviceName}</td>
                <td className="py-4 px-4 font-mono">{inr(e.fee)}</td>
                <td className="py-4 px-4 font-mono text-[#166534]">{inr(e.platformShare)}</td>
                <td className="py-4 px-4 font-mono font-medium text-[#111827]">{inr(e.providerShare)}</td>
                <td className="py-4 px-5 text-right">
                  <span className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold ${
                    e.status === 'PAID' ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#FEF3C7] text-[#B45309]'}`}>
                    {e.status === 'PAID' ? `Paid ${e.paidOn ?? ''}` : 'Due'}
                  </span>
                  {e.payoutId && <div className="text-[11px] text-[#596273] mt-1">{e.payoutId}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {can('finance.view') && (
        <form onSubmit={submit} className="bg-white p-5 rounded-[12px] border border-[#ECEEF3] space-y-3">
          <h2 className="text-[15px] font-semibold text-[#111827]">Record a payout</h2>
          <p className="text-[12px] text-[#596273]">
            {picked.length === 0
              ? 'Tick the due visits of one provider that this payout covers.'
              : `${picked.length} visit(s) of ${picked[0].providerName}: ${inr(pickedTotal)}`}
          </p>
          <div className="flex flex-wrap gap-3 items-end text-[13px]">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[#596273]">Paid by</span>
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="border border-[#D9DDE5] rounded-[8px] px-2 py-1.5">
                <option value="bank_transfer">Bank transfer</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[#596273]">Reference (UTR / UPI / cheque no.)</span>
              <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100}
                     className="border border-[#D9DDE5] rounded-[8px] px-2 py-1.5 w-56" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[#596273]">Paid on</span>
              <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)}
                     className="border border-[#D9DDE5] rounded-[8px] px-2 py-1.5" />
            </label>
            <label className="flex flex-col gap-1 flex-1 min-w-0 sm:min-w-[200px]">
              <span className="text-[11px] text-[#596273]">Notes</span>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000}
                     className="border border-[#D9DDE5] rounded-[8px] px-2 py-1.5" />
            </label>
            <button type="submit" disabled={busy || picked.length === 0}
                    className="px-4 py-2 bg-[#1565F0] text-white rounded-[8px] text-[13px] font-medium disabled:opacity-50">
              Record payout
            </button>
          </div>
          {message && <p className="text-[12px] text-[#374151]">{message}</p>}
        </form>
      )}

      {(data?.payouts.length ?? 0) > 0 && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] overflow-x-auto">
          <table className="w-full min-w-[800px] text-left">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#ECEEF3] text-[11px] font-semibold text-[#596273] uppercase tracking-wider">
                <th className="py-3 px-5">Payout</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Visits</th>
                <th className="py-3 px-4">Method / Ref</th>
                <th className="py-3 px-4">Paid on</th>
                <th className="py-3 px-5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3] text-[13px]">
              {data!.payouts.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-5 font-mono">{p.id}</td>
                  <td className="py-3 px-4">{p.providerName}</td>
                  <td className="py-3 px-4 text-[12px]">{p.bookingReferences.join(', ')}</td>
                  <td className="py-3 px-4">{p.method.replace('_', ' ')} · {p.reference}</td>
                  <td className="py-3 px-4">{p.paidOn}</td>
                  <td className="py-3 px-5 text-right font-mono">{inr(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
