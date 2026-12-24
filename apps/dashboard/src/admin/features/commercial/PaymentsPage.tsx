import React, { useEffect, useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { EmptyState } from '../../components/feedback/FeedbackStates';
import { FilterBar } from '../../components/data-display/FilterBar';
import { usePayouts } from '../../../shared/payoutsApi';
import { decideRefund, listRefunds, REFUND_STATUS_LABEL, type Refund } from '../../../shared/fieldOps';
import { apiSignedIn } from '../../../shared/afApiSession';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';
import { usePrototype } from '../../lib/prototypeContext';
import { apiPayments } from '../../../shared/adminServer';
import { readBus } from '../../../shared/afBus';
import { useLiveVersion } from '../../../shared/useLiveRefresh';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';

type PaymentCategory = 'customer' | 'provider' | 'refund';
type PaymentFilter = 'all' | PaymentCategory;

interface PaymentRow {
  id: string;
  reference: string;
  relatedReference: string;
  party: string;
  category: PaymentCategory;
  method: string;
  amount: number;
  amountLabel: string;
  status: string;
  statusDetail?: string;
  date: string;
  refundId?: string;
}

// Customer payments come from af_payments through /api/v1/admin/payments.
function customerPayments(): PaymentRow[] {
  const bookings = new Map(readBus().map((b) => [b.reference, b]));
  return apiPayments().map((p) => {
    const paid = /paid|succe|captured|settled/i.test(p.status);
    const booking = bookings.get(p.bookingReference);
    return {
      id: p.id,
      reference: p.reference,
      relatedReference: p.bookingReference,
      party: booking?.caller?.name || booking?.patient?.name || '-',
      category: 'customer',
      method: (p.method || p.gateway || 'Not recorded') + (p.refunded ? ` · refunded ₹${p.refunded}` : ''),
      amount: Number(p.amount) || 0,
      amountLabel: 'Paid amount',
      status: paid ? 'Payment Done' : 'Pending',
      statusDetail: paid ? undefined : p.status,
      date: (p.paidAt ?? p.createdAt).slice(0, 10),
    };
  });
}

const formatInr = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);

const CATEGORY_LABEL: Record<PaymentCategory, string> = {
  customer: 'Customer payment',
  provider: 'Provider settlement',
  refund: 'Refund to customer',
};

const PAYMENT_COLUMNS: CsvColumn<PaymentRow>[] = [
  { header: 'Payment / Entry Ref', value: (r) => r.reference },
  { header: 'Booking / Visit Ref', value: (r) => r.relatedReference },
  { header: 'Customer / Provider', value: (r) => r.party },
  { header: 'Type', value: (r) => CATEGORY_LABEL[r.category] },
  { header: 'Method', value: (r) => r.method },
  { header: 'Date', value: (r) => r.date },
  { header: 'Amount (INR)', value: (r) => r.amount },
  { header: 'Amount Type', value: (r) => r.amountLabel },
  { header: 'Status', value: (r) => r.status },
  { header: 'Status Detail', value: (r) => r.statusDetail },
];

const statusClass = (status: string) => {
  if (status === 'Payment Done') return 'bg-[#DDF3E4] text-[#166534]';
  if (status === 'Pending') return 'bg-[#FEF3C7] text-[#B45309]';
  return 'bg-[#F3F4F6] text-[#4B5563]';
};

export const PaymentsPage: React.FC = () => {
  const { can } = usePrototype();
  useLiveVersion();
  const [activeFilter, setActiveFilter] = useState<PaymentFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const payouts = usePayouts();
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [refundMsg, setRefundMsg] = useState<string | null>(null);
  const loadRefunds = async () => {
    if (!apiSignedIn()) return;
    try {
      setRefunds((await listRefunds()).refunds);
    } catch {
      setRefunds([]);
    }
  };
  useLiveRefresh(loadRefunds);
  useEffect(() => {
    void loadRefunds();
  }, []);
  const decide = async (id: string, action: 'approve' | 'reject') => {
    setRefundMsg(null);
    try {
      await decideRefund(id, { action });
      setRefundMsg(action === 'approve' ? 'Refund approved.' : 'Refund rejected.');
      await loadRefunds();
    } catch (err) {
      setRefundMsg(err instanceof Error ? err.message : 'Could not update the refund.');
    }
  };

  // Provider shares of completed visits, and whether a payout was recorded (server: /api/v1/admin/payouts).
  const providerPayments = (payouts.data?.earnings ?? []).map<PaymentRow>((e) => ({
    id: `${e.bookingId}-settlement`,
    reference: e.payoutId ?? 'Not paid out',
    relatedReference: e.bookingReference,
    party: e.clinicianName ? `${e.providerName} (${e.clinicianName})` : e.providerName,
    category: 'provider',
    method: e.status === 'PAID' ? 'Payout recorded' : 'Awaiting payout',
    amount: e.providerShare,
    amountLabel: 'Provider share',
    status: e.status === 'PAID' ? 'Payment Done' : 'Pending',
    statusDetail: e.status === 'PAID' ? undefined : 'Payout due',
    date: (e.paidOn ?? e.completedAt ?? '').slice(0, 10),
  }));
  const refundRows = refunds.map<PaymentRow>((r) => ({
    id: r.id,
    reference: r.reference,
    relatedReference: r.bookingReference ?? '',
    party: r.requestedBy ? `Asked by ${r.requestedBy}` : 'System',
    category: 'refund',
    method: r.method ? `${r.method} · ${r.reason ?? ''}` : r.reason ?? '',
    amount: r.amount,
    amountLabel: 'Refund',
    status: r.status === 'completed' ? 'Payment Done' : r.status === 'requested' ? 'Pending' : REFUND_STATUS_LABEL[r.status],
    statusDetail: REFUND_STATUS_LABEL[r.status],
    date: (r.processedAt ?? r.requestedAt ?? '').slice(0, 10),
    refundId: r.status === 'requested' ? r.id : undefined,
  }));

  const allRows = [...customerPayments(), ...providerPayments, ...refundRows];
  const visibleRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allRows.filter((row) => {
      const matchesCategory = activeFilter === 'all' || row.category === activeFilter;
      const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
      const matchesSearch =
        query.length === 0 ||
        [row.reference, row.relatedReference, row.party, row.method, row.status]
          .some((value) => value.toLowerCase().includes(query));
      return matchesCategory && matchesStatus && matchesSearch;
    });
  }, [activeFilter, allRows, searchQuery, statusFilter]);

  if (!can('finance.view')) {
    return (
      <EmptyState
        title="Payments access denied"
        description="Your account does not hold the finance.view capability. Payment oversight is restricted to authorized administrators."
        icon={<Wallet className="w-6 h-6 stroke-[1.5]" />}
      />
    );
  }

  const customerCount = allRows.filter((row) => row.category === 'customer').length;
  const providerCount = allRows.filter((row) => row.category === 'provider').length;

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[12px] font-medium text-[#596273]">Commercial / Payments</div>
          <h1 className="text-[22px] font-bold text-[#111827] mt-0.5">Payments</h1>
          <p className="text-[13px] text-[#596273] mt-1">Customer collections and provider settlement activity.</p>
        </div>
        <span className="text-[11px] text-[#596273] bg-white px-3 py-1.5 rounded-[6px] border border-[#ECEEF3] self-start sm:self-auto">
          Values in INR · Dates in IST
        </span>
      </div>

      <div className="p-3.5 bg-[#FFF8EB] border border-[#FDE68A] rounded-[10px] text-[13px] text-[#92400E]">
        <strong>Everything here is live.</strong> Online (Razorpay) and offline payments, refunds (operators ask, supervisors and admins approve) and provider shares of completed care visits. Record provider payouts in Providers &gt; Settlements.
      </div>

      {refundMsg && <div className="p-3 rounded-[10px] bg-white border border-[#ECEEF3] text-[13px]">{refundMsg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-[12px] border border-[#ECEEF3]">
          <div className="text-[12px] text-[#596273]">Customer payment records</div>
          <div className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">{customerCount}</div>
          <div className="text-[11px] text-[#596273] mt-1">Online and offline payments</div>
        </div>
        <div className="bg-white p-4 rounded-[12px] border border-[#ECEEF3]">
          <div className="text-[12px] text-[#596273]">Provider settlement entries</div>
          <div className="mt-1 text-[22px] font-semibold text-[#111827] tabular-nums">{providerCount}</div>
          <div className="text-[11px] text-[#596273] mt-1">Due until a payout is recorded</div>
        </div>
      </div>

      <section className="bg-white rounded-[14px] border border-[#ECEEF3] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#ECEEF3]">
          <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Payment category">
            {([
              ['all', 'All records'],
              ['customer', 'Customer payments'],
              ['provider', 'Provider entries'],
              ['refund', `Refunds${refunds.some((r) => r.status === 'requested') ? ' (to approve)' : ''}`],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={activeFilter === value}
                onClick={() => setActiveFilter(value)}
                className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors ${
                  activeFilter === value
                    ? 'bg-[#14151A] text-white border-[#14151A]'
                    : 'bg-white text-[#4B5563] border-[#D9DDE5] hover:bg-[#F8FAFC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search payment, booking, visit, or provider reference..."
            filters={[
              {
                key: 'status',
                label: 'All statuses',
                options: [
                  { label: 'Payment Done', value: 'Payment Done' },
                  { label: 'Pending', value: 'Pending' },
                  { label: 'Rejected', value: REFUND_STATUS_LABEL.rejected },
                ],
              },
            ]}
            activeFilters={{ status: statusFilter }}
            onFilterChange={(_, v) => setStatusFilter(v)}
            onReset={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
          >
            <ExportCsvButton
              fileName={`payments${activeFilter === 'all' ? '' : `-${activeFilter}`}${statusFilter === 'Payment Done' ? '-done' : statusFilter === 'Pending' ? '-pending' : ''}`}
              rows={visibleRows}
              columns={PAYMENT_COLUMNS}
            />
          </FilterBar>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#ECEEF3] text-[11px] font-semibold text-[#596273] uppercase tracking-wider">
                <th className="py-3.5 px-5">Payment / Entry Ref</th>
                <th className="py-3.5 px-4">Booking / Visit Ref</th>
                <th className="py-3.5 px-4">Customer / Provider</th>
                <th className="py-3.5 px-4">Type &amp; Method</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Amount</th>
                <th className="py-3.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3] text-[13px] text-[#374151]">
              {visibleRows.map((row) => (
                <tr key={row.id} className="hover:bg-[#F9FAFB]">
                  <td className="py-4 px-5 font-mono font-medium text-[#111827]">{row.reference}</td>
                  <td className="py-4 px-4 font-mono text-[#1257D6]">{row.relatedReference}</td>
                  <td className="py-4 px-4 font-medium text-[#111827]">{row.party}</td>
                  <td className="py-4 px-4">
                    <div className="text-[#111827]">{row.category === 'customer' ? 'Customer payment' : row.category === 'refund' ? 'Refund to customer' : 'Provider settlement'}</div>
                    <div className="text-[11px] text-[#596273]">{row.method}</div>
                  </td>
                  <td className="py-4 px-4 text-[#596273]">{row.date}</td>
                  <td className="py-4 px-4">
                    <div className="font-mono font-medium text-[#111827]">{formatInr(row.amount)}</div>
                    {row.category === 'provider' && (
                      <div className="text-[10px] text-[#667085]">{row.amountLabel}</div>
                    )}
                  </td>
                  <td className="py-4 px-5 text-right">
                    <span className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold whitespace-nowrap ${statusClass(row.status)}`}>
                      {row.status}
                    </span>
                    {row.statusDetail && row.category !== 'customer' && (
                      <div className="text-[10px] text-[#667085] mt-1">{row.statusDetail}</div>
                    )}
                    {row.refundId && (
                      <div className="mt-2 flex justify-end gap-1.5">
                        <button type="button" onClick={() => decide(row.refundId!, 'approve')}
                                className="px-2 py-1 rounded-[6px] bg-[#1565F0] text-white text-[11px] font-semibold">Approve</button>
                        <button type="button" onClick={() => decide(row.refundId!, 'reject')}
                                className="px-2 py-1 rounded-[6px] border border-[#D9DDE5] text-[11px] font-semibold">Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-10 text-center">
                    <div className="text-[14px] font-semibold text-[#111827]">No payment records match</div>
                    <p className="text-[12px] text-[#596273] mt-1">Try another reference or payment category.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-[#ECEEF3] text-[12px] text-[#596273]">
          Showing {visibleRows.length} of {allRows.length} records.
        </div>
      </section>
    </div>
  );
};
