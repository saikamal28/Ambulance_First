import { errorMessage } from '../../../shared/errors';
import React, { useState, useEffect } from 'react';
import { PROVIDER_TYPES, providerTypeByRole } from '../../data/providerTypes';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Stethoscope,
  Headphones,
  CheckCircle2,
  Clock,
  AlertCircle,
  ExternalLink,
  Copy,
  Send,
  Car,
  Shield,
  Eye,
  EyeOff,
} from 'lucide-react';
import { FilterBar, Pagination } from '../../components/data-display/FilterBar';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { TableLoadingSkeleton } from '../../components/feedback/LoadingState';
import { usePrototype } from '../../lib/prototypeContext';
import { verificationStore } from '../../data/verificationStore';
import { StaffMember, ApplicationStatus } from '../../types';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';

const STAFF_COLUMNS: CsvColumn<StaffMember>[] = [
  { header: 'Staff ID', value: (m) => m.employeeId },
  { header: 'Name', value: (m) => m.name },
  { header: 'Role', value: (m) => m.role },
  { header: 'Email', value: (m) => m.email },
  { header: 'Phone', value: (m) => m.phone },
  { header: 'Registration No', value: (m) => m.registrationNumber },
  { header: 'Registration Authority', value: (m) => m.registrationAuthority },
  { header: 'Specialty', value: (m) => m.specialty },
  { header: 'Region', value: (m) => m.region },
  { header: 'First Hour Fare (INR)', value: (m) => m.firstHourRupees },
  { header: 'Extra Hour Fare (INR)', value: (m) => m.extraHourRupees },
  { header: 'Verification', value: (m) => m.verificationStatus },
  { header: 'Documents Accepted', value: (m) => (m.documentsTotalCount ? `${m.documentsAcceptedCount ?? 0}/${m.documentsTotalCount}` : '') },
  { header: 'Link Status', value: (m) => m.linkStatus },
  { header: 'Account Status', value: (m) => m.status },
  { header: 'Joined', value: (m) => m.joinedDate },
];


export const StaffListPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRole = searchParams.get('role') || 'all';
  const initialStatus = searchParams.get('status') || 'all';

  const navigate = useNavigate();
  const { config, showToast } = usePrototype();

  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState(initialRole);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [quickFilter, setQuickFilter] = useState<'all' | 'awaiting' | 'review' | 'correction' | 'approved'>('all');
  // Gap A4: staff accounts and clinical crew are different things and are listed apart.
  const [classFilter, setClassFilter] = useState<'all' | 'accounts' | 'crew'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isLoading, setIsLoading] = useState(true);

  // Sync with store
  useEffect(() => {
    const data = verificationStore.getStaff();
    setStaffList(data);
    setIsLoading(false);

    const unsubscribe = verificationStore.subscribe(() => {
      setStaffList(verificationStore.getStaff());
    });
    return unsubscribe;
  }, [config.viewState]);

  const handleCopyLink = (staff: StaffMember, e: React.MouseEvent) => {
    e.stopPropagation();
    const app = staff.applicationId ? verificationStore.getApplication(staff.applicationId) : null;
    const token = app?.linkToken || app?.link.token;
    if (!token) {
      showToast({ type: 'info', title: 'No verification link', message: `${staff.name} has no open verification file.` });
      return;
    }
    const linkUrl = `${window.location.origin}/verify/${token}`;
    navigator.clipboard?.writeText?.(linkUrl);
    showToast({
      type: 'info',
      title: 'Verification Link Copied',
      message: `Copied secure link for ${staff.name}.`,
    });
  };

  const handleResendLink = (staff: StaffMember, e: React.MouseEvent) => {
    e.stopPropagation();
    if (staff.applicationId) {
      const app = verificationStore.getApplication(staff.applicationId);
      if (app) {
        void verificationStore.resendLink(app.id, config.signedInAdmin).then((out) => showToast(
          out.emailed
            ? { type: 'success', title: 'Link e-mailed', message: `Document upload link e-mailed to ${out.to}.` }
            : { type: 'warning', title: 'Link not e-mailed',
                message: out.error ?? 'E-mail is switched off on the server (AF_EMAIL_BACKEND). Copy the link and share it.' },
        ), (err) => showToast({ type: 'error', title: 'Not saved', message: errorMessage(err) }));
      }
    } else {
      showToast({ type: 'info', title: 'No verification link', message: `${staff.name} has no open verification file.` });
    }
  };

  const filtered = staffList.filter((s) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        s.name.toLowerCase().includes(q) ||
        s.employeeId?.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.registrationNumber && s.registrationNumber.toLowerCase().includes(q));
      if (!match) return false;
    }

    // Operators hold staff accounts with roles; doctors and nurses are clinical crew.
    if (classFilter === 'accounts' && s.role !== 'Operator') return false;
    if (classFilter === 'crew' && s.role === 'Operator') return false;

    if (roleFilter !== 'all' && s.role !== roleFilter) return false;
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;

    if (quickFilter !== 'all') {
      if (quickFilter === 'awaiting' && s.verificationStatus !== 'DRAFT' && (s.verificationStatus as any) !== 'AWAITING_DOCUMENTS') return false;
      if (quickFilter === 'review' && s.verificationStatus !== 'UNDER_REVIEW') return false;
      if (quickFilter === 'correction' && s.verificationStatus !== 'CORRECTION_REQUIRED') return false;
      if (quickFilter === 'approved' && s.verificationStatus !== 'APPROVED') return false;
    }

    return true;
  });

  const totalRecords = filtered.length;
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const getVerificationChip = (s: StaffMember) => {
    if (s.role === 'Operator') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#F3F4F6] text-[#4B5563]">
          Account Invite Only
        </span>
      );
    }

    const st = s.verificationStatus || 'DRAFT';
    switch (st) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#DDF3E4] text-[#166534]">
            <CheckCircle2 className="w-3 h-3 stroke-[2]" />
            Approved
          </span>
        );
      case 'UNDER_REVIEW':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#E9EFFC] text-[#1D4ED8]">
            <Clock className="w-3 h-3 stroke-[2]" />
            Under Review
          </span>
        );
      case 'CORRECTION_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#FDE3E3] text-[#B91C1C]">
            <AlertCircle className="w-3 h-3 stroke-[2]" />
            Correction Req.
          </span>
        );
      case 'SUBMITTED':
      case 'RESUBMITTED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#E0E7FF] text-[#4338CA]">
            <Clock className="w-3 h-3 stroke-[2]" />
            Submitted
          </span>
        );
      case 'DRAFT':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#FFF1DC] text-[#B45309]">
            <Clock className="w-3 h-3 stroke-[2]" />
            Awaiting Docs
          </span>
        );
    }
  };

  const getLinkStatusChip = (s: StaffMember) => {
    if (s.role === 'Operator') {
      return <span className="text-[11px] text-[#667085]">—</span>;
    }
    const st = s.linkStatus || 'Not sent';
    const colorMap: Record<string, string> = {
      Active: 'bg-[#DDF3E4] text-[#166534]',
      Delivered: 'bg-[#E9EFFC] text-[#1D4ED8]',
      Opened: 'bg-[#FFF1DC] text-[#B45309]',
      Expired: 'bg-[#FDE3E3] text-[#B91C1C]',
      Revoked: 'bg-[#F3F4F6] text-[#596273]',
    };
    return (
      <span className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium ${colorMap[st] || 'bg-[#F3F4F6] text-[#4B5563]'}`}>
        {st}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Notice Banner explaining Driver separation */}
      <div className="p-3.5 bg-[#F1F5FD] border border-[#BFDBFE] rounded-[10px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[#1E40AF]">
        <div className="flex items-center gap-2">
          <Car className="w-4 h-4 text-[#2563EB] shrink-0 stroke-[1.5]" />
          <span>
            <strong>Fleet Architecture Notice:</strong> Drivers are registered and verified under{' '}
            <Link to="/admin/fleet?tab=drivers" className="underline font-semibold hover:text-[#1D4ED8]">
              Fleet → Drivers
            </Link>
            . Staff Directory manages Clinical Doctors, Nurses, and Operational staff.
          </span>
        </div>
        <Link
          to="/admin/fleet?tab=drivers"
          className="inline-flex items-center gap-1 font-semibold hover:underline text-[12px] shrink-0"
        >
          <span>Open Fleet Drivers</span>
          <ExternalLink className="w-3 h-3" />
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Staff Directory</h1>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Manage clinical credentials (Doctors &amp; Nurses) and triage operational staff (Operators).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/admin/verification"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#ECEEF3] hover:bg-[#F9FAFB] text-[#374151] text-[13px] font-medium rounded-[8px] transition-colors"
          >
            <Shield className="w-4 h-4 stroke-[1.5]" />
            <span>Verification Queue</span>
          </Link>
          <Link
            to="/admin/staff/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px] transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4 stroke-[1.5]" />
            <span>Add Staff Member</span>
          </Link>
        </div>
      </div>

      {/* Gap A4: staff-account vs clinical-crew split */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-2 inline-flex items-center gap-1 text-[12px]">
        {[
          { key: 'all', label: 'All people' },
          { key: 'accounts', label: 'Staff accounts (Operators)' },
          { key: 'crew', label: 'Home Care providers (6 types)' },
        ].map((option) => (
          <button
            key={option.key}
            onClick={() => {
              setClassFilter(option.key as any);
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-[8px] font-medium transition-colors ${
              classFilter === option.key
                ? 'bg-[#111318] text-white'
                : 'text-[#4B5563] hover:bg-[#F3F4F6]'
            }`}
          >
            {option.label}
          </button>
        ))}
        <span className="px-2 text-[11px] text-[#667085]">
          {classFilter === 'crew'
            ? 'Crew records link to fleet allocations; they do not hold workspace roles.'
            : classFilter === 'accounts'
              ? 'Operators hold workspace roles and capabilities.'
              : 'Drivers are managed under Fleet → Drivers.'}
        </span>
      </div>

      {/* Quick Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-[12px]">
        <span className="text-[#596273] font-medium">Quick filter:</span>
        {[
          { key: 'all', label: 'All Staff' },
          { key: 'awaiting', label: 'Awaiting Documents' },
          { key: 'review', label: 'Under Review' },
          { key: 'correction', label: 'Correction Required' },
          { key: 'approved', label: 'Approved' },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => {
              setQuickFilter(f.key as any);
              setCurrentPage(1);
            }}
            className={`px-3 py-1 rounded-[6px] font-medium transition-colors ${
              quickFilter === f.key
                ? 'bg-[#111318] text-white'
                : 'bg-white border border-[#ECEEF3] text-[#4B5563] hover:bg-[#F9FAFB]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Directory Table Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search staff by name, council reg, ID, or email..."
          filters={[
            {
              key: 'role',
              label: 'Role / Category',
              options: [
                ...PROVIDER_TYPES.map((t) => ({ label: t.label, value: t.role })),
                { label: 'Operator (Operational)', value: 'Operator' },
              ],
            },
            {
              key: 'status',
              label: 'Account Status',
              options: [
                { label: 'Active', value: 'Active' },
                { label: 'Invited', value: 'Invited' },
                { label: 'Suspended', value: 'Suspended' },
              ],
            },
          ]}
          activeFilters={{ role: roleFilter, status: statusFilter }}
          onFilterChange={(k, v) => {
            if (k === 'role') setRoleFilter(v);
            if (k === 'status') setStatusFilter(v);
            setCurrentPage(1);
          }}
          onReset={() => {
            setSearchQuery('');
            setRoleFilter('all');
            setStatusFilter('all');
            setQuickFilter('all');
            setCurrentPage(1);
          }}
        >
          <ExportCsvButton fileName="staff" rows={filtered} columns={STAFF_COLUMNS} />
        </FilterBar>

        {isLoading ? (
          <TableLoadingSkeleton rows={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                  <th scope="col" className="pb-3 font-medium">Staff Member</th>
                  <th scope="col" className="pb-3 font-medium">Category / Role</th>
                  <th scope="col" className="pb-3 font-medium">Registration / Specialization</th>
                  <th scope="col" className="pb-3 font-medium">Verification Status</th>
                  <th scope="col" className="pb-3 font-medium">Documents</th>
                  <th scope="col" className="pb-3 font-medium">Link Status</th>
                  <th scope="col" className="pb-3 font-medium">Account</th>
                  <th scope="col" className="pb-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {paginated.map((member) => (
                  <tr
                    key={member.id}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                    onClick={() => navigate(`/admin/staff/${member.id}`)}
                  >
                    {/* Name + Avatar */}
                    <td className="py-3.5 pr-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-medium text-[12px] shrink-0 text-white ${
                            member.role === 'Doctor'
                              ? 'bg-[#1D4ED8]'
                              : member.role === 'Nurse'
                              ? 'bg-[#0D9488]'
                              : 'bg-[#4B5563]'
                          }`}
                        >
                          {member.name
                            .split(' ')
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join('')}
                        </div>
                        <div>
                          <div className="font-semibold text-[#111827]">{member.name}</div>
                          <div className="text-[11px] text-[#596273] font-mono">{member.employeeId} · {member.email}</div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 pr-3">
                      <div className="flex items-center gap-1.5 font-medium text-[#111827]">
                        {member.role === 'Doctor' && <Stethoscope className="w-3.5 h-3.5 text-[#2563EB]" />}
                        {member.role === 'Nurse' && <Stethoscope className="w-3.5 h-3.5 text-[#0F766E]" />}
                        {member.role === 'Operator' && <Headphones className="w-3.5 h-3.5 text-[#596273]" />}
                        <span>{member.role}</span>
                      </div>
                      <span className="text-[11px] text-[#596273]">
                        {member.role === 'Operator' ? 'Triage & Handover' : providerTypeByRole(member.role)?.label ?? 'Home Care'}
                      </span>
                    </td>

                    {/* Reg / Spec */}
                    <td className="py-3.5 pr-3 text-[12px]">
                      {member.registrationNumber ? (
                        <div>
                          <span className="font-mono text-[#111827] font-medium">{member.registrationNumber}</span>
                          <div className="text-[11px] text-[#596273] truncate max-w-[150px]">{member.specialty || '-'}</div>
                        </div>
                      ) : (
                        <div>
                          <span className="text-[#596273]">{member.shift || 'Shift not set'}</span>
                          <div className="text-[11px] text-[#667085]">Triage desk</div>
                        </div>
                      )}
                    </td>

                    {/* Verification Status */}
                    <td className="py-3.5 pr-3">
                      {getVerificationChip(member)}
                    </td>

                    {/* Documents accepted */}
                    <td className="py-3.5 pr-3 text-[12px]">
                      {member.role === 'Operator' ? (
                        <span className="text-[#667085]">—</span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[#111827] font-semibold">
                            {member.acceptedDocsCount ?? 0} / {member.totalDocsCount ?? 0}
                          </span>
                          <span className="text-[11px] text-[#596273]">accepted</span>
                        </div>
                      )}
                    </td>

                    {/* Link Status */}
                    <td className="py-3.5 pr-3">
                      {getLinkStatusChip(member)}
                    </td>

                    {/* Account Status */}
                    <td className="py-3.5 pr-3">
                      <StatusBadge kind="staff" value={member.status} />
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {member.role !== 'Operator' && (
                          <>
                            <button
                              onClick={(e) => handleCopyLink(member, e)}
                              className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-[6px] transition-colors"
                              title="Copy verification link"
                            >
                              <Copy className="w-3.5 h-3.5 stroke-[1.5]" />
                            </button>
                            <button
                              onClick={(e) => handleResendLink(member, e)}
                              className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-[6px] transition-colors"
                              title="Resend verification link"
                            >
                              <Send className="w-3.5 h-3.5 stroke-[1.5]" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/admin/staff/${member.id}`);
                          }}
                          className="px-2.5 py-1 text-[12px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[6px] hover:bg-[#F9FAFB] transition-colors"
                        >
                          View
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalPages={Math.ceil(totalRecords / pageSize)}
          pageSize={pageSize}
          totalRecords={totalRecords}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </div>
  );
};
