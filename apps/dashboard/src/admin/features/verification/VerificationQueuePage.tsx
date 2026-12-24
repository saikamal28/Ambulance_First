// ADM-S49: Verification Queue Page
import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Search,
  Filter,
  ArrowRight,
  Clock,
  AlertTriangle,
  FileCheck,
  CheckCircle2,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { verificationStore } from '../../data/verificationStore';
import { VerificationApplication, ApplicationStatus } from '../../types';
import { usePrototype } from '../../lib/prototypeContext';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const APPLICATION_COLUMNS: CsvColumn<VerificationApplication>[] = [
  { header: 'Application ID', value: (a) => a.id },
  { header: 'Subject', value: (a) => a.subjectName },
  { header: 'Subject Detail', value: (a) => a.subjectSubtext },
  { header: 'Subject Type', value: (a) => a.subjectType },
  { header: 'Application Type', value: (a) => a.type },
  { header: 'Status', value: (a) => a.status },
  { header: 'Link Status', value: (a) => a.link.status },
  { header: 'Documents Accepted', value: (a) => `${a.documents.filter((d) => d.status === 'Accepted').length}/${a.documents.length}` },
  { header: 'Open Findings', value: (a) => a.findings.filter((f) => f.status !== 'Closed').length },
  { header: 'Registered By', value: (a) => a.registeredBy },
  { header: 'Registered At', value: (a) => a.registeredAt },
  { header: 'Submitted At', value: (a) => a.submittedAt },
  { header: 'Last Updated', value: (a) => a.lastUpdatedAt },
];

export const VerificationQueuePage: React.FC = () => {
  const navigate = useNavigate();
  const { config } = usePrototype();

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectTypeFilter, setSubjectTypeFilter] = useState<'all' | 'Ambulance' | 'Driver' | 'Doctor' | 'Nurse' | 'Provider'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [onlyExpiring, setOnlyExpiring] = useState(false);
  const [onlyMyRegistrations, setOnlyMyRegistrations] = useState(false);

  useLiveVersion();
  const kpis = verificationStore.getQueueKPIs();
  const allApps = verificationStore.getApplications();

  // Filter application list
  const filteredApps = useMemo(() => {
    return allApps.filter((app) => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchId = app.id.toLowerCase().includes(query);
        const matchName = app.subjectName.toLowerCase().includes(query);
        const matchType = app.type.toLowerCase().includes(query);
        if (!matchId && !matchName && !matchType) return false;
      }

      if (subjectTypeFilter !== 'all' && app.subjectType !== subjectTypeFilter) {
        return false;
      }

      if (statusFilter !== 'all' && app.status !== statusFilter) {
        return false;
      }

      if (onlyMyRegistrations && app.registeredBy !== config.signedInAdmin) {
        return false;
      }

      return true;
    });
  }, [allApps, searchQuery, subjectTypeFilter, statusFilter, onlyMyRegistrations, config.signedInAdmin]);

  const getStatusBadge = (status: ApplicationStatus) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-[#DDF3E4] text-[#166534] border-[#BBF7D0]';
      case 'APPROVED_WITH_RESTRICTIONS':
        return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
      case 'UNDER_REVIEW':
      case 'SUBMITTED':
      case 'RESUBMITTED':
        return 'bg-[#E9EFFC] text-[#1D4ED8] border-[#BFDBFE]';
      case 'CORRECTION_REQUIRED':
        return 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]';
      case 'DRAFT':
        return 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]';
      case 'SUSPENDED':
      case 'REJECTED':
        return 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]';
      default:
        return 'bg-[#F3F4F6] text-[#596273] border-[#E5E7EB]';
    }
  };

  const getStatusLabel = (app: VerificationApplication) => {
    if (app.status === 'DRAFT' && (app.link.status === 'Not sent' || app.link.status === 'Link shared')) {
      return 'Awaiting documents';
    }
    if (app.status === 'DRAFT' && app.link.status === 'Opened') {
      return 'Opened by recipient';
    }
    return app.status.replace(/_/g, ' ');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">
              Credential &amp; Asset Verification
            </h1>
            <span className="px-2 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-semibold border border-[#DBEAFE]">
              {kpis.openCount} Open Applications
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Independent review queue for ambulances, drivers, and clinical medical personnel.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <ExportCsvButton fileName="verification-applications" rows={filteredApps} columns={APPLICATION_COLUMNS} />
          <Link
            to="/admin/verification/requirements"
            className="px-3.5 py-2 text-[12px] font-medium text-[#111827] bg-white border border-[#D9DDE5] hover:bg-[#F9FAFB] rounded-[8px] transition-colors shadow-xs inline-flex items-center gap-1.5"
          >
            <span>Platform Requirements</span>
          </Link>
        </div>
      </div>

      {/* Persistent Reviewer Integrity Notice */}
      <div className="p-3 bg-[#EEF4FF] border border-[#BFDBFE] rounded-[10px] text-[#1D4ED8] text-[12px] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            <strong>Authenticity Governance:</strong> Uploaded documents are not proof of authenticity. Each document must be cross-verified against official issuing registries before approval.
          </span>
        </div>
        <span className="text-[11px] text-[#2563EB] font-medium shrink-0">
          Signed in as: <strong className="underline">{config.signedInAdmin}</strong>
        </span>
      </div>

      {/* 4 Pastel KPI Tiles + Expiring documents badge */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-[#FAF5FF] border border-[#F3E8FF] rounded-[12px] p-4">
          <span className="text-[11px] font-semibold text-[#7E22CE] uppercase tracking-wider block">
            Open Applications
          </span>
          <div className="text-[24px] font-bold text-[#581C87] mt-1 tabular-nums">
            {kpis.openCount}
          </div>
          <span className="text-[11px] text-[#7E22CE]">Active in queue</span>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[12px] p-4">
          <span className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider block">
            Awaiting Documents
          </span>
          <div className="text-[24px] font-bold text-[#1E293B] mt-1 tabular-nums">
            {kpis.awaitingDocsCount}
          </div>
          <span className="text-[11px] text-[#64748B]">Link dispatched to holder</span>
        </div>

        <div className="bg-[#EFF6FF] border border-[#DBEAFE] rounded-[12px] p-4">
          <span className="text-[11px] font-semibold text-[#1E40AF] uppercase tracking-wider block">
            Under Review
          </span>
          <div className="text-[24px] font-bold text-[#1E3A8A] mt-1 tabular-nums">
            {kpis.underReviewCount}
          </div>
          <span className="text-[11px] text-[#2563EB]">Ready for lane decisions</span>
        </div>

        <div className="bg-[#FEF2F2] border border-[#FEE2E2] rounded-[12px] p-4">
          <span className="text-[11px] font-semibold text-[#B91C1C] uppercase tracking-wider block">
            Correction Required
          </span>
          <div className="text-[24px] font-bold text-[#991B1B] mt-1 tabular-nums">
            {kpis.correctionRequiredCount}
          </div>
          <span className="text-[11px] text-[#B91C1C]">Open reviewer findings</span>
        </div>

        <div className="bg-white border border-[#ECEEF3] rounded-[12px] p-4 flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block">
            Expiry Horizon
          </span>
          <div className="text-[20px] font-bold text-[#111827] mt-1 tabular-nums">
            {kpis.expiringWithin30DaysCount}{' '}
            <span className="text-[12px] font-normal text-[#B45309]">expiring</span>
          </div>
          <span className="text-[11px] text-[#B91C1C] font-semibold">
            {kpis.expiredCount} Expired (Suspended)
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <span className="pb-3 font-semibold text-[#111827] border-b-2 border-[#111827]">
          Verification Queue ({filteredApps.length})
        </span>
        <Link
          to="/admin/verification/requirements"
          className="pb-3 font-medium text-[#596273] hover:text-[#111827]"
        >
          Checklist Requirements
        </Link>
      </div>

      {/* FilterBar */}
      <div className="bg-white rounded-[12px] border border-[#ECEEF3] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              placeholder="Search by application ID, subject name, or vehicle number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white focus:outline-none focus:ring-1 focus:ring-[#1565F0]"
            />
          </div>

          <select
            aria-label="Filter by type"
            value={subjectTypeFilter}
            onChange={(e) => setSubjectTypeFilter(e.target.value as any)}
            className="px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white"
          >
            <option value="all">All Subject Types</option>
            <option value="Ambulance">Ambulances</option>
            <option value="Driver">Drivers</option>
            <option value="Doctor">Doctors</option>
            <option value="Nurse">Nurses</option>
            <option value="Provider">Care providers</option>
          </select>

          <select
            aria-label="Filter by application status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white"
          >
            <option value="all">All Application Statuses</option>
            <option value="DRAFT">Awaiting Documents (Draft)</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="CORRECTION_REQUIRED">Correction Required</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVED">Approved</option>
            <option value="SUSPENDED">Suspended</option>
          </select>

          <label className="flex items-center gap-1.5 text-[12px] text-[#374151] cursor-pointer pl-1">
            <input
              type="checkbox"
              checked={onlyMyRegistrations}
              onChange={(e) => setOnlyMyRegistrations(e.target.checked)}
              className="rounded text-[#1257D6]"
            />
            <span>Registered by me ({config.signedInAdmin})</span>
          </label>
        </div>
      </div>

      {/* Applications Table */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#ECEEF3] bg-[#F9FAFB] text-[#667085] font-medium">
                <th className="py-3 px-4">Application ID</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Application Status</th>
                <th className="py-3 px-4">Link Status</th>
                <th className="py-3 px-4">Documents</th>
                <th className="py-3 px-4">Open Findings</th>
                <th className="py-3 px-4">Registered By</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3]">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#596273]">
                    No verification applications matching the selected criteria.
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => (
                  <tr key={app.id} className="hover:bg-[#F9FAFB] transition-colors">
                    {/* Application ID */}
                    <td className="py-3 px-4 font-mono font-semibold text-[#111827]">
                      <Link
                        to={`/admin/verification/${app.id}`}
                        className="text-[#1257D6] hover:underline"
                      >
                        {app.id}
                      </Link>
                    </td>

                    {/* Subject */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#111827]">{app.subjectName}</div>
                      <div className="text-[11px] text-[#596273]">{app.subjectSubtext}</div>
                    </td>

                    {/* Subject Type */}
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#F1F5FD] text-[#1E40AF] text-[11px] font-semibold border border-[#DBEAFE]">
                        {app.subjectType}
                      </span>
                    </td>

                    {/* Application Status */}
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border ${getStatusBadge(
                          app.status
                        )}`}
                        title={`Raw state: ${app.status}`}
                      >
                        {getStatusLabel(app)}
                      </span>
                    </td>

                    {/* Link Status */}
                    <td className="py-3 px-4 text-[12px] text-[#596273]">
                      <span className="font-medium text-[#374151]">{app.link.status}</span>
                    </td>

                    {/* Documents accepted */}
                    <td className="py-3 px-4">
                      <div className="text-[12px] font-medium text-[#111827]">
                        {app.documents.filter((d) => d.status === 'Accepted').length} / {app.documents.length} accepted
                      </div>
                    </td>

                    {/* Findings */}
                    <td className="py-3 px-4">
                      {app.findings.filter((f) => f.status !== 'Closed').length > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] text-[11px] font-semibold">
                          {app.findings.filter((f) => f.status !== 'Closed').length} open
                        </span>
                      ) : (
                        <span className="text-[#667085] text-[12px]">None</span>
                      )}
                    </td>

                    {/* Registered By */}
                    <td className="py-3 px-4 text-[12px] text-[#4B5563]">
                      <span>{app.registeredBy}</span>
                    </td>

                    {/* Action */}
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/admin/verification/${app.id}`}
                        className="px-3 py-1.5 text-[12px] font-semibold text-[#1257D6] bg-white border border-[#ECEEF3] hover:bg-[#EEF4FF] rounded-[6px] transition-colors inline-flex items-center gap-1"
                      >
                        <span>Review</span>
                        <ArrowRight className="w-3.5 h-3.5" />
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
