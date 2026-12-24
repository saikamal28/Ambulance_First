/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { displayId } from '../../../shared/displayId';
import { useLocation, useParams, Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  UserCheck,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileText,
  Lock,
  Globe,
  SlidersHorizontal,
  Save,
  Check,
  X,
} from 'lucide-react';
import { providerStore } from '../../data/providerStore';
import { ProviderProfile, ProviderStatus } from '../../types/provider';

export const ProviderDetailPage: React.FC = () => {
  const { providerId } = useParams<{ providerId: string }>();
  const navigate = useNavigate();
  const [provider, setProvider] = useState<ProviderProfile | undefined>(
    providerStore.getProviderById(providerId || '')
  );
  const { pathname } = useLocation();
  const [activeTab, setActiveTab] = useState<'profile' | 'evidence' | 'listing' | 'team'>(
    (['evidence', 'listing', 'team'] as const).find((tab) => pathname.endsWith(`/${tab}`)) ?? 'profile'
  );
  const [notesInput, setNotesInput] = useState(provider?.verificationNotes || '');
  const [nameInput, setNameInput] = useState(provider?.name || '');
  const [addressInput, setAddressInput] = useState(provider?.address || '');
  const [areasInput, setAreasInput] = useState(provider?.serviceAreas.join(', ') || '');
  const [successToast, setSuccessToast] = useState('');
  const [errorText, setErrorText] = useState('');

  const shown = useRef(provider);
  useEffect(() => {
    return providerStore.subscribe(() => {
      const p = providerStore.getProviderById(providerId || '');
      const before = shown.current;
      shown.current = p;
      setProvider(p);
      if (!p) return;
      // Only fields whose saved value changed are refilled: a booking update must not wipe what is being typed.
      if (before?.verificationNotes !== p.verificationNotes) setNotesInput(p.verificationNotes || '');
      if (before?.name !== p.name) setNameInput(p.name);
      if (before?.address !== p.address) setAddressInput(p.address);
      if (before?.serviceAreas.join() !== p.serviceAreas.join()) setAreasInput(p.serviceAreas.join(', '));
    });
  }, [providerId]);

  if (!provider) {
    return (
      <div className="text-center py-16 space-y-4">
        <h2 className="text-[18px] font-bold text-[#111827]">Provider Not Found</h2>
        <p className="text-[13px] text-[#596273]">The requested care provider record could not be located.</p>
        <Link to="/admin/providers" className="inline-block px-4 py-2 bg-[#1565F0] text-white rounded-[8px] text-[13px]">
          Return to Directory
        </Link>
      </div>
    );
  }

  // Says "saved" only once the server has accepted the change.
  const report = async (work: Promise<unknown>, done: string) => {
    setErrorText('');
    try {
      await work;
      setSuccessToast(done);
      setTimeout(() => setSuccessToast(''), 3000);
    } catch (e) {
      setSuccessToast('');
      setErrorText(e instanceof Error ? e.message : 'The change could not be saved.');
    }
  };

  const handleStatusChange = (status: ProviderStatus, isPublished: boolean) =>
    report(
      providerStore.updateProviderStatus(provider.id, status, isPublished, notesInput),
      `Provider status updated to ${status.replace(/_/g, ' ').toLowerCase()} (published: ${isPublished ? 'yes' : 'no'})`
    );

  const handleEvidenceAction = (evId: string, status: 'Accepted' | 'Rejected' | 'Correction Required') =>
    report(providerStore.updateEvidenceStatus(provider.id, evId, status), `Evidence item marked as ${status}`);

  const handleSaveListing = (e: React.FormEvent) => {
    e.preventDefault();
    const areas = areasInput.split(',').map((s) => s.trim()).filter(Boolean);
    return report(providerStore.updateListingInfo(provider.id, nameInput, areas, addressInput), 'Provider listing details saved.');
  };

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-12">
      {/* Top bar with back link */}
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
              <span className="font-mono text-[#1257D6]">{displayId(provider.id, provider.name)}</span>
            </div>
            <h1 className="text-[22px] font-bold text-[#111827] mt-0.5">{provider.name}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-[6px] text-[12px] font-semibold ${
            provider.status === 'VERIFIED_PUBLISHED'
              ? 'bg-[#DDF3E4] text-[#166534]'
              : 'bg-[#FEF3C7] text-[#B45309]'
          }`}>
            {provider.status.replace('_', ' ')}
          </span>
          {provider.isPublished ? (
            <span className="px-3 py-1 bg-[#EFF6FF] text-[#1257D6] rounded-[6px] text-[12px] font-semibold flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" /> Published
            </span>
          ) : (
            <span className="px-3 py-1 bg-[#F3F4F6] text-[#4B5563] rounded-[6px] text-[12px] font-semibold">
              Unpublished
            </span>
          )}
        </div>
      </div>

      {successToast && (
        <div className="p-3 bg-[#DDF3E4] border border-[#A7F3D0] text-[#166534] rounded-[10px] text-[13px] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {errorText && (
        <div role="alert" className="p-3 bg-[#FEF2F2] border border-[#FDE3E3] text-[#B91C1C] rounded-[10px] text-[13px] font-medium">
          {errorText}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap bg-white px-6 rounded-t-[14px]">
        <button
          onClick={() => setActiveTab('profile')}
          className={`py-3.5 px-4 text-[13px] font-medium border-b-2 transition-colors ${
            activeTab === 'profile'
              ? 'border-[#1565F0] text-[#1257D6]'
              : 'border-transparent text-[#596273] hover:text-[#111827]'
          }`}
        >
          Profile &amp; Verification
        </button>
        <button
          onClick={() => setActiveTab('evidence')}
          className={`py-3.5 px-4 text-[13px] font-medium border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'evidence'
              ? 'border-[#1565F0] text-[#1257D6]'
              : 'border-transparent text-[#596273] hover:text-[#111827]'
          }`}
        >
          <span>Evidence &amp; Credentials</span>
          <span className="px-1.5 py-0.2 rounded-full bg-[#F3F4F6] text-[11px] text-[#374151]">
            {provider.evidenceList.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('listing')}
          className={`py-3.5 px-4 text-[13px] font-medium border-b-2 transition-colors ${
            activeTab === 'listing'
              ? 'border-[#1565F0] text-[#1257D6]'
              : 'border-transparent text-[#596273] hover:text-[#111827]'
          }`}
        >
          Categories &amp; Discovery Listing
        </button>
        <button
          onClick={() => setActiveTab('team')}
          className={`py-3.5 px-4 text-[13px] font-medium border-b-2 transition-colors ${
            activeTab === 'team'
              ? 'border-[#1565F0] text-[#1257D6]'
              : 'border-transparent text-[#596273] hover:text-[#111827]'
          }`}
        >
          Team &amp; Least-Privilege Scopes
        </button>
      </div>

      {/* Tab Content */}
      <div className="space-y-6">
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Info Box */}
            <div className="lg:col-span-2 bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
              <h2 className="text-[15px] font-bold text-[#111827]">Provider Registration Overview</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                <div>
                  <span className="text-[#667085] block text-[11px] uppercase">Provider ID</span>
                  <span className="font-mono font-medium text-[#111827]">{displayId(provider.id, '—')}</span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px] uppercase">Classification</span>
                  <span className="font-semibold text-[#1257D6]">
                    {provider.type === 'organization' ? 'Organization' : 'Independent Clinician'}
                    {provider.subtype ?? provider.clinicianSpecialty ? ` (${provider.subtype ?? provider.clinicianSpecialty})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px] uppercase">Contact Email</span>
                  <span className="text-[#111827]">{provider.email || 'Not recorded'}</span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px] uppercase">Phone Number</span>
                  <span className="text-[#111827]">{provider.phone}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#667085] block text-[11px] uppercase">Address</span>
                  <span className="text-[#111827]">{provider.address}</span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px] uppercase">Registered Date</span>
                  <span className="text-[#111827]">{provider.registeredDate}</span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px] uppercase">Commercial Split Model</span>
                  <span className="font-semibold text-[#0B7A49]">
                    {provider.commissionModel === 'rehabilitation_zero_commission' ? 'Rehabilitation (0% Commission)' : 'Home Service (10% Platform / 90% Provider)'}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#ECEEF3]">
                <label className="block text-[12px] font-semibold text-[#374151] mb-1">Review Notes &amp; Audit Log</label>
                <textarea
                  rows={3}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Record verification decisions, inspector notes, or credential findings..."
                  className="w-full p-3 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
                />
              </div>
            </div>

            {/* Right Action Box */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-4">
              <h3 className="text-[14px] font-bold text-[#111827]">Governance Controls</h3>
              <p className="text-[12px] text-[#596273]">
                Execute verified publication or suspension transitions. Listing publication requires verified credentials.
              </p>

              <div className="space-y-2.5 pt-2">
                <button
                  onClick={() => handleStatusChange('VERIFIED_PUBLISHED', true)}
                  className="w-full py-2.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-[8px] text-[13px] font-medium shadow-sm transition-colors flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verify &amp; Publish Listing</span>
                </button>

                <button
                  onClick={() => handleStatusChange('UNDER_REVIEW', false)}
                  className="w-full py-2.5 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#B45309] rounded-[8px] text-[13px] font-medium transition-colors flex items-center justify-center gap-2"
                >
                  <Clock className="w-4 h-4" />
                  <span>Set Under Review</span>
                </button>

                <button
                  onClick={() => handleStatusChange('SUSPENDED', false)}
                  className="w-full py-2.5 bg-[#FEE2E2] hover:bg-[#FCA5A5] text-[#B91C1C] rounded-[8px] text-[13px] font-medium transition-colors flex items-center justify-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Suspend Provider Account</span>
                </button>
              </div>

              <div className="pt-4 border-t border-[#ECEEF3] text-[11px] text-[#596273]">
                Note: Admin actions are recorded in the immutable audit registry with correlation IDs.
              </div>
            </div>
          </div>
        )}

        {activeTab === 'evidence' && (
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
              <div>
                <h2 className="text-[15px] font-bold text-[#111827]">Submitted Evidence &amp; Credentials</h2>
                <p className="text-[12px] text-[#596273]">Review uploaded statutory licences, council registrations, and safety certificates.</p>
              </div>
              <span className="text-[12px] font-semibold text-[#1257D6] bg-[#EFF6FF] px-3 py-1 rounded-[6px]">
                {provider.evidenceList.filter((e) => e.status === 'Accepted').length} of {provider.evidenceList.length} Verified
              </span>
            </div>

            <div className="space-y-3">
              {provider.evidenceList.map((ev) => (
                <div key={ev.id} className="p-4 bg-[#F9FAFB] rounded-[10px] border border-[#ECEEF3] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#1257D6]" />
                      <span className="font-semibold text-[#111827] text-[13px]">{ev.title}</span>
                      <span className="text-[11px] text-[#667085]">({ev.type})</span>
                    </div>
                    <div className="text-[11px] text-[#596273] mt-1 flex items-center gap-3">
                      <span>Uploaded: {ev.uploadedAt}</span>
                      {ev.expiryDate && <span>Expires: {ev.expiryDate}</span>}
                      {ev.verifiedBy && <span className="text-[#166534]">Reviewed by {ev.verifiedBy}</span>}
                    </div>
                    {ev.notes && <div className="text-[11px] text-[#B91C1C] mt-1 font-medium">Note: {ev.notes}</div>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold ${
                      ev.status === 'Accepted'
                        ? 'bg-[#DDF3E4] text-[#166534]'
                        : ev.status === 'Correction Required'
                        ? 'bg-[#FEE2E2] text-[#B91C1C]'
                        : 'bg-[#FEF3C7] text-[#B45309]'
                    }`}>
                      {ev.status}
                    </span>

                    <button
                      onClick={() => handleEvidenceAction(ev.id, 'Accepted')}
                      className="p-1.5 bg-[#DDF3E4] text-[#166534] rounded-[6px] hover:bg-[#BBF7D0]"
                      title="Accept Evidence"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleEvidenceAction(ev.id, 'Correction Required')}
                      className="p-1.5 bg-[#FEE2E2] text-[#B91C1C] rounded-[6px] hover:bg-[#FECACA]"
                      title="Request Correction"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'listing' && (
          <form onSubmit={handleSaveListing} className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5 max-w-2xl">
            <div>
              <h2 className="text-[15px] font-bold text-[#111827]">Categories &amp; Discovery Listing</h2>
              <p className="text-[12px] text-[#596273]">Manage customer-facing discovery data and supported service areas.</p>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#374151] mb-1">Provider Display Name</label>
              <input
                aria-label="Provider Display Name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#374151] mb-1">Primary Facility Address</label>
              <input
                aria-label="Primary Facility Address"
                type="text"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[#374151] mb-1">Service Areas (Comma-separated)</label>
              <input
                aria-label="Service Areas (Comma-separated)"
                type="text"
                value={areasInput}
                onChange={(e) => setAreasInput(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#F9FAFB] border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827] focus:outline-none focus:border-[#1565F0]"
              />
            </div>

            <div className="pt-4 border-t border-[#ECEEF3] flex justify-end">
              <button
                type="submit"
                className="px-5 py-2 bg-[#1565F0] hover:bg-[#1351D0] text-white rounded-[8px] text-[13px] font-medium flex items-center gap-2 shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>Save Listing Changes</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === 'team' && (
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-[15px] font-bold text-[#111827]">Team &amp; Least-Privilege Scopes</h2>
              <p className="text-[12px] text-[#596273]">
                Configure rostered centre staff and clinical scope boundaries. Admin has no access to provider clinical notes.
              </p>
            </div>

            <div className="p-4 bg-[#F8FAFC] rounded-[10px] border border-[#ECEEF3] text-[13px] text-[#4B5563] space-y-2">
              <div className="font-semibold text-[#111827] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#1257D6]" />
                <span>Role &amp; Data Boundary Enforced</span>
              </div>
              <p>
                Provider organization staff operate within their assigned organization and centre boundaries. Independent clinicians access only their assigned patient visit summaries. Platform clinical data boundary strictly excludes clinical notes.
              </p>
            </div>

            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pt-2">
              <span className="text-[13px] font-semibold text-[#111827]">Active Roster Members ({provider.teamMembersCount ?? 0})</span>
              <Link
                to="/admin/staff"
                className="px-3 py-1.5 bg-[#EFF6FF] text-[#1257D6] hover:bg-[#DBEAFE] rounded-[8px] text-[12px] font-medium"
              >
                Manage staff
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
