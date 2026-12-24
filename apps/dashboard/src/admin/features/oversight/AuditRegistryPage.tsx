import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, X, ChevronRight, Filter, Search, FileText } from 'lucide-react';
import { FilterBar, Pagination } from '../../components/data-display/FilterBar';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { EmptyState } from '../../components/feedback/FeedbackStates';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { AuditLog } from '../../types';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const LOG_COLUMNS: CsvColumn<AuditLog>[] = [
  { header: 'Timestamp', value: (l) => l.timestamp },
  { header: 'Actor', value: (l) => l.actorName },
  { header: 'Actor Role', value: (l) => l.actorRole },
  { header: 'Action', value: (l) => l.action },
  { header: 'Target', value: (l) => l.targetRef },
  { header: 'Outcome', value: (l) => l.outcome },
  { header: 'Changes', value: (l) => (l.diffSummary ?? []).map((d) => `${d.field}: ${d.before} -> ${d.after}`).join('; ') },
];


export const AuditRegistryPage: React.FC = () => {
  const { config } = usePrototype();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const live = useLiveVersion();

  useEffect(() => {
    mockApi.getAuditLogs().then((data) => setLogs(data));
  }, [config.viewState, live]);

  // If Audit Source is disabled
  if (!config.features.auditSource) {
    return (
      <EmptyState
        title="Audit Source Not Available Yet"
        description="The cryptographic tamper-evident audit ledger stream is not configured for this environment."
        icon={<ShieldCheck className="w-6 h-6 stroke-[1.5]" />}
      />
    );
  }

  const filtered = logs.filter((l) => {
    if (
      searchQuery &&
      !l.action.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !l.actorName.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !l.targetRef.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Audit Trail &amp; System Events</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
              <Lock className="w-3 h-3 stroke-[1.5]" />
              <span>Immutable Ledger (No Edit/Delete)</span>
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Append-only security log recording administrative modifications, state transitions, and access gates.
          </p>
        </div>

        <Link
          to="/admin/audit/exceptions"
          className="text-[13px] font-medium text-[#1257D6] hover:underline self-start sm:self-auto"
        >
          View Exceptions Queue →
        </Link>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search action, actor, or target reference..."
          onReset={() => setSearchQuery('')}
        >
          <ExportCsvButton fileName="audit-trail" rows={filtered} columns={LOG_COLUMNS} />
        </FilterBar>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                <th scope="col" className="pb-3 font-medium">Timestamp</th>
                <th scope="col" className="pb-3 font-medium">Actor</th>
                <th scope="col" className="pb-3 font-medium">Action Performed</th>
                <th scope="col" className="pb-3 font-medium">Target Reference</th>
                <th scope="col" className="pb-3 font-medium">Outcome</th>
                <th scope="col" className="pb-3 font-medium text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3]">
              {filtered.map((log) => (
                <tr
                  key={log.id}
                  className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                  onClick={() => setSelectedLog(log)}
                >
                  <td className="py-3.5 pr-3 text-[#596273] font-mono text-[12px] tabular-nums whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="py-3.5 pr-3">
                    <div className="font-semibold text-[#111827]">{log.actorName}</div>
                    <div className="text-[11px] text-[#596273]">{log.actorRole}</div>
                  </td>
                  <td className="py-3.5 pr-3 font-mono text-[12px] text-[#111827] font-medium">
                    {log.action}
                  </td>
                  <td className="py-3.5 pr-3 font-mono text-[12px] text-[#1257D6]">
                    {log.targetRef}
                  </td>
                  <td className="py-3.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium ${
                        log.outcome === 'Success'
                          ? 'bg-[#DDF3E4] text-[#166534]'
                          : 'bg-[#FDE3E3] text-[#B91C1C]'
                      }`}
                    >
                      {log.outcome}
                    </span>
                  </td>
                  <td className="py-3.5 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLog(log);
                      }}
                      className="px-3 py-1 text-[12px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px] hover:bg-[#F9FAFB]"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={currentPage}
          totalPages={1}
          pageSize={pageSize}
          totalRecords={filtered.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Audit Detail Drawer */}
      {selectedLog && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-end bg-[#111827]/40 backdrop-blur-[2px]"
        >
          <div className="bg-white h-full w-full max-w-[460px] shadow-[0_8px_24px_rgba(17,24,39,0.16)] p-6 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#1257D6]" />
                  <h3 className="text-[16px] font-semibold text-[#111827]">
                    Audit Event Details
                  </h3>
                </div>
                <button
                  aria-label="Close"
                  onClick={() => setSelectedLog(null)}
                  className="p-1 text-[#667085] hover:text-[#111827] rounded"
                >
                  <X className="w-5 h-5 stroke-[1.5]" />
                </button>
              </div>

              <div className="my-4 space-y-3 text-[13px]">
                <div>
                  <span className="text-[#596273] text-[12px] block">Action:</span>
                  <span className="font-mono font-semibold text-[#111827]">{selectedLog.action}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Actor:</span>
                  <span className="font-medium text-[#111827]">
                    {selectedLog.actorName} ({selectedLog.actorRole})
                  </span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Target Identifier:</span>
                  <span className="font-mono text-[#1257D6]">{selectedLog.targetRef}</span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Correlation ID:</span>
                  <span className="font-mono text-[12px] text-[#4B5563] bg-[#F1F5FD] px-2 py-0.5 rounded">
                    {selectedLog.correlationId}
                  </span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Recorded Timestamp:</span>
                  <span className="tabular-nums text-[#111827]">{selectedLog.timestamp}</span>
                </div>
              </div>

              {/* Before/After Diff */}
              {selectedLog.diffSummary && (
                <div className="mt-5 pt-4 border-t border-[#ECEEF3]">
                  <h4 className="text-[13px] font-semibold text-[#111827] mb-2">
                    State Change Diff (Before vs After)
                  </h4>
                  <div className="space-y-2">
                    {selectedLog.diffSummary.map((diff, i) => (
                      <div key={i} className="p-3 bg-[#F8FAFC] rounded-[8px] border border-[#ECEEF3] text-[12px]">
                        <div className="font-mono font-semibold text-[#111827]">{diff.field}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[#B91C1C] line-through">{diff.before}</span>
                          <span className="text-[#667085]">→</span>
                          <span className="text-[#166534] font-medium">{diff.after}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#ECEEF3] flex justify-end">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-[13px] font-medium bg-[#111318] text-white rounded-[8px]"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
