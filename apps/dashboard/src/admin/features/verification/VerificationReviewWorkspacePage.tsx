// ADM-S50: Review Workspace Page for Credential & Asset Verification
import { saved } from '../../lib/attempt';
import { useLiveVersion } from '../../../shared/useLiveRefresh';
import React, { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Eye,
  EyeOff,
  Clock,
  ExternalLink,
  Lock,
  X,
  AlertCircle,
  HelpCircle,
  History,
  Check,
  Send,
  Pill,
} from 'lucide-react';
import { verificationStore, maskIdentifier } from '../../data/verificationStore';
import { usePrototype } from '../../lib/prototypeContext';
import {
  VerificationApplication,
  VerificationDocument,
  DocumentVersion,
  ApplicationStatus,
} from '../../types';
import { LinkCard } from '../../components/verification/LinkCard';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { DocumentViewerModal } from '../../components/verification/DocumentViewerModal';

const CATEGORY_TITLE: Record<string, string> = {
  legal: 'Vehicle papers',
  technical: 'Technical papers',
  identity: 'Identity',
  credential: 'Licences and credentials',
  training: 'Training',
  relationship: 'Working relationship',
};

/** The application's own documents, grouped by kind. In a combined file the driver's papers stay together. */
function documentGroups(documents: VerificationDocument[]) {
  const groups = new Map<string, VerificationDocument[]>();
  for (const d of documents) {
    const title = d.id.startsWith('drv-') ? 'Driver papers' : CATEGORY_TITLE[d.category] ?? 'Other papers';
    groups.set(title, [...(groups.get(title) ?? []), d]);
  }
  return [...groups].map(([title, docs]) => ({ title, docs }));
}

const VerificationReviewWorkspacePageInner: React.FC = () => {
  const { applicationId } = useParams<{ applicationId: string }>();
  const navigate = useNavigate();
  const { config, showToast } = usePrototype();

  const [activeTab, setActiveTab] = useState<'summary' | 'documents' | 'lanes' | 'findings' | 'decision' | 'history'>('documents');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [showDocModal, setShowDocModal] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [authenticityChecked, setAuthenticityChecked] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionIssue, setCorrectionIssue] = useState('');
  const [correctionEvidence, setCorrectionEvidence] = useState('');
  const [showFinalModal, setShowFinalModal] = useState(false);
  const [finalOutcome, setFinalOutcome] = useState<'Approve' | 'Approve with restrictions' | 'Correction required' | 'Reject'>('Approve');
  const [operatingRestrictions, setOperatingRestrictions] = useState('');
  const [finalReason, setFinalReason] = useState('');

  // Refresh trigger
  const [, setTick] = useState(0);
  const forceUpdate = () => setTick((t) => t + 1);

  const app: VerificationApplication =
    verificationStore.getApplication(applicationId || '')!;

  const currentDoc: VerificationDocument =
    app.documents.find((d) => d.id === selectedDocId) || app.documents[0];

  const vehicle = app.subjectType === 'Ambulance' ? verificationStore.getAmbulance(app.subjectId) : null;

  const latestVersion: DocumentVersion | undefined =
    currentDoc?.versions[currentDoc.versions.length - 1];

  const handleReveal = async (key: string) => {
    if (revealedKeys[key]) {
      setRevealedKeys((prev) => ({ ...prev, [key]: false }));
      return;
    }
    // Logged first: the number is shown only once the history has it.
    if (!(await saved(showToast, verificationStore.recordReveal(app.id, config.signedInAdmin, key)))) return;
    setRevealedKeys((prev) => ({ ...prev, [key]: true }));
    showToast({
      type: 'info',
      title: 'Identifier Revealed',
      message: 'Full identifier displayed. Logged in the application history.',
    });
    forceUpdate();
  };

  const handleAcceptDoc = async () => {
    if (!authenticityChecked) {
      showToast({
        type: 'warning',
        title: 'Authenticity Check Required',
        message: 'You must confirm that this document was verified against the issuing authority or original.',
      });
      return;
    }

    let ok = false;
    const stored = await saved(
      showToast,
      verificationStore
        .acceptDocument(app.id, currentDoc.id, config.signedInAdmin, authenticityChecked, reviewNote)
        .then((accepted) => { ok = accepted; }),
    );
    if (!stored) {
      forceUpdate();
      return;
    }

    if (ok) {
      showToast({
        type: 'success',
        title: 'Document Accepted',
        message: `${currentDoc.label} verified and approved.`,
      });
      setAuthenticityChecked(false);
      setReviewNote('');
      forceUpdate();
    } else {
      showToast({
        type: 'error',
        title: 'Acceptance Blocked',
        message: 'Expired documents cannot be accepted as valid.',
      });
    }
  };

  const handleCorrectionSubmit = async () => {
    if (!correctionIssue.trim() || !correctionEvidence.trim()) {
      showToast({
        type: 'warning',
        title: 'Required Fields Missing',
        message: 'Please provide both the specific issue and the exact evidence needed.',
      });
      return;
    }

    if (!(await saved(
      showToast,
      verificationStore.requestCorrection(app.id, currentDoc.id, config.signedInAdmin, correctionIssue, correctionEvidence),
    ))) {
      forceUpdate();
      return;
    }

    showToast({
      type: 'warning',
      title: 'Correction Requested',
      message: 'Finding logged. The person sees it when they open their upload link.',
    });

    setShowCorrectionModal(false);
    setCorrectionIssue('');
    setCorrectionEvidence('');
    forceUpdate();
  };

  const handleFinalDecisionSubmit = async () => {
    let ok = false;
    const stored = await saved(showToast, verificationStore.recordFinalDecision(app.id, config.signedInAdmin, finalOutcome, {
      approvedCapabilities: vehicle?.level ? [vehicle.level] : [],
      approvedPatientGroups: [],
      operatingRestrictions: finalOutcome === 'Approve with restrictions' ? operatingRestrictions : undefined,
      reason: finalReason,
    }).then((recorded) => { ok = recorded; }));
    if (!stored) {
      forceUpdate();
      return;
    }

    if (ok) {
      showToast({
        type: 'success',
        title: `Application ${finalOutcome}`,
        message: `Final decision recorded by ${config.signedInAdmin}. Application status updated. Note: Activation for bookings remains a separate step.`,
      });
      setShowFinalModal(false);
      forceUpdate();
    } else {
      showToast({
        type: 'error',
        title: 'Decision not recorded',
        message: 'This application could not be found. Refresh the page and try again.',
      });
    }
  };

  // Any administrator may record the final decision, including the one who registered the application
  // (Harsha's decision, 15 Dec 2026). The audit history still records who registered and who decided.

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/verification"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[20px] font-semibold text-[#111827] font-mono">
                {app.id}
              </h1>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#F1F5FD] text-[#1E40AF] text-[11px] font-semibold border border-[#DBEAFE]">
                {app.subjectType} Verification
              </span>
              <span
                className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border ${
                  app.status === 'APPROVED'
                    ? 'bg-[#DDF3E4] text-[#166534] border-[#BBF7D0]'
                    : app.status === 'CORRECTION_REQUIRED'
                    ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
                    : 'bg-[#E9EFFC] text-[#1D4ED8] border-[#BFDBFE]'
                }`}
              >
                {app.status}
              </span>
            </div>
            <p className="text-[12px] text-[#596273] mt-0.5">
              Subject: <strong>{app.subjectName}</strong> · Registered by {app.registeredBy}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {app.status !== 'APPROVED' && app.status !== 'APPROVED_WITH_RESTRICTIONS' && (
            <button
              onClick={() => setShowFinalModal(true)}
              title="Record final approval decision"
              className="px-4 py-2 rounded-[8px] text-[13px] font-semibold transition-colors shadow-xs bg-[#111318] hover:bg-[#23242B] text-white"
            >
              Record Final Decision
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Authenticity Banner */}
      <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] text-[#B45309] text-[12px] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>Authenticity Governance:</strong> An uploaded file is not proof of authenticity. Proposed platform checklist; applicability must be confirmed by compliance review.
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px] overflow-x-auto">
        {[
          { key: 'documents', label: `Documents (${app.documents.length})` },
          { key: 'lanes', label: 'Review Lanes & Readiness' },
          { key: 'summary', label: 'Summary & Matching' },
          { key: 'findings', label: `Open Findings (${app.findings.filter((f) => f.status !== 'Closed').length})` },
          { key: 'decision', label: 'Final Decision' },
          { key: 'history', label: `Audit History (${app.history.length})` },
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

      {/* TAB 1: DOCUMENTS (Two-Pane Layout) */}
      {activeTab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Document List (4/12) */}
          <div className="lg:col-span-5 space-y-2.5">
            <h2 className="text-[13px] font-semibold text-[#667085] uppercase tracking-wider px-1">
              Required Platform Checklist
            </h2>

            <div className="space-y-2">
              {app.documents.map((doc) => {
                const isSelected = doc.id === currentDoc.id;
                const latest = doc.versions[doc.versions.length - 1];

                return (
                  <button
                    key={doc.id}
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setAuthenticityChecked(false);
                    }}
                    className={`w-full text-left p-3 rounded-[10px] border transition-all ${
                      isSelected
                        ? 'border-[#2563EB] bg-[#F1F5FD] ring-2 ring-[#2563EB]/20'
                        : 'border-[#ECEEF3] bg-white hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="font-semibold text-[13px] text-[#111827] leading-snug">
                        {doc.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          doc.status === 'Accepted'
                            ? 'bg-[#DDF3E4] text-[#166534]'
                            : doc.status === 'Correction required'
                            ? 'bg-[#FEE2E2] text-[#B91C1C]'
                            : doc.status === 'Uploaded (pending review)'
                            ? 'bg-[#E9EFFC] text-[#1D4ED8]'
                            : 'bg-[#F3F4F6] text-[#596273]'
                        }`}
                      >
                        {doc.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[11px] text-[#596273]">
                      <span>{doc.rule}</span>
                      <span>
                        {doc.versions.length > 0 ? (
                          <strong className="text-[#111827]">v{doc.versions.length} uploaded</strong>
                        ) : (
                          'No file yet'
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Embedded Link Card */}
            <div className="pt-2">
              <LinkCard applicationId={app.id} link={app.link} onUpdate={forceUpdate} />
            </div>
          </div>

          {/* Right Document Review Pane (7/12) */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between pb-3 border-b border-[#ECEEF3]">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#111827]">
                    {currentDoc.label}
                  </h3>
                  <div className="text-[12px] text-[#596273] mt-0.5">
                    Category: <strong className="text-[#374151]">{currentDoc.category}</strong> · Rule: {currentDoc.rule}
                  </div>
                </div>

                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    currentDoc.status === 'Accepted'
                      ? 'bg-[#DDF3E4] text-[#166534]'
                      : currentDoc.status === 'Correction required'
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#E9EFFC] text-[#1D4ED8]'
                  }`}
                >
                  {currentDoc.status}
                </span>
              </div>

              {/* Document Preview Placeholder */}
              <div className="relative rounded-[10px] bg-[#F8FAFC] border-2 border-dashed border-[#D9DDE5] p-6 text-center min-h-[220px] flex flex-col items-center justify-center overflow-hidden">
                {/* Watermark */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none opacity-[0.07] rotate-[-20deg]">
                  <span className="text-[32px] font-black uppercase text-[#111827] tracking-widest">
                    Ambulance First · Verification Only
                  </span>
                </div>

                <FileText className="w-12 h-12 text-[#667085] mb-2" />
                <div className="font-semibold text-[13px] text-[#111827]">
                  {latestVersion?.fileName || 'No Document Uploaded'}
                </div>
                <div className="text-[11px] text-[#596273] mt-0.5">
                  {latestVersion
                    ? `${latestVersion.fileSizeMb} MB · Uploaded ${latestVersion.uploadedAt}`
                    : 'Recipient has not submitted this file yet.'}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  {latestVersion && (
                    <button
                      onClick={() => setShowDocModal(true)}
                      className="px-4 py-2 bg-[#1565F0] hover:bg-[#1351D0] text-white rounded-[8px] text-[12px] font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
                    >
                      <Eye className="w-4 h-4" />
                      <span>View Document</span>
                    </button>
                  )}
                  <span className="text-[10px] bg-[#F1F5FD] text-[#1D4ED8] px-2 py-0.5 rounded font-mono">
                    Reviewers only
                  </span>
                </div>
              </div>

              {/* Metadata & Masked Fields with Reveal */}
              {latestVersion && (
                <div className="p-3.5 bg-[#F9FAFB] rounded-[10px] border border-[#ECEEF3] space-y-2 text-[12px]">
                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <span className="text-[#596273]">Document Number:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#111827]">
                        {revealedKeys[currentDoc.id]
                          ? latestVersion.documentNumber || 'Not given'
                          : latestVersion.documentNumber ? maskIdentifier(latestVersion.documentNumber) : 'Not given'}
                      </span>
                      <button
                        onClick={() => handleReveal(currentDoc.id)}
                        className="p-1 text-[#1257D6] hover:text-[#1D4ED8]"
                        title={revealedKeys[currentDoc.id] ? 'Hide' : 'Reveal and Log'}
                      >
                        {revealedKeys[currentDoc.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <span className="text-[#596273]">Issuing Authority:</span>
                    <span className="text-[#111827] font-medium">{latestVersion.issuer || 'Not given'}</span>
                  </div>

                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <span className="text-[#596273]">Expiry Date:</span>
                    <span className="font-medium text-[#111827]">
                      {latestVersion.expiryDate || (currentDoc.hasExpiry ? 'Not given' : 'Does not expire')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <span className="text-[#596273]">Applicability Claim:</span>
                    <span className="text-[#166534] font-medium">{latestVersion.applicability}</span>
                  </div>
                </div>
              )}

              {/* Version History */}
              <div className="pt-2 border-t border-[#ECEEF3]">
                <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block mb-2">
                  Document Version History ({currentDoc.versions.length} versions)
                </span>
                <div className="space-y-1.5 text-[12px]">
                  {currentDoc.versions.map((v) => (
                    <div
                      key={v.versionNumber}
                      className="p-2 rounded-[6px] bg-[#F8FAFC] border border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#111827]">v{v.versionNumber}</span>
                        <span className="text-[#596273]">{v.fileName}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span>{v.uploadedAt}</span>
                        {v.reviewerDecision && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              v.reviewerDecision === 'Accepted' ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#FEE2E2] text-[#B91C1C]'
                            }`}
                          >
                            {v.reviewerDecision}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reviewer Decisions Box */}
              {currentDoc.status !== 'Accepted' && latestVersion && (
                <div className="pt-3 border-t border-[#ECEEF3] space-y-3">
                  <label className="flex items-start gap-2 text-[12px] text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={authenticityChecked}
                      onChange={(e) => setAuthenticityChecked(e.target.checked)}
                      className="mt-0.5 rounded text-[#1257D6]"
                    />
                    <span>
                      <strong>Authenticity Verification:</strong> I verified this document against the issuing authority or certified original.
                    </span>
                  </label>

                  <textarea
                    rows={2}
                    placeholder="Reviewer notes or authority verification reference..."
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] text-[12px]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => setShowCorrectionModal(true)}
                      className="px-3.5 py-2 text-[12px] font-semibold text-[#B91C1C] bg-white border border-[#FDE3E3] hover:bg-[#FEF2F2] rounded-[8px] transition-colors"
                    >
                      Request Correction...
                    </button>

                    <button
                      onClick={handleAcceptDoc}
                      disabled={!authenticityChecked}
                      className="px-4 py-2 text-[12px] font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-[8px] transition-colors disabled:opacity-40"
                    >
                      Accept Document
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REVIEW LANES & READINESS */}
      {activeTab === 'lanes' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {documentGroups(app.documents).map((group) => {
              const accepted = group.docs.filter((d) => d.status === 'Accepted').length;
              const done = accepted === group.docs.length;
              return (
                <div key={group.title} className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <h3 className="text-[15px] font-semibold text-[#111827]">{group.title}</h3>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${done ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#FEF3C7] text-[#B45309]'}`}>
                      {accepted} of {group.docs.length} accepted
                    </span>
                  </div>
                  <div className="divide-y divide-[#ECEEF3] text-[12px]">
                    {group.docs.map((d) => (
                      <div key={d.id} className="py-2 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
                        <span className="text-[#374151]">
                          {d.label}
                          {d.rule !== 'Required' && <span className="text-[#667085]"> ({d.rule.toLowerCase()})</span>}
                        </span>
                        <span className={`font-semibold shrink-0 ${d.status === 'Accepted' ? 'text-[#166534]' : 'text-[#B45309]'}`}>{d.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {vehicle && (
              <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
                <h3 className="text-[15px] font-semibold text-[#111827]">Vehicle readiness</h3>
                <div className="divide-y divide-[#ECEEF3] text-[12px]">
                  {[
                    ['Level', vehicle.level ?? 'Not set'],
                    ['Equipment', vehicle.equipmentTags.join(', ') || 'None recorded'],
                    ['Driver', vehicle.currentDriverName ?? 'No driver assigned'],
                    ['Last medicine audit', vehicle.lastAuditDate
                      ? `${vehicle.lastAuditDate}, ${vehicle.baselineGapsCount ?? 0} item(s) missing` : 'No audit yet'],
                  ].map(([label, value]) => (
                    <div key={label} className="py-2 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
                      <span className="text-[#596273]">{label}</span>
                      <span className="font-semibold text-[#111827] text-right">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SUMMARY */}
      {activeTab === 'summary' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
          <h2 className="text-[16px] font-semibold text-[#111827]">
            Registered Basics vs. Submitted Evidence
          </h2>

          {app.hasMismatchWarning && (
            <div className="p-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] text-[12px] text-[#B45309] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Soft Registry Mismatch Flagged:</strong> {app.mismatchDetail}
                <div className="mt-1 font-semibold underline">Check it against the original document</div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
            <div className="p-4 rounded-[10px] bg-[#F9FAFB] border border-[#ECEEF3] space-y-2">
              <span className="text-[11px] font-bold text-[#667085] uppercase tracking-wider block">
                ADMIN REGISTERED DETAILS
              </span>
              <div>Subject: <strong className="text-[#111827]">{app.subjectName}</strong></div>
              <div>Details: <span className="text-[#4B5563]">{app.subjectSubtext || '-'}</span></div>
              <div>Registered By: <span className="font-mono">{app.registeredBy}</span> on {app.registeredAt}</div>
            </div>

            <div className="p-4 rounded-[10px] bg-[#F9FAFB] border border-[#ECEEF3] space-y-2">
              <span className="text-[11px] font-bold text-[#667085] uppercase tracking-wider block">
                PORTAL SUBMITTED VALUES
              </span>
              <div>Sent to: <strong className="text-[#111827]">{app.link.recipientName}</strong></div>
              <div>Documents uploaded: <strong className="text-[#111827]">{app.documents.filter((d) => d.versions.length > 0).length} of {app.documents.length}</strong></div>
              <div>Submitted: <span className="font-mono">{app.submittedAt || 'Pending'}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FINDINGS */}
      {activeTab === 'findings' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <h2 className="text-[15px] font-semibold text-[#111827]">Reviewer Findings &amp; Corrections</h2>
            <button
              onClick={() => setShowCorrectionModal(true)}
              className="px-3 py-1.5 text-[12px] font-semibold text-[#1257D6] bg-[#EEF4FF] hover:bg-[#DBEAFE] rounded-[6px]"
            >
              + Log New Finding
            </button>
          </div>

          {app.findings.length === 0 ? (
            <div className="py-8 text-center text-[#596273] text-[13px]">
              No active findings or correction requests logged for this application.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEEF3]">
              {app.findings.map((f) => (
                <div key={f.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-[12px]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#111827]">{f.id}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          f.severity === 'Critical' ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {f.severity}
                      </span>
                      <span className="font-semibold text-[#111827]">{f.requirementLabel}</span>
                    </div>
                    <div className="text-[#B91C1C] mt-1 font-medium">Issue: {f.issue}</div>
                    <div className="text-[#596273] text-[11px]">Evidence needed: {f.evidenceNeeded}</div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        f.status === 'Closed'
                          ? 'bg-[#DDF3E4] text-[#166534]'
                          : f.status === 'Evidence submitted'
                          ? 'bg-[#E9EFFC] text-[#1D4ED8]'
                          : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: FINAL DECISION */}
      {activeTab === 'decision' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-4">
          <h2 className="text-[16px] font-semibold text-[#111827]">Final Decision</h2>

          {(
            <div className="space-y-4 text-[13px]">
              <div>
                <label className="block text-[12px] font-semibold text-[#374151] mb-1">
                  Final Decision Outcome
                </label>
                <select
                  aria-label="Final Decision Outcome"
                  value={finalOutcome}
                  onChange={(e) => setFinalOutcome(e.target.value as any)}
                  className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] text-[13px]"
                >
                  <option value="Approve">Approve (Full Capability)</option>
                  <option value="Approve with restrictions">Approve with Restrictions</option>
                  <option value="Correction required">Correction Required</option>
                  <option value="Reject">Reject Application</option>
                </select>
              </div>

              {finalOutcome === 'Approve with restrictions' && (
                <div>
                  <label className="block text-[12px] font-semibold text-[#374151] mb-1">
                    Operating Restrictions (Plain Text)
                  </label>
                  <textarea
                    aria-label="Operating Restrictions (Plain Text)"
                    rows={2}
                    value={operatingRestrictions}
                    onChange={(e) => setOperatingRestrictions(e.target.value)}
                    className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] text-[12px]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[12px] font-semibold text-[#374151] mb-1">
                  Signed Reason &amp; Compliance Basis
                </label>
                <textarea
                  aria-label="Signed Reason &amp; Compliance Basis"
                  rows={2}
                  value={finalReason}
                  onChange={(e) => setFinalReason(e.target.value)}
                  className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5] text-[12px]"
                />
              </div>

              <div className="pt-2">
                <button
                  onClick={handleFinalDecisionSubmit}
                  className="px-5 py-2.5 bg-[#111318] hover:bg-[#23242B] text-white rounded-[8px] text-[13px] font-semibold"
                >
                  Confirm &amp; Sign Final Decision ({finalOutcome})
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: AUDIT HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
          <h2 className="text-[15px] font-semibold text-[#111827]">Immutable Audit Trail</h2>
          <div className="divide-y divide-[#ECEEF3] text-[12px]">
            {app.history.map((h) => (
              <div key={h.id} className="py-2.5 flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold text-[#111827]">{h.action}</div>
                  <div className="text-[#596273] text-[11px] mt-0.5">
                    By <strong className="text-[#374151]">{h.actor}</strong> ({h.actorRole})
                    {h.reason && ` · ${h.reason}`}
                  </div>
                </div>
                <span className="font-mono text-[#667085] text-[11px] shrink-0">{h.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Correction Modal */}
      {showCorrectionModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-[14px] p-6 max-w-md w-full shadow-xl space-y-4">
            <h3 className="text-[16px] font-semibold text-[#111827]">
              Request Document Correction
            </h3>
            <p className="text-[12px] text-[#596273]">
              Specify the exact issue with <strong>{currentDoc.label}</strong> and the evidence required from the holder.
            </p>

            <div className="space-y-3 text-[12px]">
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  Document / Field Issue *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Reverse side cropped out, stamp date illegible"
                  value={correctionIssue}
                  onChange={(e) => setCorrectionIssue(e.target.value)}
                  className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  Evidence Needed *
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Full uncropped color scan of reverse side with transport endorsement visible"
                  value={correctionEvidence}
                  onChange={(e) => setCorrectionEvidence(e.target.value)}
                  className="w-full p-2.5 rounded-[8px] border border-[#D9DDE5]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#ECEEF3] flex justify-end gap-2">
              <button
                onClick={() => setShowCorrectionModal(false)}
                className="px-4 py-2 text-[12px] font-medium text-[#374151] hover:bg-[#F9FAFB] rounded-[8px]"
              >
                Cancel
              </button>
              <button
                onClick={handleCorrectionSubmit}
                className="px-4 py-2 bg-[#B91C1C] text-white text-[12px] font-semibold rounded-[8px]"
              >
                Dispatch Correction Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        isOpen={showDocModal}
        onClose={() => setShowDocModal(false)}
        documentTitle={currentDoc.label}
        documentType={currentDoc.category}
        version={latestVersion}
      />
    </div>
  );
};

/** Shows "not found" instead of falling back to another record. */
export const VerificationReviewWorkspacePage: React.FC = () => {
  const params = useParams();
  useLiveVersion();
  if (!(verificationStore.getApplication(params.applicationId || ''))) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3] text-[13px] text-[#596273]">
        Application not found. <Link to="/admin/verification" className="text-[#1257D6] underline">Go back</Link>
      </div>
    );
  }
  return <VerificationReviewWorkspacePageInner />;
};
