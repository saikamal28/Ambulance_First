import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Pill, Lock, Search, Filter, AlertTriangle, Send, ChevronRight } from 'lucide-react';
import { FilterBar, Pagination } from '../../components/data-display/FilterBar';
import { EscalateDialog } from '../../components/feedback/ConfirmDialog';
import { usePrototype } from '../../lib/prototypeContext';
import { escalateToOperations } from '../../lib/escalate';
import { auditStore } from '../../data/auditStore';
import { MedicineAudit, Ambulance } from '../../types';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const AUDIT_COLUMNS: CsvColumn<MedicineAudit>[] = [
  { header: 'Audit Ref', value: (a) => a.id },
  { header: 'Vehicle', value: (a) => a.ambulanceId },
  { header: 'Level', value: (a) => a.ambulanceLevel },
  { header: 'Auditor', value: (a) => a.auditorName },
  { header: 'Auditor Role', value: (a) => a.auditorRole },
  { header: 'Started', value: (a) => a.startedAt },
  { header: 'Submitted', value: (a) => a.submittedAt },
  { header: 'Status', value: (a) => a.status },
  { header: 'Items', value: (a) => a.totalItemsCount },
  { header: 'Items Checked', value: (a) => a.totalItemsChecked ?? a.totalCheckedCount },
  { header: 'Baseline Absent', value: (a) => a.baselineAbsentCount },
  { header: 'Conditional Absent', value: (a) => a.conditionalAbsentCount },
  { header: 'Catalogue Version', value: (a) => a.catalogueVersion },
  { header: 'Remarks', value: (a) => a.overallRemarks },
];


export const MedicineAuditSubmissionsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const filterGapsOnly = searchParams.get('filter') === 'gaps';
  const tabPending = searchParams.get('tab') === 'pending';

  const { config, showToast } = usePrototype();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'submissions' | 'pending'>(tabPending ? 'pending' : 'submissions');
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [hasGapsOnly, setHasGapsOnly] = useState(filterGapsOnly);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [escalatingVehicle, setEscalatingVehicle] = useState<string | null>(null);

  useLiveVersion();
  const audits = auditStore.getAudits();
  const ambulances = auditStore.getAmbulances();

  const filteredAudits = audits.filter((a) => {
    if (
      searchQuery &&
      !a.id.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !a.ambulanceId.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !a.auditorName.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    if (levelFilter !== 'all' && a.ambulanceLevel !== levelFilter) return false;
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (hasGapsOnly && a.baselineAbsentCount === 0) return false;
    return true;
  });

  const pendingUnits = ambulances.filter(
    (a) => a.lastAuditStatus === 'Due' || a.lastAuditStatus === 'Overdue'
  );

  const handleEscalateSubmit = async (role: string, note: string) => {
    if (!escalatingVehicle) return;
    await escalateToOperations(escalatingVehicle, role, note, 'Pending medicine audit escalated by admin');
    showToast({
      type: 'success',
      title: 'Audit Escalation Sent',
      message: `Escalated pending audit for ${escalatingVehicle} to ${role}.`,
    });
    setEscalatingVehicle(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Medicine Audit Submissions</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
              <Lock className="w-3 h-3 stroke-[1.5]" />
              <span>Read-Only Oversight</span>
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Verified checklist submissions, auditor attestations, and overdue shift inspection records.
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <Link to="/admin/medicine-audit" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Overview &amp; Gaps
        </Link>
        <button
          onClick={() => setActiveTab('submissions')}
          className={`pb-3 font-semibold transition-colors relative ${
            activeTab === 'submissions'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          All Submissions ({filteredAudits.length})
        </button>
        <button
          onClick={() => setActiveTab('pending')}
          className={`pb-3 font-semibold transition-colors relative ${
            activeTab === 'pending'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          Not Yet Submitted Today ({pendingUnits.length})
        </button>
        <Link to="/admin/medicine-audit/catalog" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Drug &amp; Equipment Catalog
        </Link>
        <Link to="/admin/medicine-audit/sources" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Sources &amp; Limitations
        </Link>
      </div>

      {activeTab === 'submissions' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <FilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search audit ref (AUD-...), vehicle ID, or crew name..."
            filters={[
              {
                key: 'level',
                label: 'Ambulance Level',
                options: [
                  { label: 'BLS', value: 'BLS' },
                  { label: 'ALS', value: 'ALS' },
                  { label: 'ICU', value: 'ICU' },
                  { label: 'NICU', value: 'NICU' },
                  { label: 'Oxygen-only', value: 'Oxygen-only' },
                ],
              },
              {
                key: 'status',
                label: 'Audit Status',
                options: [
                  { label: 'Submitted', value: 'Submitted' },
                  { label: 'Superseded', value: 'Superseded' },
                ],
              },
            ]}
            activeFilters={{ level: levelFilter, status: statusFilter }}
            onFilterChange={(k, v) => {
              if (k === 'level') setLevelFilter(v);
              if (k === 'status') setStatusFilter(v);
              setCurrentPage(1);
            }}
            onReset={() => {
              setSearchQuery('');
              setLevelFilter('all');
              setStatusFilter('all');
              setHasGapsOnly(false);
              setCurrentPage(1);
            }}
          >
            <label className="flex items-center gap-1.5 text-[12px] text-[#374151] cursor-pointer pl-2">
              <input
                type="checkbox"
                checked={hasGapsOnly}
                onChange={(e) => setHasGapsOnly(e.target.checked)}
                className="w-4 h-4 rounded text-[#111827]"
              />
              <span>Has baseline gaps only</span>
            </label>
            <ExportCsvButton fileName="medicine-audits" rows={filteredAudits} columns={AUDIT_COLUMNS} />
          </FilterBar>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                  <th scope="col" className="pb-3 font-medium">Audit Ref</th>
                  <th scope="col" className="pb-3 font-medium">Vehicle ID</th>
                  <th scope="col" className="pb-3 font-medium">Level</th>
                  <th scope="col" className="pb-3 font-medium">Auditor (Crew)</th>
                  <th scope="col" className="pb-3 font-medium">Submitted</th>
                  <th scope="col" className="pb-3 font-medium">Items Checked</th>
                  <th scope="col" className="pb-3 font-medium">Baseline Absent</th>
                  <th scope="col" className="pb-3 font-medium">Conditional Absent</th>
                  <th scope="col" className="pb-3 font-medium">Status</th>
                  <th scope="col" className="pb-3 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {filteredAudits
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((a) => (
                    <tr
                      key={a.id}
                      className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                      onClick={() => navigate(`/admin/medicine-audit/submissions/${a.id}`)}
                    >
                      <td className="py-3.5 pr-3 font-mono font-semibold text-[#1257D6] text-[12px]">
                        {a.id}
                      </td>

                      <td className="py-3.5 pr-3 font-mono font-medium text-[#111827]">
                        <Link
                          to={`/admin/fleet/${a.ambulanceId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          {a.ambulanceId}
                        </Link>
                      </td>

                      <td className="py-3.5 pr-3">
                        <span className="px-1.5 py-0.5 rounded bg-[#E9EFFC] text-[#1D4ED8] font-semibold text-[11px]">
                          {a.ambulanceLevel}
                        </span>
                      </td>

                      <td className="py-3.5 pr-3">
                        <span className="font-medium text-[#111827]">{a.auditorName}</span>
                        <span className="text-[#596273] text-[11px] block">{a.auditorRole}</span>
                      </td>

                      <td className="py-3.5 pr-3 text-[#596273] tabular-nums whitespace-nowrap">
                        {a.submittedAt}
                      </td>

                      <td className="py-3.5 pr-3 font-mono tabular-nums text-[#111827]">
                        {a.totalItemsChecked} / {a.totalItemsCount}
                      </td>

                      <td className="py-3.5 pr-3">
                        {a.baselineAbsentCount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#FDE3E3] text-[#B91C1C] font-mono font-bold text-[12px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#B91C1C]" />
                            {a.baselineAbsentCount} absent
                          </span>
                        ) : (
                          <span className="text-[#166534] font-mono text-[12px]">0</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-3 font-mono text-[#596273]">
                        {a.conditionalAbsentCount}
                      </td>

                      <td className="py-3.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium ${
                            a.status === 'Superseded'
                              ? 'bg-[#F3F4F6] text-[#596273]'
                              : 'bg-[#DDF3E4] text-[#166534]'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>

                      <td className="py-3.5 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/admin/medicine-audit/submissions/${a.id}`);
                          }}
                          className="px-3 py-1 text-[12px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px] hover:bg-[#F9FAFB]"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(filteredAudits.length / pageSize)}
            pageSize={pageSize}
            totalRecords={filteredAudits.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {activeTab === 'pending' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111827]">
              Ambulance Units Not Yet Audited Today ({pendingUnits.length})
            </h2>
            <p className="text-[12px] text-[#596273]">
              Units due or overdue for shift inventory inspection before emergency dispatch.
            </p>
          </div>

          <div className="divide-y divide-[#ECEEF3]">
            {pendingUnits.map((amb) => (
              <div key={amb.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-[#111827]">{amb.id}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#E9EFFC] text-[#1D4ED8] font-semibold text-[11px]">
                    {amb.level}
                  </span>
                  <span className="text-[#596273]">{amb.registrationNumber} · {amb.baseStation}</span>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      amb.lastAuditStatus === 'Overdue'
                        ? 'bg-[#FDE3E3] text-[#B91C1C]'
                        : 'bg-[#FFF1DC] text-[#B45309]'
                    }`}
                  >
                    {amb.lastAuditStatus}
                  </span>

                  <button
                    onClick={() => setEscalatingVehicle(amb.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-white bg-[#111318] hover:bg-[#23242B] rounded-[8px]"
                  >
                    <Send className="w-3 h-3" />
                    <span>Escalate to Lead</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <EscalateDialog
        isOpen={Boolean(escalatingVehicle)}
        onClose={() => setEscalatingVehicle(null)}
        bookingRef={escalatingVehicle || ''}
        onEscalate={handleEscalateSubmit}
      />
    </div>
  );
};
