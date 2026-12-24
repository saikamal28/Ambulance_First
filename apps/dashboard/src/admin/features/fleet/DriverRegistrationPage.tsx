// ADM-S47: Register Driver (2 Steps: Basics -> Send Verification Link)
import React, { useState } from 'react';
import { displayId } from '../../../shared/displayId';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Send,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  FileCheck,
} from 'lucide-react';
import { verificationStore } from '../../data/verificationStore';
import { usePrototype } from '../../lib/prototypeContext';
import { DRIVER_DOCUMENT_REQUIREMENTS } from '../../data/requirements';
import { CredentialsCard } from '../../components/feedback/CredentialsCard';
import type { LoginCredentials } from '../../../shared/adminServer';

export const DriverRegistrationPage: React.FC = () => {
  const navigate = useNavigate();
  const { config, showToast } = usePrototype();

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState<'Employee' | 'Contractor' | 'Other'>('Employee');
  const [location, setLocation] = useState('');
  const [assignedVehicleId, setAssignedVehicleId] = useState('');
  const [channel, setChannel] = useState<'WhatsApp' | 'SMS' | 'Email'>('WhatsApp');
  const [expiryDays, setExpiryDays] = useState(7);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  // Result state
  const [createdResult, setCreatedResult] = useState<{
    driverId: string;
    applicationId: string;
    token: string;
    credentials?: LoginCredentials;
  } | null>(null);

  const handleMobileChange = (val: string) => {
    setMobile(val);
    // Duplicate check against the drivers already in the database
    const digits = val.replace(/\D/g, '').slice(-10);
    const dup = digits.length === 10
      ? verificationStore.getDrivers().find((d) => (d.mobile ?? '').replace(/\D/g, '').endsWith(digits))
      : undefined;
    setDuplicateWarning(dup ? `A driver with this mobile number already exists (${dup.name}).` : null);
  };

  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !mobile.trim() || !email.trim()) {
      showToast({
        type: 'warning',
        title: 'Fields Missing',
        message: 'Name, mobile and a sign-in email are required. The driver signs in to the Driver app with that email.',
      });
      return;
    }
    setStep(2);
  };

  const handleSendLink = async () => {
    let res: Awaited<ReturnType<typeof verificationStore.addDriver>>;
    try {
      res = await verificationStore.addDriver({
        name,
        mobile,
        email: email.trim(),
        employmentRelationship: relationship,
        preferredLocation: location,
        assignedVehicleId: assignedVehicleId || undefined,
        registeredBy: config.signedInAdmin,
      });
    } catch (err) {
      showToast({ type: 'error', title: 'Registration failed', message: err instanceof Error ? err.message : 'Please retry.' });
      return;
    }

    setCreatedResult({
      driverId: res.driver.id,
      applicationId: res.application.id,
      token: res.application.link.token,
      credentials: res.credentials,
    });

    showToast({
      type: 'success',
      title: 'Driver registered',
      message: res.credentials
        ? `Created ${displayId(res.driver.id, res.driver.name)} with a Driver app login for ${res.credentials.email}. Copy the one-time password below.`
        : `Created ${displayId(res.driver.id, res.driver.name)}. Share the verification link via ${channel}.`,
    });
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to="/admin/fleet?tab=drivers"
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Register Commercial Driver</h1>
          <p className="text-[13px] text-[#596273]">
            Admin registers basic contact information; credentials and driving licences are submitted via secure link.
          </p>
        </div>
      </div>

      {createdResult ? (
        /* Result Screen */
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#DDF3E4] text-[#166534] flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#111827]">Driver Registered &amp; Link Generated</h2>
              <p className="text-[12px] text-[#596273]">
                Driver ID: <strong className="font-mono text-[#111827]">{displayId(createdResult.driverId, 'assigned')}</strong> · Application: <strong className="font-mono text-[#111827]">{createdResult.applicationId}</strong>
              </p>
            </div>
          </div>

          {createdResult.credentials && (
            <CredentialsCard credentials={createdResult.credentials} title="Driver app sign-in" personName={name} />
          )}

          <div className="p-4 bg-[#F8FAFC] rounded-[10px] border border-[#ECEEF3] space-y-2 text-[12px]">
            <div className="flex justify-between">
              <span className="text-[#596273]">Recipient Contact:</span>
              <span className="font-mono text-[#111827]">{mobile}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#596273]">Dispatch Channel:</span>
              <span className="text-[#111827] font-medium">{channel} (send it yourself)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#596273]">Link Status:</span>
              <span className="text-[#166534] font-semibold">Ready to share</span>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEEF3]">
            <Link
              to={`/admin/fleet/drivers/${createdResult.driverId}`}
              className="px-4 py-2 bg-white border border-[#D9DDE5] hover:bg-[#F9FAFB] text-[#111827] text-[13px] font-medium rounded-[8px]"
            >
              View Driver Detail
            </Link>

            <Link
              to={`/verify/${createdResult.token}/overview`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px]"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Preview Portal as {name}</span>
            </Link>
          </div>
        </div>
      ) : (
        /* 2-Step Form */
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
          {/* Step Indicator */}
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3] text-[12px]">
            <span className="font-semibold text-[#111827]">
              Step {step} of 2: {step === 1 ? 'Driver Basic Details' : 'Send Verification Invitation'}
            </span>
            <span className="text-[#596273]">No physical documents entered here</span>
          </div>

          {duplicateWarning && (
            <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-[8px] flex items-start gap-2 text-[12px] text-[#B45309]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span>{duplicateWarning}</span>
                <Link to="/admin/fleet/drivers/DRV-00101" className="block text-[#1257D6] underline font-semibold">
                  Link existing profile instead of creating duplicate →
                </Link>
              </div>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleProceedToStep2} className="space-y-4 text-[13px]">
              <div>
                <label className="block font-medium text-[#111827] mb-1">
                  Driver Full Legal Name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Gowda"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Mobile Phone (Used for OTP) <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98450 12345"
                    value={mobile}
                    onChange={(e) => handleMobileChange(e.target.value)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Sign-in Email <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="driver@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827]"
                  />
                  <p className="mt-1 text-[11px] text-[#596273]">The driver signs in to the Driver app with this email.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Employment Relationship
                  </label>
                  <select
                    aria-label="Employment Relationship"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value as any)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827]"
                  >
                    <option value="Employee">Direct Employee</option>
                    <option value="Contractor">Contract / Agency Staff</option>
                    <option value="Other">Partner / Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Preferred Hub / Depot
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Banjara Hills, Hyderabad"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#ECEEF3] flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-semibold rounded-[8px]"
                >
                  Continue to Link Dispatch
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 text-[13px]">
              <div className="p-4 bg-[#F8FAFC] rounded-[10px] border border-[#ECEEF3] space-y-2">
                <h3 className="font-semibold text-[#111827] text-[14px]">
                  Checklist of Documents Requested via Portal
                </h3>
                <div className="divide-y divide-[#ECEEF3] text-[12px]">
                  {DRIVER_DOCUMENT_REQUIREMENTS.map((req) => (
                    <div key={req.key} className="py-1.5 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                      <span className="text-[#374151]">{req.label}</span>
                      <span className="text-[11px] text-[#596273]">{req.rule}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Channel you will use to send the link
                  </label>
                  <select
                    aria-label="Channel you will use to send the link"
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as any)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white"
                  >
                    <option value="WhatsApp">WhatsApp Message</option>
                    <option value="SMS">SMS Text Message</option>
                    <option value="Email">Email Invitation</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Link Expiry Window
                  </label>
                  <select
                    aria-label="Link Expiry Window"
                    value={expiryDays}
                    onChange={(e) => setExpiryDays(Number(e.target.value))}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] bg-white"
                  >
                    <option value={3}>3 Days</option>
                    <option value={7}>7 Days (Standard)</option>
                    <option value={14}>14 Days</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-[#EEF4FF] border border-[#BFDBFE] rounded-[8px] text-[12px] text-[#1D4ED8]">
                <strong>Governance Rule:</strong> The driver will receive an encrypted verification link to upload their licence, medical fitness, training records, and sign regulatory safety declarations.
              </div>

              <div className="pt-3 border-t border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB] rounded-[8px]"
                >
                  Back to Details
                </button>

                <button
                  type="button"
                  onClick={handleSendLink}
                  className="px-5 py-2.5 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-semibold rounded-[8px] inline-flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>Send Verification Link</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
