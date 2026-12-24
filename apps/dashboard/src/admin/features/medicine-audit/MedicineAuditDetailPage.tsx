import { useLiveVersion } from '../../../shared/useLiveRefresh';
import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Lock,
  Send,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  History,
  FileText,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { ConfirmDialog, EscalateDialog } from '../../components/feedback/ConfirmDialog';
import { usePrototype } from '../../lib/prototypeContext';
import { escalateToOperations } from '../../lib/escalate';
import { auditStore } from '../../data/auditStore';
import { MedicineAudit, MedicineAuditItem } from '../../types';
import { downloadCsv } from '../../lib/exportCsv';

const MedicineAuditDetailPageInner: React.FC = () => {
  const { auditId } = useParams<{ auditId: string }>();
  const { showToast } = usePrototype();

  const audit: MedicineAudit =
    auditStore.getAudit(auditId || '')!;

  const [showAbsentOnly, setShowAbsentOnly] = useState(true);
  const [compareWithPrevious, setCompareWithPrevious] = useState(false);
  const [showEscalate, setShowEscalate] = useState(false);
  const [showExportConfirm, setShowExportConfirm] = useState(false);

  // Check if there is a previous audit to compare with
  const vehicleAudits = auditStore.getAuditsForVehicle(audit.ambulanceId);
  const hasPrevious = vehicleAudits.length > 1;

  const handleEscalate = async (role: string, note: string) => {
    await escalateToOperations(audit.ambulanceId, role, note, `Medicine audit ${audit.id}: ${audit.baselineAbsentCount} baseline items missing, escalated by admin`);
    showToast({
      type: 'success',
      title: 'Audit Gaps Escalated',
      message: `Escalated ${audit.baselineAbsentCount} missing baseline items to ${role}.`,
    });
  };

  const handleExport = () => {
    // One row per checklist item, with the audit's own details repeated so the file stands alone.
    downloadCsv(`medicine-audit-${audit.id}`, audit.items, [
      { header: 'Audit Ref', value: () => audit.id },
      { header: 'Vehicle', value: () => audit.ambulanceId },
      { header: 'Level', value: () => audit.ambulanceLevel },
      { header: 'Auditor', value: () => audit.auditorName },
      { header: 'Auditor Role', value: () => audit.auditorRole },
      { header: 'Submitted', value: () => audit.submittedAt },
      { header: 'Status', value: () => audit.status },
      { header: 'Catalogue Version', value: () => audit.catalogueVersion },
      { header: 'Item', value: (i: MedicineAuditItem) => i.name },
      { header: 'Group', value: (i: MedicineAuditItem) => i.group },
      { header: 'Result', value: (i: MedicineAuditItem) => i.result },
      { header: 'Note', value: (i: MedicineAuditItem) => i.note },
    ]);
    showToast({
      type: 'success',
      title: 'Audit exported',
      message: `Downloaded ${audit.items.length} checklist items as CSV.`,
    });
  };

  const displayedItems = showAbsentOnly
    ? audit.items.filter((i) => i.result === 'absent')
    : audit.items;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/medicine-audit/submissions"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[20px] font-semibold text-[#111827] font-mono">
                {audit.id}
              </h1>
              <span className="px-2 py-0.5 rounded bg-[#E9EFFC] text-[#1D4ED8] font-semibold text-[11px]">
                {audit.ambulanceLevel}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
                <Lock className="w-3 h-3 stroke-[1.5]" />
                <span>Read-Only Oversight</span>
              </span>
            </div>
            <p className="text-[12px] text-[#596273] mt-0.5">
              Inspected Vehicle:{' '}
              <Link to={`/admin/fleet/${audit.ambulanceId}`} className="font-mono text-[#1257D6] hover:underline">
                {audit.ambulanceId}
              </Link>{' '}
              · Submitted {audit.submittedAt} by {audit.auditorName} ({audit.auditorRole})
            </p>
          </div>
        </div>

        {/* Secondary Actions */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setShowExportConfirm(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-[#111827] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB] shadow-xs"
          >
            <Download className="w-4 h-4 stroke-[1.5]" />
            <span>Export Audit</span>
          </button>

          {audit.baselineAbsentCount > 0 && (
            <button
              onClick={() => setShowEscalate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#111318] hover:bg-[#23242B] rounded-[8px] shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Escalate Gaps</span>
            </button>
          )}
        </div>
      </div>

      {/* Superseded Banner (if applicable) */}
      {audit.status === 'Superseded' && (
        <div className="p-3.5 bg-[#FFF8EB] border border-[#FDE68A] rounded-[10px] text-[13px] text-[#92400E] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <span>
            <strong>Superseded Audit:</strong> This inspection record was corrected and superseded by{' '}
            <Link
              to={`/admin/medicine-audit/submissions/${audit.supersededByAuditId}`}
              className="font-mono font-semibold underline ml-1"
            >
              {audit.supersededByAuditId}
            </Link>
            .
          </span>
          <span className="text-[11px] text-[#B45309]">Archived for audit trail</span>
        </div>
      )}

      {/* Summary KPI Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="p-3.5 bg-white rounded-[12px] border border-[#ECEEF3] shadow-xs">
          <div className="text-[11px] text-[#596273]">Total Items Checked</div>
          <div className="text-[20px] font-bold text-[#111827] mt-0.5">
            {audit.totalItemsChecked} / {audit.totalItemsCount}
          </div>
        </div>

        <div className="p-3.5 bg-[#DDF3E4] rounded-[12px] border border-[#BBF7D0] shadow-xs">
          <div className="text-[11px] text-[#166534]">Present On Board</div>
          <div className="text-[20px] font-bold text-[#166534] mt-0.5">
            {audit.presentCount}
          </div>
        </div>

        <div className="p-3.5 bg-[#FDE3E3] rounded-[12px] border border-[#FCA5A5] shadow-xs">
          <div className="text-[11px] text-[#B91C1C]">Baseline Absent</div>
          <div className="text-[20px] font-bold text-[#B91C1C] mt-0.5">
            {audit.baselineAbsentCount}
          </div>
        </div>

        <div className="p-3.5 bg-[#FFF1DC] rounded-[12px] border border-[#FDE68A] shadow-xs">
          <div className="text-[11px] text-[#B45309]">Conditional Absent</div>
          <div className="text-[20px] font-bold text-[#B45309] mt-0.5">
            {audit.conditionalAbsentCount}
          </div>
        </div>
      </div>

      {/* Main 2 : 1 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Items Table */}
        <div className="lg:col-span-2 bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-[#111827]">
              Checklist Inventory Results ({displayedItems.length} items shown)
            </h2>

            <div className="flex items-center gap-3 text-[12px]">
              <label className="flex items-center gap-1.5 cursor-pointer text-[#374151]">
                <input
                  type="checkbox"
                  checked={showAbsentOnly}
                  onChange={(e) => setShowAbsentOnly(e.target.checked)}
                  className="w-4 h-4 rounded text-[#111827]"
                />
                <span>Show absent items only</span>
              </label>

              {hasPrevious && (
                <button
                  type="button"
                  onClick={() => setCompareWithPrevious(!compareWithPrevious)}
                  className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border transition-colors ${
                    compareWithPrevious
                      ? 'bg-[#111318] text-white border-[#111318]'
                      : 'bg-[#F3F4F6] text-[#374151] border-[#D9DDE5]'
                  }`}
                >
                  Compare with Previous Audit
                </button>
              )}
            </div>
          </div>

          {compareWithPrevious && (
            <div className="p-3 bg-[#EEF4FF] border border-[#BFDBFE] rounded-[8px] text-[12px] text-[#1D4ED8] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
              <span>Comparing against previous inspection. Highlighting delta variations.</span>
              <span className="font-semibold text-[#111827]">Comparison: Active</span>
            </div>
          )}

          <div className="divide-y divide-[#ECEEF3] text-[13px]">
            {displayedItems.length === 0 ? (
              <div className="py-8 text-center text-[#596273]">
                All items in this inspection were confirmed Present.
              </div>
            ) : (
              displayedItems.map((item) => (
                <div key={item.candidateId} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-medium text-[#111827]">{item.name}</span>
                      <span className="font-mono text-[11px] text-[#667085]">{item.candidateId}</span>
                    </div>

                    <div className="text-[11px] text-[#596273] mt-0.5">
                      Classification: <strong className="capitalize">{item.group}</strong> item
                    </div>

                    {item.note && (
                      <div className="mt-1 text-[12px] text-[#B91C1C] bg-[#FEF2F2] px-2 py-0.5 rounded inline-block">
                        Note: {item.note}
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                        item.result === 'present'
                          ? 'bg-[#DDF3E4] text-[#166534]'
                          : 'bg-[#FDE3E3] text-[#B91C1C]'
                      }`}
                    >
                      {item.result}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right 1 Column: Metadata & Governance */}
        <div className="space-y-6">
          {/* Audit Metadata Card */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs text-[12px] space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111827]">Verification Metadata</h3>

            <div className="divide-y divide-[#ECEEF3]">
              <div className="py-2 flex justify-between">
                <span className="text-[#596273]">Inspected By:</span>
                <span className="font-medium text-[#111827]">{audit.auditorName} ({audit.auditorRole})</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[#596273]">Device Saved:</span>
                <span className="tabular-nums text-[#111827]">{audit.deviceSavedAt || audit.submittedAt}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[#596273]">Server Received:</span>
                <span className="tabular-nums text-[#111827]">{audit.submittedAt}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[#596273]">Attestation Signed:</span>
                <span className="text-[#166534] font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                </span>
              </div>
            </div>
          </div>

          {/* Overall Remarks Card */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs text-[12px] space-y-2">
            <h3 className="text-[14px] font-semibold text-[#111827]">Crew Remarks</h3>
            <p className="p-3 bg-[#F8FAFC] rounded-[8px] text-[#4B5563] border border-[#ECEEF3]">
              {audit.overallRemarks || 'No additional remarks entered by auditor.'}
            </p>
          </div>
        </div>
      </div>

      <EscalateDialog
        isOpen={showEscalate}
        onClose={() => setShowEscalate(false)}
        bookingRef={audit.ambulanceId}
        onEscalate={handleEscalate}
      />

      <ConfirmDialog
        isOpen={showExportConfirm}
        onClose={() => setShowExportConfirm(false)}
        onConfirm={handleExport}
        title="Export Medicine Audit Summary"
        description="Downloads this audit as a CSV file: vehicle, auditor, submission time and the result of every checklist item."
        confirmLabel="Export CSV"
      />
    </div>
  );
};

/** Shows "not found" instead of falling back to another record. */
export const MedicineAuditDetailPage: React.FC = () => {
  const params = useParams();
  useLiveVersion();
  if (!(auditStore.getAudit(params.auditId || ''))) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3] text-[13px] text-[#596273]">
        Audit not found. <Link to="/admin/medicine-audit" className="text-[#1257D6] underline">Go back</Link>
      </div>
    );
  }
  return <MedicineAuditDetailPageInner />;
};
