/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Building2, UserCheck, ShieldCheck, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { providerStore } from '../../data/providerStore';
import { verificationStore } from '../../data/verificationStore';
import { usePrototype } from '../../lib/prototypeContext';
import { ProviderType, OrganizationSubtype, ClinicianSpecialty } from '../../types/provider';
import { CredentialsCard } from '../../components/feedback/CredentialsCard';
import type { LoginCredentials } from '../../../shared/adminServer';

export const ProviderOnboardingPage: React.FC = () => {
  const { config, showToast } = usePrototype();
  const navigate = useNavigate();
  const [providerType, setProviderType] = useState<ProviderType>('organization');
  const [name, setName] = useState('');
  const [subtype, setSubtype] = useState<OrganizationSubtype>('Clinic');
  const [clinicianSpecialty, setClinicianSpecialty] = useState<ClinicianSpecialty>('Emergency Physician');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [serviceAreasInput, setServiceAreasInput] = useState('');
  const [commissionModel, setCommissionModel] = useState<'10_90_home_service' | 'rehabilitation_zero_commission'>('10_90_home_service');
  const [successMsg, setSuccessMsg] = useState(false);
  const [createLogin, setCreateLogin] = useState(true);
  const [credentials, setCredentials] = useState<LoginCredentials | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !phone) return;

    const areas = serviceAreasInput.split(',').map((s) => s.trim()).filter(Boolean);

    setSaveError(null);
    let saved: Awaited<ReturnType<typeof providerStore.addProvider>>;
    try {
      saved = await providerStore.addProvider({
      name,
      type: providerType,
      subtype: providerType === 'organization' ? subtype : undefined,
      clinicianSpecialty: providerType === 'independent_clinician' ? clinicianSpecialty : undefined,
      email,
      phone,
      address,
      serviceAreas: areas,
      status: 'EVIDENCE_PENDING',
      isPublished: false,
      evidenceList: [
        {
          id: `EV-${Date.now()}`,
          type: providerType === 'organization' ? 'Clinical Establishment Licence' : 'Medical Council Registration',
          title: 'Initial Onboarding Submission Document',
          status: 'Pending',
          uploadedAt: new Date().toISOString().split('T')[0],
        },
      ],
      commissionModel: providerType === 'organization' && subtype === 'Rehabilitation Centre' ? 'rehabilitation_zero_commission' : commissionModel,
    }, createLogin);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'The provider could not be saved.');
      return;
    }

    // Open the verification file and e-mail the upload link to the provider's contact address.
    if (email) {
      const { sent } = await verificationStore.registerProviderApplication({
        providerId: saved.uuid, name, email, registeredBy: config.signedInAdmin,
      });
      showToast(
        sent?.emailed
          ? { type: 'success', title: 'Upload link e-mailed', message: `The document upload link was e-mailed to ${sent.to}.` }
          : { type: 'warning', title: 'Upload link not e-mailed',
              message: sent?.error ?? 'E-mail is switched off on the server (AF_EMAIL_BACKEND). Open Admin > Verification to copy the link.' },
      );
    }

    setSuccessMsg(true);
    if (saved.credentials) {
      setCredentials(saved.credentials); // stay here so the admin can copy the one-time password
      return;
    }
    setTimeout(() => {
      navigate('/admin/providers');
    }, 1200);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to="/admin/providers"
          className="p-2 bg-white border border-[#D9DDE5] rounded-[8px] text-[#374151] hover:bg-[#F9FAFB]"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-[20px] font-bold text-[#111827]">Onboard New Care Provider</h1>
          <p className="text-[13px] text-[#596273]">Register provider organization or independent clinician for credential review.</p>
        </div>
      </div>

      {successMsg && !saveError && (
        <div className="p-4 bg-[#DDF3E4] border border-[#A7F3D0] text-[#166534] rounded-[10px] text-[13px] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>
            Provider successfully registered in Evidence Pending status.
            {credentials ? ' Copy the Provider app sign-in below.' : ' Redirecting to directory...'}
          </span>
        </div>
      )}

      {credentials && (
        <div className="space-y-3">
          <CredentialsCard credentials={credentials} title="Provider app sign-in" personName={name} />
          <button type="button" onClick={() => navigate('/admin/providers')}
            className="px-4 py-2 rounded-[8px] bg-[#1565F0] text-white text-[13px] font-semibold">Go to provider directory</button>
        </div>
      )}

      {saveError && (
        <div role="alert" className="p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] rounded-[10px] text-[13px]">{saveError}</div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
        {/* Type Selector */}
        <div>
          <label className="block text-[13px] font-semibold text-[#374151] mb-2">Provider Classification</label>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setProviderType('organization')}
              className={`p-4 rounded-[10px] border text-left transition-all ${
                providerType === 'organization'
                  ? 'border-[#1565F0] bg-[#EFF6FF] text-[#1257D6]'
                  : 'border-[#ECEEF3] bg-[#F9FAFB] text-[#374151]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                <Building2 className="w-4 h-4" />
                <span>Provider Organization</span>
              </div>
              <p className="text-[12px] text-[#596273] mt-1">Clinics, Rehabilitation Centres, Diagnostic facilities</p>
            </button>

            <button
              type="button"
              onClick={() => setProviderType('independent_clinician')}
              className={`p-4 rounded-[10px] border text-left transition-all ${
                providerType === 'independent_clinician'
                  ? 'border-[#1565F0] bg-[#EFF6FF] text-[#1257D6]'
                  : 'border-[#ECEEF3] bg-[#F9FAFB] text-[#374151]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                <UserCheck className="w-4 h-4" />
                <span>Independent Clinician</span>
              </div>
              <p className="text-[12px] text-[#596273] mt-1">Doctors, Specialist Nurses, Physiotherapists</p>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-semibold text-[#374151] mb-1">
              {providerType === 'organization' ? 'Organization / Facility Name' : 'Clinician Full Name'}
            </label>
            <input
              type="text"
              required
              placeholder={providerType === 'organization' ? 'e.g. Apex Health Clinic' : 'e.g. Dr. Ramesh Kumar'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
            />
          </div>

          {providerType === 'organization' ? (
            <div>
              <label className="block text-[12px] font-semibold text-[#374151] mb-1">Organization Subtype</label>
              <select
                aria-label="Organization Subtype"
                value={subtype}
                onChange={(e) => setSubtype(e.target.value as OrganizationSubtype)}
                className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none"
              >
                <option value="Clinic">Clinic</option>
                <option value="Rehabilitation Centre">Rehabilitation Centre (0% Commission)</option>
                <option value="Diagnostic / Specialized Care">Diagnostic / Specialized Care</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[12px] font-semibold text-[#374151] mb-1">Clinical Specialty</label>
              <select
                aria-label="Clinical Specialty"
                value={clinicianSpecialty}
                onChange={(e) => setClinicianSpecialty(e.target.value as ClinicianSpecialty)}
                className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none"
              >
                <option value="Emergency Physician">Emergency Physician</option>
                <option value="Critical Care Specialist">Critical Care Specialist</option>
                <option value="General Practitioner">General Practitioner</option>
                <option value="Paramedic">Paramedic</option>
                <option value="Physiotherapist">Physiotherapist</option>
                <option value="Specialist Nurse">Specialist Nurse</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12px] font-semibold text-[#374151] mb-1">Email Address</label>
            <input
              type="email"
              required
              placeholder="contact@provider.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
            />
            <label className="mt-2 flex items-center gap-2 text-[12px] text-[#374151]">
              <input type="checkbox" checked={createLogin} onChange={(e) => setCreateLogin(e.target.checked)} />
              Create a Provider app sign-in for this email (one-time password shown after saving)
            </label>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-[#374151] mb-1">Phone Number</label>
            <input
              type="text"
              required
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-[#374151] mb-1">Street Address / Facility Location</label>
          <input
            type="text"
            required
            placeholder="e.g. 4th Cross Road, Indiranagar, Bangalore"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
          />
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-[#374151] mb-1">Service Areas (Comma separated)</label>
          <input
            aria-label="Service Areas (Comma separated)"
            type="text"
            required
            value={serviceAreasInput}
            onChange={(e) => setServiceAreasInput(e.target.value)}
            className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
          />
        </div>

        <div className="pt-4 border-t border-[#ECEEF3] flex items-center justify-end gap-3">
          <Link
            to="/admin/providers"
            className="px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="px-5 py-2 bg-[#1565F0] hover:bg-[#1351D0] text-white rounded-[8px] text-[13px] font-medium shadow-sm transition-colors"
          >
            Register &amp; Request Evidence
          </button>
        </div>
      </form>
    </div>
  );
};
