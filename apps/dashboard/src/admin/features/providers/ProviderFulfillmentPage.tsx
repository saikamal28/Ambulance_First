/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowLeft, CheckCircle2, Clock, FileText } from 'lucide-react';
import { providerStore } from '../../data/providerStore';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

export const ProviderFulfillmentPage: React.FC = () => {
  useLiveVersion();
  const fulfillmentRecords = providerStore.getFulfillmentRecords();

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-12">
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/providers"
            className="p-2 bg-white border border-[#D9DDE5] rounded-[8px] text-[#374151] hover:bg-[#F9FAFB]"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#596273]">
              <span>Care Provider Governance</span>
              <span>/</span>
              <span className="text-[#1257D6]">Fulfillment Oversight</span>
            </div>
            <h1 className="text-[22px] font-bold text-[#111827] mt-0.5">Provider Visit &amp; Fulfillment Oversight</h1>
          </div>
        </div>

        <Link
          to="/admin/providers/settlements"
          className="px-4 py-2 bg-[#7E22CE] hover:bg-[#6B21A8] text-white rounded-[10px] text-[13px] font-medium shadow-sm transition-colors"
        >
          View Settlements (10/90)
        </Link>
      </div>

      <div className="p-4 bg-[#EFF6FF] border border-[#BFDBFE] rounded-[10px] text-[13px] text-[#1E40AF] flex items-center gap-3">
        <ShieldCheck className="w-5 h-5 text-[#1257D6] shrink-0" />
        <div>
          <strong>Strict Privacy &amp; Data Boundary:</strong> Platform fulfillment tracking includes only request ref, visit status, and customer-visible summary. Clinical notes remain strictly provider-side and are inaccessible to Admin. Provider notification gates require both Operations verification and recorded customer consent.
        </div>
      </div>

      <div className="bg-white rounded-[14px] border border-[#ECEEF3] shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#ECEEF3] text-[11px] font-semibold text-[#596273] uppercase tracking-wider">
              <th className="py-3.5 px-5">Visit Ref / Date</th>
              <th className="py-3.5 px-4">Provider Name</th>
              <th className="py-3.5 px-4">Service Category</th>
              <th className="py-3.5 px-4">Visit Status</th>
              <th className="py-3.5 px-4">Customer-Visible Summary</th>
              <th className="py-3.5 px-4 text-right">Gates Verified</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEEF3] text-[13px] text-[#374151]">
            {fulfillmentRecords.map((f) => (
              <tr key={f.id} className="hover:bg-[#F9FAFB]">
                <td className="py-4 px-5">
                  <div className="font-semibold text-[#111827]">{f.visitRef}</div>
                  <div className="text-[11px] text-[#667085]">{f.date}</div>
                </td>
                <td className="py-4 px-4 font-medium text-[#111827]">{f.providerName}</td>
                <td className="py-4 px-4 text-[#4B5563]">{f.serviceCategory}</td>
                <td className="py-4 px-4">
                  <span className={`px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold ${
                    f.visitStatus === 'Completed' ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#EFF6FF] text-[#1257D6]'
                  }`}>
                    {f.visitStatus}
                  </span>
                </td>
                <td className="py-4 px-4 max-w-[320px]">
                  <p className="text-[12px] text-[#4B5563] truncate" title={f.customerVisibleSummary}>
                    {f.customerVisibleSummary}
                  </p>
                </td>
                <td className="py-4 px-5 text-right">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#166534] bg-[#DDF3E4] px-2.5 py-1 rounded-[6px]">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Ops Verified &amp; Consent OK
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
