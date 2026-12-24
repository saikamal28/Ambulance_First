import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wallet, Info, ArrowUpRight, TrendingUp, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { usePrototype } from '../../lib/prototypeContext';
import { EmptyState } from '../../components/feedback/FeedbackStates';
import { apiPayments, type ApiPayment } from '../../../shared/adminServer';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { allBookings, financeTotals, financeTrend as getFinanceTrend, inr } from '../../../shared/adminMetrics';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const COLLECTION_COLUMNS: CsvColumn<ApiPayment>[] = [
  { header: 'Invoice Ref', value: (p) => p.reference },
  { header: 'Booking Ref', value: (p) => p.bookingReference },
  { header: 'Gateway', value: (p) => p.gateway },
  { header: 'Method', value: (p) => p.method },
  { header: 'Amount (INR)', value: (p) => Number(p.amount) || 0 },
  { header: 'Refunded (INR)', value: (p) => p.refunded },
  { header: 'Status', value: (p) => p.status },
  { header: 'Paid At', value: (p) => p.paidAt },
  { header: 'Created At', value: (p) => p.createdAt },
];

interface Discrepancy { reference: string; quoted: number; paid: number }
const DISCREPANCY_COLUMNS: CsvColumn<Discrepancy>[] = [
  { header: 'Booking Ref', value: (d) => d.reference },
  { header: 'Quoted (INR)', value: (d) => d.quoted },
  { header: 'Paid (INR)', value: (d) => d.paid },
  { header: 'Difference (INR)', value: (d) => d.quoted - d.paid },
];

export const FinanceOverviewPage: React.FC = () => {
  const { can } = usePrototype();
  useLiveVersion();
  const { pathname } = useLocation();
  const [activeTab, setActiveTab] = useState<'overview' | 'collections' | 'reconciliation'>(
    pathname.endsWith('/collections') ? 'collections' : pathname.endsWith('/reconciliation') ? 'reconciliation' : 'overview'
  );

  // Gap A1: finance is a capability, not a screen.
  if (!can('finance.view')) {
    return (
      <EmptyState
        title="Finance access denied"
        description="Your account does not hold the finance.view capability. Financial oversight is restricted to authorized administrators."
        icon={<Wallet className="w-6 h-6 stroke-[1.5]" />}
      />
    );
  }

  const money = financeTotals();
  const financeTrend = getFinanceTrend(6).map((m) => ({
    month: m.month,
    quoted: Math.round((m.accepted / 100000) * 100) / 100,
    collected: Math.round((m.collected / 100000) * 100) / 100,
  }));
  const payments = apiPayments();
  const paidByBooking = new Map<string, number>();
  for (const p of payments) {
    if (/paid|succe|captured|settled/i.test(p.status)) {
      paidByBooking.set(p.bookingReference, (paidByBooking.get(p.bookingReference) ?? 0) + (Number(p.amount) || 0));
    }
  }
  const discrepancies = allBookings()
    .filter((b) => b.status === 'COMPLETED' && b.quote && paidByBooking.has(b.reference))
    .map((b) => ({ reference: b.reference, quoted: b.quote!.total || 0, paid: paidByBooking.get(b.reference) ?? 0 }))
    .filter((d) => Math.round(d.quoted) !== Math.round(d.paid));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Commercial &amp; Financial Overview</h1>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Verified financial metrics with strict separation of quoted commitments vs collected funds.
          </p>
        </div>

        {/* Timezone Indicator */}
        <span className="text-[11px] text-[#596273] bg-white px-3 py-1.5 rounded-[6px] border border-[#ECEEF3] self-start sm:self-auto">
          Values in INR (₹) · Times in IST
        </span>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 font-medium transition-colors relative ${
            activeTab === 'overview'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          Overview &amp; Metrics
        </button>
        <button
          onClick={() => setActiveTab('collections')}
          className={`pb-3 font-medium transition-colors relative ${
            activeTab === 'collections'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          Collections &amp; Invoices
        </button>
        <button
          onClick={() => setActiveTab('reconciliation')}
          className={`pb-3 font-medium transition-colors relative ${
            activeTab === 'reconciliation'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          Reconciliation Discrepancies
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Five Separately Defined Metric Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* 1. Quoted */}
            <div className="bg-[#F8FAFC] border border-[#ECEEF3] rounded-[14px] p-4 flex flex-col justify-between h-[124px]">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <span className="text-[12px] font-medium text-[#4B5563]">1. Quoted Value</span>
                <span className="text-[#667085] cursor-help" title="Sum of all issued commercial quotations">ⓘ</span>
              </div>
              <div className="text-[22px] font-semibold text-[#111827] tabular-nums">
                {inr(money.quoted)}
              </div>
              <span className="text-[11px] text-[#596273]">Source: quotation_versions</span>
            </div>

            {/* 2. Accepted (not collected) */}
            <div className="bg-[#E8F5EF] border border-[#A7F3D0] rounded-[14px] p-4 flex flex-col justify-between h-[124px]">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <span className="text-[12px] font-medium text-[#166534]">2. Accepted (not collected)</span>
                <span className="text-[#166534] cursor-help" title="Customer accepted commitment; strictly NOT counted as cash collected">ⓘ</span>
              </div>
              <div className="text-[22px] font-semibold text-[#111827] tabular-nums">
                {inr(money.accepted)}
              </div>
              <span className="text-[11px] text-[#166534] font-medium">Committed, not collected</span>
            </div>

            {/* 3. Invoiced */}
            <div className="bg-[#F8FAFC] border border-[#ECEEF3] rounded-[14px] p-4 flex flex-col justify-between h-[124px]">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <span className="text-[12px] font-medium text-[#4B5563]">3. Invoiced</span>
                <span className="text-[#667085] cursor-help" title="Tax invoices raised upon trip completion">ⓘ</span>
              </div>
              <div className="text-[22px] font-semibold text-[#111827] tabular-nums">
                {inr(money.invoiced)}
              </div>
              <span className="text-[11px] text-[#596273]">Source: billing_invoices</span>
            </div>

            {/* 4. Collected */}
            <div className="bg-[#EDF5E8] border border-[#BBF7D0] rounded-[14px] p-4 flex flex-col justify-between h-[124px]">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <span className="text-[12px] font-medium text-[#166534]">4. Collected</span>
                <span className="text-[#166534] cursor-help" title="Actual bank settlement received via payment gateway or NEFT">ⓘ</span>
              </div>
              <div className="text-[22px] font-semibold text-[#111827] tabular-nums">
                {inr(money.collected)}
              </div>
              <span className="text-[11px] text-[#166534]">Settled cash receipts</span>
            </div>

            {/* 5. Outstanding */}
            <div className="bg-[#FFF1DC] border border-[#FDE68A] rounded-[14px] p-4 flex flex-col justify-between h-[124px]">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <span className="text-[12px] font-medium text-[#B45309]">5. Outstanding</span>
                <span className="text-[#B45309] cursor-help" title="Invoiced minus collected: pending receivables within credit terms">ⓘ</span>
              </div>
              <div className="text-[22px] font-semibold text-[#111827] tabular-nums">
                {inr(money.outstanding)}
              </div>
              <span className="text-[11px] text-[#B45309]">Pending receivables</span>
            </div>
          </div>

          {/* Quoted vs Collected Chart */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#111827]">
                  Quoted Commitment vs Collected Cash (Lakhs ₹)
                </h2>
                <div className="flex items-center gap-4 mt-1 text-[12px]">
                  <span className="flex items-center gap-1.5 text-[#111827]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#0E9F5F]" /> Quoted Value
                  </span>
                  <span className="flex items-center gap-1.5 text-[#111827]">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB]" /> Collected Cash
                  </span>
                </div>
              </div>
            </div>

            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financeTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="month" stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="quoted" fill="#0E9F5F" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="collected" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'collections' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-[16px] font-semibold text-[#111827]">Settled Invoices Registry</h2>
            <ExportCsvButton fileName="collections" rows={payments} columns={COLLECTION_COLUMNS} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px]">
                  <th className="pb-3">Invoice Ref</th>
                  <th className="pb-3">Booking Ref</th>
                  <th className="pb-3">Customer Tier</th>
                  <th className="pb-3">Invoiced Amount</th>
                  <th className="pb-3">Settlement</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[#596273]">No payments recorded yet.</td>
                  </tr>
                )}
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 font-mono font-medium text-[#111827]">{p.reference}</td>
                    <td className="py-3 font-mono text-[#1257D6]">{p.bookingReference}</td>
                    <td className="py-3 text-[#596273]">{p.gateway || '-'}</td>
                    <td className="py-3 font-semibold text-[#111827]">{inr(Number(p.amount) || 0)}</td>
                    <td className="py-3 text-[#166534]">{p.method || '-'}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#EEF0F4] text-[#111827] text-[11px] font-medium">{p.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'reconciliation' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <h2 className="text-[16px] font-semibold text-[#111827]">Reconciliation Discrepancies</h2>
            <ExportCsvButton fileName="reconciliation" rows={discrepancies} columns={DISCREPANCY_COLUMNS} />
          </div>
          <p className="text-[13px] text-[#596273] mb-4">
            Variances between trip telemetry distance and final quotation billing.
          </p>
          {discrepancies.length === 0 ? (
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3] text-[13px] text-[#596273]">
              No differences between accepted quotes and payments.
            </div>
          ) : (
            <div className="space-y-2">
              {discrepancies.map((d) => (
                <div key={d.reference} className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[13px]">
                  <div>
                    <div className="font-semibold text-[#111827]">{d.reference}</div>
                    <div className="text-[12px] text-[#596273]">
                      Quoted {inr(d.quoted)}, paid {inr(d.paid)} (difference {inr(Math.abs(d.quoted - d.paid))})
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-[6px] bg-[#FFF1DC] text-[#B45309] text-[12px] font-medium">Needs review</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
