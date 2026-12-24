/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { displayId } from '../../../shared/displayId';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  UserCheck,
  ShieldCheck,
  Search,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Eye,
  SlidersHorizontal,
  FileText,
  DollarSign,
} from 'lucide-react';
import { providerStore } from '../../data/providerStore';
import { ProviderProfile, ProviderType, ProviderStatus } from '../../types/provider';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';

const PROVIDER_COLUMNS: CsvColumn<ProviderProfile>[] = [
  { header: 'Provider ID', value: (p) => displayId(p.id) },
  { header: 'Name', value: (p) => p.name },
  { header: 'Type', value: (p) => p.type },
  { header: 'Specialty', value: (p) => p.clinicianSpecialty ?? p.subtype },
  { header: 'Email', value: (p) => p.email },
  { header: 'Phone', value: (p) => p.phone },
  { header: 'Address', value: (p) => p.address },
  { header: 'Service Areas', value: (p) => p.serviceAreas.join('; ') },
  { header: 'Status', value: (p) => p.status },
  { header: 'Published', value: (p) => (p.isPublished ? 'Yes' : 'No') },
  { header: 'Team Members', value: (p) => p.teamMembersCount },
  { header: 'Completed Visits', value: (p) => p.completedVisitsCount },
  { header: 'Rating', value: (p) => p.rating },
  { header: 'Commission', value: (p) => (p.commissionModel === 'rehabilitation_zero_commission' ? '0% (rehabilitation)' : '10% / 90%') },
  { header: 'Registered', value: (p) => p.registeredDate },
  { header: 'Last Reviewed', value: (p) => p.lastReviewedDate },
];

export const ProviderDirectoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [providers, setProviders] = useState<ProviderProfile[]>(providerStore.getProviders());
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    return providerStore.subscribe(() => {
      setProviders([...providerStore.getProviders()]);
    });
  }, []);

  const filtered = providers.filter((p) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q);
      if (!match) return false;
    }
    if (typeFilter !== 'all' && p.type !== typeFilter) return false;
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 bg-white p-6 rounded-[14px] border border-[#ECEEF3] shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#596273] uppercase tracking-wider mb-1">
            <span>Care Provider Governance</span>
            <span>/</span>
            <span className="text-[#1257D6]">Directory &amp; Oversight</span>
          </div>
          <h1 className="text-[22px] font-bold text-[#111827]">
            Care Provider Governance Directory
          </h1>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Oversee provider organizations, independent clinicians, evidence verification, publication, and scope controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ExportCsvButton fileName="care-providers" rows={filtered} columns={PROVIDER_COLUMNS} />
          <Link
            to="/admin/providers/fulfillment"
            className="px-4 py-2.5 bg-white border border-[#D9DDE5] text-[#374151] rounded-[10px] text-[13px] font-medium hover:bg-[#F9FAFB] flex items-center gap-2 transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-[#0B7A49]" />
            <span>Fulfillment Oversight</span>
          </Link>
          <Link
            to="/admin/providers/settlements"
            className="px-4 py-2.5 bg-white border border-[#D9DDE5] text-[#374151] rounded-[10px] text-[13px] font-medium hover:bg-[#F9FAFB] flex items-center gap-2 transition-colors"
          >
            <DollarSign className="w-4 h-4 text-[#7E22CE]" />
            <span>Settlements (10/90)</span>
          </Link>
          <Link
            to="/admin/providers/new"
            className="px-4 py-2.5 bg-[#1565F0] hover:bg-[#1351D0] text-white rounded-[10px] text-[13px] font-medium flex items-center gap-2 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Onboard Provider</span>
          </Link>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-[12px] border border-[#ECEEF3] shadow-xs flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <div>
            <span className="text-[12px] font-medium text-[#596273]">Total Providers</span>
            <div className="text-[24px] font-bold text-[#111827] mt-1">{providers.length}</div>
            <span className="text-[11px] text-[#166534] font-medium mt-1 inline-flex items-center gap-1">
              <span>Organizations &amp; Clinicians</span>
            </span>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#EFF6FF] text-[#1257D6] flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-[12px] border border-[#ECEEF3] shadow-xs flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <div>
            <span className="text-[12px] font-medium text-[#596273]">Verified &amp; Published</span>
            <div className="text-[24px] font-bold text-[#111827] mt-1">
              {providers.filter((p) => p.status === 'VERIFIED_PUBLISHED').length}
            </div>
            <span className="text-[11px] text-[#0B7A49] font-medium mt-1 inline-flex items-center gap-1">
              <span>Active on customer discovery</span>
            </span>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#DDF3E4] text-[#166534] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-[12px] border border-[#ECEEF3] shadow-xs flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <div>
            <span className="text-[12px] font-medium text-[#596273]">Under Review / Evidence Pending</span>
            <div className="text-[24px] font-bold text-[#111827] mt-1">
              {providers.filter((p) => p.status === 'UNDER_REVIEW' || p.status === 'EVIDENCE_PENDING').length}
            </div>
            <span className="text-[11px] text-[#B45309] font-medium mt-1 inline-flex items-center gap-1">
              <span>Pending credential audit</span>
            </span>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-[12px] border border-[#ECEEF3] shadow-xs flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <div>
            <span className="text-[12px] font-medium text-[#596273]">Independent Clinicians</span>
            <div className="text-[24px] font-bold text-[#111827] mt-1">
              {providers.filter((p) => p.type === 'independent_clinician').length}
            </div>
            <span className="text-[11px] text-[#7E22CE] font-medium mt-1 inline-flex items-center gap-1">
              <span>Doctors, Nurses &amp; Specialists</span>
            </span>
          </div>
          <div className="w-10 h-10 rounded-[10px] bg-[#F3E8FF] text-[#7E22CE] flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-[12px] border border-[#ECEEF3] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
        <div className="relative w-full sm:w-[360px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#667085]" />
          <input
            type="text"
            placeholder="Search providers by name, ID or area..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <select
            aria-label="Filter by Types"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="max-w-full px-3 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#374151] focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="organization">Organizations / Clinics</option>
            <option value="independent_clinician">Independent Clinicians</option>
          </select>

          <select
            aria-label="Filter by Statuses"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="max-w-full px-3 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#374151] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="VERIFIED_PUBLISHED">Verified &amp; Published</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="EVIDENCE_PENDING">Evidence Pending</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      {/* Providers Table */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#ECEEF3] text-[11px] font-semibold text-[#596273] uppercase tracking-wider">
                <th className="py-3.5 px-5">Provider Name / ID</th>
                <th className="py-3.5 px-4">Type &amp; Specialty</th>
                <th className="py-3.5 px-4">Service Areas</th>
                <th className="py-3.5 px-4">Evidence Status</th>
                <th className="py-3.5 px-4">Publication</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3] text-[13px] text-[#374151]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#667085]">
                    No providers found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F9FAFB] transition-colors">
                    <td className="py-4 px-5">
                      <div className="font-semibold text-[#111827]">{p.name}</div>
                      <div className="text-[11px] font-mono text-[#667085] mt-0.5">{displayId(p.id)}</div>
                    </td>
                    <td className="py-4 px-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-[6px] text-[11px] font-medium ${
                        p.type === 'organization' ? 'bg-[#EFF6FF] text-[#1257D6]' : 'bg-[#F3E8FF] text-[#7E22CE]'
                      }`}>
                        {p.type === 'organization' ? p.subtype || 'Organization' : p.clinicianSpecialty || 'Independent Clinician'}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <div className="text-[12px] text-[#4B5563] truncate max-w-[200px]" title={p.serviceAreas.join(', ')}>
                        {p.serviceAreas.join(', ')}
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold ${
                        p.status === 'VERIFIED_PUBLISHED'
                          ? 'bg-[#DDF3E4] text-[#166534]'
                          : p.status === 'UNDER_REVIEW'
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}>
                        {p.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      {p.isPublished ? (
                        <span className="text-[12px] text-[#166534] font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Published
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#596273]">Unpublished</span>
                      )}
                    </td>
                    <td className="py-4 px-5 text-right">
                      <Link
                        to={`/admin/providers/${p.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#D9DDE5] text-[#374151] rounded-[8px] text-[12px] font-medium hover:bg-[#F8FAFC]"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#1257D6]" />
                        <span>Inspect</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
