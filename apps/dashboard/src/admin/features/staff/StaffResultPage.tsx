import React from 'react';
import { isProfessionalRole } from '../../data/providerTypes';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ArrowRight,
  Copy,
  ExternalLink,
  Shield,
  Smartphone,
  Stethoscope,
  Headphones,
} from 'lucide-react';
import { StaffMember, VerificationApplication, VerificationLink } from '../../types';
import { usePrototype } from '../../lib/prototypeContext';
import { LinkCard } from '../../components/verification/LinkCard';
import { CredentialsCard } from '../../components/feedback/CredentialsCard';
import type { LoginCredentials } from '../../../shared/adminServer';

export const StaffResultPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = usePrototype();

  const staff: StaffMember | undefined = location.state?.staffMember;
  const credentials: LoginCredentials | undefined = location.state?.credentials;

  const application: VerificationApplication | undefined = location.state?.application;
  const link: VerificationLink | undefined = location.state?.link;
  const isClinical = location.state?.isClinical ?? isProfessionalRole(staff?.role);

  const token = application?.linkToken || application?.link?.token || link?.token || '';
  const portalUrl = `${window.location.origin}/verify/${token}`;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText?.(portalUrl);
    showToast({
      type: 'info',
      title: 'Link Copied',
      message: 'Secure link copied to clipboard.',
    });
  };

  if (!staff) {
    return (
      <div className="max-w-2xl mx-auto py-10 text-center text-[13px] text-[#596273]">
        Nothing to show. Register a staff member first.
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-6 space-y-6">
      {/* Confirmation Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-7 shadow-xs text-center space-y-4">
        <div className="w-14 h-14 rounded-full bg-[#DDF3E4] text-[#166534] flex items-center justify-center mx-auto border border-[#BBF7D0]">
          <CheckCircle2 className="w-8 h-8 stroke-[1.5]" />
        </div>

        <div>
          <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider">
            {isClinical ? 'VERIFICATION APPLICATION OPENED' : 'OPERATOR ACCOUNT PROVISIONED'}
          </span>
          <h1 className="text-[20px] font-semibold text-[#111827] mt-1">
            {isClinical ? `${staff.role} Verification Link Generated` : 'Operator Profile Created'}
          </h1>
          <p className="text-[13px] text-[#596273] max-w-md mx-auto mt-1">
            {isClinical
              ? `A verification link was created for ${staff.name}. Copy it below and send it to them.`
              : `Account created for ${staff.email}. They sign in to the staff dashboard with the details below.`}
          </p>
        </div>

        {credentials && (
          <div className="max-w-md mx-auto text-left">
            <CredentialsCard credentials={credentials}
              title={isClinical ? 'Provider app sign-in' : 'Staff dashboard sign-in'} personName={staff.name} />
          </div>
        )}

        {/* Summary card */}
        <div className="p-4 bg-[#F8FAFC] rounded-[10px] border border-[#ECEEF3] text-left text-[13px] space-y-2 max-w-md mx-auto">
          <div className="flex justify-between">
            <span className="text-[#596273]">Staff Member:</span>
            <span className="font-semibold text-[#111827]">{staff.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#596273]">Role:</span>
            <span className="font-medium text-[#111827] flex items-center gap-1.5">
              {staff.role === 'Doctor' && <Stethoscope className="w-3.5 h-3.5 text-[#2563EB]" />}
              {staff.role === 'Nurse' && <Stethoscope className="w-3.5 h-3.5 text-[#0F766E]" />}
              {staff.role === 'Operator' && <Headphones className="w-3.5 h-3.5 text-[#596273]" />}
              {staff.role}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#596273]">Employee ID:</span>
            <span className="font-mono text-[#111827]">{staff.employeeId}</span>
          </div>
          {isClinical && application && (
            <div className="flex justify-between">
              <span className="text-[#596273]">Application ID:</span>
              <span className="font-mono font-semibold text-[#2563EB]">{application.id}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#596273]">Status:</span>
            <span className="font-medium text-[#B45309] bg-[#FFF1DC] px-2 py-0.5 rounded-[4px] text-[11px]">
              {isClinical ? 'Awaiting Documents' : 'Invited'}
            </span>
          </div>
        </div>

        {/* If clinical, show the active LinkCard component */}
        {isClinical && link && application && (
          <div className="text-left max-w-md mx-auto pt-2">
            <LinkCard link={link} applicationId={application.id} />
          </div>
        )}

        <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
          {isClinical ? (
            <>
              <button
                onClick={() => window.open(portalUrl, '_blank')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#111318] hover:bg-[#23242B] rounded-[8px]"
              >
                <Smartphone className="w-4 h-4 stroke-[1.5]" />
                <span>Open Verification Portal as Recipient</span>
                <ExternalLink className="w-3 h-3 ml-1" />
              </button>
              <Link
                to={application ? `/admin/verification/${application.id}` : '/admin/verification'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
              >
                <Shield className="w-4 h-4 stroke-[1.5]" />
                <span>Open Review Workspace</span>
              </Link>
            </>
          ) : (
            <button
              onClick={handleCopyLink}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
            >
              <Copy className="w-4 h-4 stroke-[1.5]" />
              <span>Copy Invitation Link</span>
            </button>
          )}

          <Link
            to="/admin/staff"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[13px] font-medium text-[#596273] hover:text-[#111827]"
          >
            <span>Return to Staff Directory</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
