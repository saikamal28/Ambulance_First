import { saved } from '../../lib/attempt';
import React, { useState, useEffect } from 'react';
import { isProfessionalRole, providerTypeByRole } from '../../data/providerTypes';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  CheckCircle,
  Clock,
  AlertCircle,
  FileCheck,
  Stethoscope,
  Headphones,
  ExternalLink,
  RotateCw,
  Copy,
  Send,
  Calendar,
} from 'lucide-react';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { LoadingSkeleton } from '../../components/feedback/LoadingState';
import { usePrototype } from '../../lib/prototypeContext';
import { verificationStore, reverificationMessage } from '../../data/verificationStore';
import { StaffMember, VerificationApplication } from '../../types';
import { LinkCard } from '../../components/verification/LinkCard';
import { useLiveVersion } from '../../../shared/useLiveRefresh';
import { SignInPanel } from '../../components/feedback/CredentialsCard';
import { adminWrite, resetCredentials, type ApiProfessional } from '../../../shared/adminServer';

export const StaffDetailPage: React.FC = () => {
  const { staffId } = useParams<{ staffId: string }>();
  const navigate = useNavigate();
  const { config, showToast } = usePrototype();

  const [member, setMember] = useState<StaffMember | null>(null);
  const [application, setApplication] = useState<VerificationApplication | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'verification' | 'audit'>('overview');
  const [isClinicalLead, setIsClinicalLead] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const live = useLiveVersion();
  const reload = () => {
    if (!staffId) return;
    const found = verificationStore.getStaff().find((s) => s.id === staffId) ?? null;
    setMember(found);
    setApplication(found?.applicationId ? verificationStore.getApplication(found.applicationId) : null);
    setIsClinicalLead(found?.isClinicalOversightLead ?? false);
    setIsLoading(false);
  };
  useEffect(reload, [staffId, live]);

  if (isLoading) {
    return <LoadingSkeleton lines={4} />;
  }

  if (!member) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3]">
        <h3 className="text-[16px] font-semibold text-[#111827]">Staff profile not found</h3>
        <Link
          to="/admin/staff"
          className="mt-4 inline-flex items-center px-4 py-2 text-[13px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          Return to Staff Directory
        </Link>
      </div>
    );
  }

  const isClinical = isProfessionalRole(member.role);

  const handleRequestReverification = async () => {
    const out = await verificationStore.requestReverification('Staff', member.id, config.signedInAdmin);
    showToast(reverificationMessage(out, member.name));
    reload();
  };

  const getVerificationChip = () => {
    if (!isClinical) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#F3F4F6] text-[#4B5563]">
          Account Only
        </span>
      );
    }
    const st = member.verificationStatus || 'AWAITING_DOCUMENTS';
    if (st === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#DDF3E4] text-[#166534]">
          <CheckCircle className="w-3.5 h-3.5" />
          Credentials Approved
        </span>
      );
    }
    if (st === 'UNDER_REVIEW') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#E9EFFC] text-[#1D4ED8]">
          <Clock className="w-3.5 h-3.5" />
          Under Review
        </span>
      );
    }
    if (st === 'CORRECTION_REQUIRED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#FDE3E3] text-[#B91C1C]">
          <AlertCircle className="w-3.5 h-3.5" />
          Correction Required
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#FFF1DC] text-[#B45309]">
        <Clock className="w-3.5 h-3.5" />
        Awaiting Documents
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/staff"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-full text-white flex items-center justify-center font-semibold text-[15px] ${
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
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-[20px] font-semibold text-[#111827]">{member.name}</h1>
                <StatusBadge kind="staff" value={member.status} />
                {getVerificationChip()}
              </div>
              <p className="text-[12px] text-[#596273] mt-0.5">
                Role: <span className="font-medium text-[#111827]">{member.role}</span> · ID:{' '}
                <span className="font-mono">{member.employeeId}</span> · {member.email}
              </p>
            </div>
          </div>
        </div>

        {/* Action button */}
        <div className="flex items-center gap-2">
          {isClinical && application && (
            <Link
              to={`/admin/verification/${application.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px] transition-colors shadow-xs"
            >
              <Shield className="w-4 h-4 stroke-[1.5]" />
              <span>Open in Review Workspace</span>
            </Link>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#ECEEF3] text-[13px]">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-2.5 px-1 font-medium transition-colors border-b-2 ${
            activeTab === 'overview'
              ? 'border-[#111318] text-[#111827]'
              : 'border-transparent text-[#596273] hover:text-[#111827]'
          }`}
        >
          Overview &amp; Profile
        </button>

        {isClinical && (
          <button
            onClick={() => setActiveTab('verification')}
            className={`pb-2.5 px-1 font-medium transition-colors border-b-2 flex items-center gap-1.5 ${
              activeTab === 'verification'
                ? 'border-[#111318] text-[#111827]'
                : 'border-transparent text-[#596273] hover:text-[#111827]'
            }`}
          >
            <span>Verification &amp; Credentials</span>
            {application && (
              <span className="font-mono text-[11px] px-1.5 py-0.2 bg-[#F1F5FD] text-[#1D4ED8] rounded">
                {application.documents.filter((d) => d.status === 'Accepted' || (d.status as any) === 'ACCEPTED').length}/{application.documents.length}
              </span>
            )}
          </button>
        )}

        <button
          onClick={() => setActiveTab('audit')}
          className={`pb-2.5 px-1 font-medium transition-colors border-b-2 ${
            activeTab === 'audit'
              ? 'border-[#111318] text-[#111827]'
              : 'border-transparent text-[#596273] hover:text-[#111827]'
          }`}
        >
          Audit History
        </button>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <SignInPanel
              personName={member.name}
              where={isClinical ? 'Provider app' : 'Staff dashboard'}
              email={member.userId ? member.email : undefined}
              userId={member.userId}
              accountStatus={member.status}
              onReset={resetCredentials}
              onCreate={isClinical
                ? async (email) =>
                    (await adminWrite<ApiProfessional>('PUT', `/api/v1/admin/professionals/${encodeURIComponent(member.id)}`, { email })).credentials
                : undefined}
            />

            {/* Identity card */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <h2 className="text-[15px] font-semibold text-[#111827] mb-4">
                Identity &amp; Account Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                <div>
                  <span className="text-[#596273] text-[12px] block">Full Legal Name:</span>
                  <span className="font-medium text-[#111827]">{member.name}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Work Email:</span>
                  <span className="font-medium text-[#111827]">{member.email}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Contact Phone:</span>
                  <span className="font-medium text-[#111827]">{member.phone}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Employee Identifier:</span>
                  <span className="font-mono font-medium text-[#111827]">{member.employeeId}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Onboarding Date:</span>
                  <span className="text-[#111827]">{member.joinedDate || '-'}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">System Role Tier:</span>
                  <span className="font-medium text-[#111827]">
                    {isClinical ? 'Clinical Provider' : 'Operational Staff'}
                  </span>
                </div>
              </div>
            </div>

            {/* Qualifications Card */}
            {isClinical ? (
              <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
                <h2 className="text-[15px] font-semibold text-[#111827] mb-4">
                  {providerTypeByRole(member.role)?.label ?? member.role} credentials and visit fare
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                  <div>
                    <span className="text-[#596273] text-[12px] block">
                      {providerTypeByRole(member.role)?.registrationLabel ?? 'Registration no.'}
                    </span>
                    <span className="font-mono font-semibold text-[#111827]">
                      {member.registrationNumber || 'Not recorded'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#596273] text-[12px] block">Specialty / focus:</span>
                    <span className="font-medium text-[#111827]">{member.specialty || 'Not recorded'}</span>
                  </div>
                  <div>
                    <span className="text-[#596273] text-[12px] block">Licensing body:</span>
                    <span className="text-[#111827]">{member.registrationAuthority || 'Not recorded'}</span>
                  </div>
                  <div>
                    <span className="text-[#596273] text-[12px] block">Estimated visit fare:</span>
                    <span className="font-medium text-[#111827]">
                      {member.firstHourRupees != null
                        ? `₹${member.firstHourRupees} first hour · ₹${member.extraHourRupees ?? Math.round(member.firstHourRupees / 20) * 10} each extra hour`
                        : 'Not set yet (asked on the upload page)'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
                <h2 className="text-[15px] font-semibold text-[#111827] mb-4">
                  Operator Responsibilities &amp; Shift
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                  <div>
                    <span className="text-[#596273] text-[12px] block">Assigned Operational Shift:</span>
                    <span className="font-medium text-[#111827]">{member.shift || 'Not recorded'}</span>
                  </div>
                  <div>
                    <span className="text-[#596273] text-[12px] block">Triage Desk:</span>
                    <span className="text-[#111827]">Central Dispatch &amp; Quotations Desk</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-[#596273] text-[12px] block">Role Scope:</span>
                    <span className="text-[#4B5563]">
                      Handles booking verification, handover, quotations, and customer communication.
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: 1/3 */}
          <div className="space-y-6">
            {isClinical && (
              <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
                <h3 className="text-[15px] font-semibold text-[#111827]">
                  Clinical Governance Role
                </h3>
                <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 p-3 rounded-[8px] bg-[#F8FAFC] border border-[#ECEEF3]">
                  <div>
                    <div className="font-medium text-[13px] text-[#111827]">Clinical Oversight Lead</div>
                    <div className="text-[11px] text-[#596273]">Designated authority for ALS protocols</div>
                  </div>
                  <input
                    aria-label="Clinical oversight lead"
                    type="checkbox"
                    checked={isClinicalLead}
                    onChange={async () => {
                      await saved(showToast, verificationStore.toggleClinicalOversightLead(member.id, config.signedInAdmin));
                      reload();
                    }}
                    className="w-4 h-4 rounded text-[#2563EB] focus:ring-0"
                  />
                </div>

                <button
                  onClick={handleRequestReverification}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-[12px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB] transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Request Re-verification</span>
                </button>
              </div>
            )}

            {/* Quick summary card */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs text-[12px] space-y-2">
              <h3 className="text-[14px] font-semibold text-[#111827] mb-2">Account State</h3>
              <div className="flex justify-between">
                <span className="text-[#596273]">Status:</span>
                <span className="font-semibold text-[#111827]">{member.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#596273]">Verification Application:</span>
                <span className="font-mono text-[#2563EB]">{member.applicationId || 'N/A'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Verification (Clinical only) */}
      {activeTab === 'verification' && isClinical && (
        <div className="space-y-6">
          {/* Link management card */}
          {application && (
            <LinkCard link={application.link} applicationId={application.id} />
          )}

          {/* Document review table */}
          {application ? (
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
                <div>
                  <h3 className="text-[15px] font-semibold text-[#111827]">
                    Submitted Document Checklist ({application.documents.length} Requirements)
                  </h3>
                  <p className="text-[12px] text-[#596273]">
                    Applicability and authenticity confirmed via Compliance Review Workspace.
                  </p>
                </div>

                <Link
                  to={`/admin/verification/${application.id}`}
                  className="px-3 py-1.5 text-[12px] font-medium text-white bg-[#111318] hover:bg-[#23242B] rounded-[8px]"
                >
                  Review in Workspace →
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[#ECEEF3] text-[#596273] font-medium">
                      <th className="pb-2">Requirement</th>
                      <th className="pb-2">Status</th>
                      <th className="pb-2">Versions</th>
                      <th className="pb-2">Expiry</th>
                      <th className="pb-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEF3]">
                    {application.documents.map((doc) => {
                      const latestVersion = doc.versions[doc.versions.length - 1];
                      const isAccepted = doc.status === 'Accepted' || (doc.status as any) === 'ACCEPTED';
                      const isCorrection = doc.status === 'Correction required' || (doc.status as any) === 'CORRECTION_REQUESTED';
                      const isUploaded = doc.status === 'Uploaded (pending review)' || (doc.status as any) === 'UPLOADED';

                      return (
                        <tr key={doc.requirementKey || doc.id} className="hover:bg-[#F9FAFB]">
                          <td className="py-2.5 font-medium text-[#111827]">
                            {doc.label || doc.title || doc.requirementKey}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-[4px] font-medium text-[11px] ${
                                isAccepted
                                  ? 'bg-[#DDF3E4] text-[#166534]'
                                  : isCorrection
                                  ? 'bg-[#FDE3E3] text-[#B91C1C]'
                                  : isUploaded
                                  ? 'bg-[#E9EFFC] text-[#1D4ED8]'
                                  : 'bg-[#FFF1DC] text-[#B45309]'
                              }`}
                            >
                              {doc.status}
                            </span>
                          </td>
                          <td className="py-2.5 text-[#596273]">
                            v{doc.versions.length}
                          </td>
                          <td className="py-2.5 text-[#596273]">
                            {latestVersion?.expiryDate || doc.expiryDate || 'N/A'}
                          </td>
                        <td className="py-2.5 text-right">
                          <Link
                            to={`/admin/verification/${application.id}`}
                            className="text-[#1257D6] hover:underline font-medium"
                          >
                            Inspect
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-[14px] p-6 text-center text-[#596273] border border-[#ECEEF3]">
              No active verification application linked.
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Audit History */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
          <h3 className="text-[15px] font-semibold text-[#111827]">Operational Lifecycle History</h3>
          <div className="divide-y divide-[#ECEEF3] text-[13px]">
            {(member.applicationId ? verificationStore.getApplication(member.applicationId)?.history ?? [] : []).map((h) => (
              <div key={h.id} className="py-3 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <div>
                  <div className="font-semibold text-[#111827]">{h.action}</div>
                  <div className="text-[11px] text-[#596273]">
                    By {h.actor}
                    {h.reason ? ` · ${h.reason}` : ''}
                  </div>
                </div>
                <span className="text-[12px] text-[#667085]">{h.timestamp}</span>
              </div>
            ))}
            <div className="py-3 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
              <div>
                <div className="font-semibold text-[#111827]">Account registered</div>
              </div>
              <span className="text-[12px] text-[#667085]">{member.joinedDate || '-'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
