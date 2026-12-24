// ADM-S52: Verification Requirements Read-Only Page
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  FileText,
  Car,
  User,
  Stethoscope,
  Info,
  CheckCircle2,
} from 'lucide-react';
import {
  AMBULANCE_DOCUMENT_REQUIREMENTS,
  DRIVER_DOCUMENT_REQUIREMENTS,
  CLINICAL_DOCUMENT_REQUIREMENTS,
  DRIVER_DECLARATIONS,
  CLINICAL_DECLARATIONS,
  VEHICLE_PHOTOGRAPH_SLOTS,
} from '../../data/requirements';

export const VerificationRequirementsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'ambulance' | 'driver' | 'clinical'>('ambulance');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to="/admin/verification"
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">
            Platform Document Requirements &amp; Declarations
          </h1>
          <p className="text-[13px] text-[#596273]">
            Read-only specification of checklist templates, applicability conditions, and statutory attestations.
          </p>
        </div>
      </div>

      {/* Persistent Disclaimer Banner */}
      <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] text-[#B45309] text-[12px] flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0" />
        <span>
          <strong>Platform Template Notice:</strong> Proposed platform checklist, not a statutory checklist. Applicability must be confirmed by compliance review.
        </span>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        {[
          { key: 'ambulance', label: 'Ambulance Vehicle Requirements (12 docs + photos)' },
          { key: 'driver', label: 'Driver Accreditation Requirements (10 docs)' },
          { key: 'clinical', label: 'Doctor & Nurse Clinical Requirements (8 docs)' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            className={`pb-3 font-medium whitespace-nowrap transition-colors relative ${
              activeTab === t.key
                ? 'text-[#111827] border-b-2 border-[#111827] font-semibold'
                : 'text-[#596273] hover:text-[#111827]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === 'ambulance' && (
        <div className="space-y-6">
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
            <h2 className="text-[15px] font-semibold text-[#111827]">
              Ambulance Vehicle Document Specifications
            </h2>

            <div className="divide-y divide-[#ECEEF3]">
              {AMBULANCE_DOCUMENT_REQUIREMENTS.map((req) => (
                <div key={req.key} className="py-3 flex flex-wrap items-start justify-between gap-3 text-[13px]">
                  <div className="max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#111827]">{req.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          req.rule === 'Required' ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'bg-[#F3F4F6] text-[#4B5563]'
                        }`}
                      >
                        {req.rule}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#596273] mt-0.5">{req.description}</div>
                    {req.ruleNote && (
                      <div className="text-[11px] text-[#B45309] font-medium mt-0.5">
                        • {req.ruleNote}
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-[#596273] text-right space-y-0.5">
                    <div>Expiry tracked: {req.hasExpiry ? 'Yes' : 'No'}</div>
                    <div>Doc number required: {req.requiresDocNumber ? 'Yes' : 'No'}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Photograph Slots */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111827]">
              Required Vehicle Photographic Evidence (All 6 Required)
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-[12px]">
              {VEHICLE_PHOTOGRAPH_SLOTS.map((s) => (
                <div key={s.key} className="p-3 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3]">
                  <div className="font-medium text-[#111827]">{s.label}</div>
                  <div className="text-[11px] text-[#166534] font-medium mt-1">✓ Required angle</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'driver' && (
        <div className="space-y-6">
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
            <h2 className="text-[15px] font-semibold text-[#111827]">
              Driver Accreditation Document Specifications
            </h2>

            <div className="divide-y divide-[#ECEEF3]">
              {DRIVER_DOCUMENT_REQUIREMENTS.map((req) => (
                <div key={req.key} className="py-3 flex flex-wrap items-start justify-between gap-3 text-[13px]">
                  <div className="max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#111827]">{req.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          req.rule === 'Required' ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'bg-[#F3F4F6] text-[#4B5563]'
                        }`}
                      >
                        {req.rule}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#596273] mt-0.5">{req.description}</div>
                  </div>

                  <div className="text-[11px] text-[#596273] text-right space-y-0.5">
                    <div>Expiry tracked: {req.hasExpiry ? 'Yes' : 'No'}</div>
                    <div>Doc number required: {req.requiresDocNumber ? 'Yes' : 'No'}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Declarations */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111827]">
              Driver Statutory Declarations (6 Affirmations)
            </h3>
            <div className="space-y-2 text-[12px]">
              {DRIVER_DECLARATIONS.map((d, i) => (
                <div key={i} className="p-2.5 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
                  <span className="text-[#374151]">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'clinical' && (
        <div className="space-y-6">
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
            <h2 className="text-[15px] font-semibold text-[#111827]">
              Doctor &amp; Nurse Credential Specifications
            </h2>

            <div className="divide-y divide-[#ECEEF3]">
              {CLINICAL_DOCUMENT_REQUIREMENTS.map((req) => (
                <div key={req.key} className="py-3 flex flex-wrap items-start justify-between gap-3 text-[13px]">
                  <div className="max-w-xl">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#111827]">{req.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          req.rule === 'Required' ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'bg-[#F3F4F6] text-[#4B5563]'
                        }`}
                      >
                        {req.rule}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#596273] mt-0.5">{req.description}</div>
                    {req.ruleNote && (
                      <div className="text-[11px] text-[#B45309] font-medium mt-0.5">
                        • {req.ruleNote}
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-[#596273] text-right space-y-0.5">
                    <div>Expiry tracked: {req.hasExpiry ? 'Yes' : 'No'}</div>
                    <div>Doc number required: {req.requiresDocNumber ? 'Yes' : 'No'}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Declarations */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111827]">
              Clinical Statutory Declarations (4 Affirmations)
            </h3>
            <div className="space-y-2 text-[12px]">
              {CLINICAL_DECLARATIONS.map((d, i) => (
                <div key={i} className="p-2.5 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7E22CE] shrink-0" />
                  <span className="text-[#374151]">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
