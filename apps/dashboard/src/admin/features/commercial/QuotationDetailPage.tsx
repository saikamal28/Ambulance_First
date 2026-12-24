import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Lock, FileText, CheckCircle, Clock, ShieldAlert, History } from 'lucide-react';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { LoadingSkeleton } from '../../components/feedback/LoadingState';
import { adminApi as mockApi } from '../../data/adminApi';
import { Quotation } from '../../types';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

export const QuotationDetailPage: React.FC = () => {
  const { quotationId } = useParams<{ quotationId: string }>();
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const live = useLiveVersion();

  useEffect(() => {
    if (quotationId) {
      mockApi.getQuotation(quotationId).then((data) => {
        setQuotation(data);
        setIsLoading(false);
      });
    }
  }, [quotationId, live]);

  if (isLoading) return <LoadingSkeleton lines={4} />;

  if (!quotation) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3]">
        <h3 className="text-[16px] font-semibold text-[#111827]">Quotation not found</h3>
        <Link
          to="/admin/quotations"
          className="mt-4 inline-flex items-center px-4 py-2 text-[13px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          Return to Quotations
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/quotations"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[20px] font-semibold text-[#111827] font-mono">
                {quotation.id} (v{quotation.version})
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
                <Lock className="w-3 h-3 stroke-[1.5]" />
                <span>Read-Only Oversight</span>
              </span>
            </div>
            <p className="text-[12px] text-[#596273] mt-0.5">
              Linked Booking:{' '}
              <Link to={`/admin/bookings/${quotation.bookingId}`} className="text-[#1257D6] hover:underline font-mono">
                {quotation.bookingId}
              </Link>{' '}
              · Issued {quotation.issuedDate} · Valid until {quotation.validUntil}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge kind="quotation" value={quotation.status} />
        </div>
      </div>

      {/* Grid: 2:1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2/3): Itemized Breakdown */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
              Itemized Cost Breakdown
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                    <th scope="col" className="pb-3">Component / Service Item</th>
                    <th scope="col" className="pb-3 text-center">Qty / Units</th>
                    <th scope="col" className="pb-3 text-right">Unit Rate</th>
                    <th scope="col" className="pb-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF3]">
                  {quotation.lineItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 text-[#111827] font-medium">{item.description}</td>
                      <td className="py-3 text-center text-[#596273] tabular-nums">{item.quantity}</td>
                      <td className="py-3 text-right text-[#596273] tabular-nums">
                        ₹{item.rate.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 text-right font-medium text-[#111827] tabular-nums">
                        ₹{item.amount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="mt-6 pt-4 border-t border-[#ECEEF3] flex justify-end">
              <div className="w-64 space-y-2 text-[13px]">
                <div className="flex justify-between text-[#596273]">
                  <span>Base &amp; Distance Fare:</span>
                  <span className="tabular-nums">₹{(quotation.baseFare + quotation.perKmRate * quotation.distanceKm).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-[#596273]">
                  <span>Equipment &amp; Clinical Crew:</span>
                  <span className="tabular-nums">₹{(quotation.specializedEquipmentCost + quotation.crewCost).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-[#596273]">
                  <span>Statutory Taxes (GST):</span>
                  <span className="tabular-nums">₹{quotation.taxAmount.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-[16px] font-semibold text-[#111827] pt-2 border-t border-[#ECEEF3]">
                  <span>Total Quoted:</span>
                  <span className="tabular-nums">₹{quotation.totalAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Terms & Conditions */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <h3 className="text-[14px] font-semibold text-[#111827] mb-2">Terms &amp; Operational Conditions</h3>
            <p className="text-[13px] text-[#596273] leading-relaxed">{quotation.terms}</p>
          </div>
        </div>

        {/* Right Column (1/3) */}
        <div className="space-y-6">
          {/* Customer Decision Card */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <h3 className="text-[15px] font-semibold text-[#111827] mb-3">Customer Decision</h3>
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3] space-y-2 text-[13px]">
              <div>
                <span className="text-[11px] text-[#596273] block">Recorded Outcome:</span>
                <span className="font-semibold text-[#111827] text-[15px]">
                  {quotation.customerDecision}
                </span>
              </div>
              <div className="text-[11px] text-[#596273] pt-1 border-t border-[#ECEEF3]">
                Decision recorded from the Customer app or by Operations on the customer's instruction.
              </div>
            </div>
          </div>

          {/* Version History List */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-[#4B5563]" />
              <h3 className="text-[15px] font-semibold text-[#111827]">Version History</h3>
            </div>
            <div className="space-y-3 text-[12px]">
              <div className="p-2.5 rounded-[8px] bg-[#F1F5FD] border border-[#DBEAFE] flex justify-between">
                <div>
                  <span className="font-semibold text-[#1E40AF]">v{quotation.version} (Current)</span>
                  <div className="text-[#596273] text-[11px]">Issued {quotation.issuedDate}</div>
                </div>
                <span className="font-medium text-[#111827]">₹{quotation.totalAmount.toLocaleString('en-IN')}</span>
              </div>
              {quotation.version > 1 && (
                <div className="p-2.5 rounded-[8px] bg-white border border-[#ECEEF3] text-[11px] text-[#596273]">
                  Earlier versions ({quotation.version - 1}) are in the booking's quote history in Operations.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
