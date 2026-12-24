import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Send, ExternalLink, ArrowLeft, ShieldAlert } from 'lucide-react';
import { FilterBar } from '../../components/data-display/FilterBar';
import { EscalateDialog } from '../../components/feedback/ConfirmDialog';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { OperationalException } from '../../types';
import { escalateToOperations } from '../../lib/escalate';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const EXCEPTION_COLUMNS: CsvColumn<OperationalException>[] = [
  { header: 'Severity', value: (e) => e.severity },
  { header: 'Category', value: (e) => e.category },
  { header: 'Target', value: (e) => e.targetRef },
  { header: 'Created', value: (e) => e.createdTime },
  { header: 'Owner Role', value: (e) => e.responsibleRole },
  { header: 'Resolution', value: (e) => e.resolutionState },
  { header: 'Summary', value: (e) => e.summary },
];


export const ExceptionsQueuePage: React.FC = () => {
  const { config, showToast } = usePrototype();
  const [exceptions, setExceptions] = useState<OperationalException[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [escalatingRef, setEscalatingRef] = useState<string | null>(null);

  const live = useLiveVersion();

  useEffect(() => {
    mockApi.getExceptions().then((data) => setExceptions(data));
  }, [live]);

  const handleEscalate = async (role: string, note: string) => {
    if (!escalatingRef) return;
    await escalateToOperations(escalatingRef, role, note, 'Exception escalated again by admin');
    void mockApi.getExceptions().then(setExceptions);
    showToast({
      type: 'success',
      title: 'Exception Escalated',
      message: `Escalated ${escalatingRef} to ${role}. It is in the Operations exceptions queue.`,
    });
    setEscalatingRef(null);
  };

  const filtered = exceptions.filter(
    (e) =>
      !searchQuery ||
      e.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.targetRef.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to="/admin/audit"
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">
            Operational Exceptions Queue
          </h1>
          <p className="text-[13px] text-[#596273]">
            Open problems raised on bookings and vehicles.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-4 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
        <p className="text-[12.5px] text-[#596273] leading-relaxed">
          <strong className="text-[#111827]">Admin is oversight only.</strong> Admin watches and
          escalates; an exception is resolved by the role that owns it (Operations, Fleet, or Care
          Coordination). Admin cannot close, resolve or rewrite an exception record.
        </p>
      </div>

      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search exception category or target reference..."
          onReset={() => setSearchQuery('')}
        >
          <ExportCsvButton fileName="exceptions" rows={filtered} columns={EXCEPTION_COLUMNS} />
        </FilterBar>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                <th className="pb-3 font-medium">Severity</th>
                <th className="pb-3 font-medium">Category</th>
                <th className="pb-3 font-medium">Target Record</th>
                <th className="pb-3 font-medium">Created Time</th>
                <th className="pb-3 font-medium">Owner Role</th>
                <th className="pb-3 font-medium">Resolution State</th>
                <th className="pb-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3]">
              {filtered.map((ex) => (
                <tr key={ex.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold uppercase ${
                        ex.severity === 'Critical' || ex.severity === 'High'
                          ? 'bg-[#FDE3E3] text-[#B91C1C]'
                          : 'bg-[#FFF1DC] text-[#B45309]'
                      }`}
                    >
                      {ex.severity}
                    </span>
                  </td>
                  <td className="py-3.5 pr-3 font-semibold text-[#111827]">
                    {ex.category}
                  </td>
                  <td className="py-3.5 pr-3 font-mono text-[12px]">
                    {ex.targetRef ? (
<Link
                      to={ex.targetRef.startsWith('AF') ? `/admin/bookings/${ex.targetRef}` : `/admin/fleet/${ex.targetRef}`}
                      className="text-[#1257D6] hover:underline"
                    >
                      {ex.targetRef}
                    </Link>
) : <span className="text-[#596273]">-</span>}
                  </td>
                  <td className="py-3.5 pr-3 text-[#596273] tabular-nums text-[12px]">
                    {ex.createdTime}
                  </td>
                  <td className="py-3.5 pr-3 text-[#111827]">{ex.responsibleRole}</td>
                  <td className="py-3.5 pr-3">
                    <span className="px-2 py-0.5 rounded-[4px] bg-[#EEF0F4] text-[#4B5563] text-[11px] font-medium">
                      {ex.resolutionState}
                    </span>
                  </td>
                  <td className="py-3.5 text-right">
                    <button
                      onClick={() => setEscalatingRef(ex.targetRef || ex.id)}
                      className="px-3 py-1 text-[12px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px] hover:bg-[#F9FAFB]"
                    >
                      Escalate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {escalatingRef && (
        <EscalateDialog
          isOpen={Boolean(escalatingRef)}
          onClose={() => setEscalatingRef(null)}
          bookingRef={escalatingRef}
          onEscalate={handleEscalate}
        />
      )}
    </div>
  );
};
