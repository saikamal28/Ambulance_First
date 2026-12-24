import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, FileText, ChevronRight, Info } from 'lucide-react';
import { FilterBar, Pagination } from '../../components/data-display/FilterBar';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { TableLoadingSkeleton } from '../../components/feedback/LoadingState';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { Quotation } from '../../types';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

const QUOTATION_COLUMNS: CsvColumn<Quotation>[] = [
  { header: 'Quotation Ref', value: (q) => q.id },
  { header: 'Version', value: (q) => q.version },
  { header: 'Booking Ref', value: (q) => q.bookingId },
  { header: 'Issued', value: (q) => q.issuedDate },
  { header: 'Valid Until', value: (q) => q.validUntil },
  { header: 'Status', value: (q) => q.status },
  { header: 'Customer Decision', value: (q) => q.customerDecision },
  { header: 'Base Fare (INR)', value: (q) => q.baseFare },
  { header: 'Per km (INR)', value: (q) => q.perKmRate },
  { header: 'Distance (km)', value: (q) => q.distanceKm },
  { header: 'Equipment (INR)', value: (q) => q.specializedEquipmentCost },
  { header: 'Crew (INR)', value: (q) => q.crewCost },
  { header: 'Tax (INR)', value: (q) => q.taxAmount },
  { header: 'Total (INR)', value: (q) => q.totalAmount },
];


export const QuotationsListPage: React.FC = () => {
  const navigate = useNavigate();
  const { config } = usePrototype();

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isLoading, setIsLoading] = useState(true);

  const live = useLiveVersion();

  useEffect(() => {
    let isMounted = true;
    mockApi.getQuotations().then((data) => {
      if (isMounted) {
        setQuotations(data);
        setIsLoading(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [config.viewState, live]);

  const filtered = quotations.filter((q) => {
    if (
      searchQuery &&
      !q.id.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !q.bookingId.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    if (statusFilter !== 'all' && q.status !== statusFilter) return false;
    return true;
  });

  const totalRecords = filtered.length;
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Quotations Registry</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
              <Lock className="w-3 h-3 stroke-[1.5]" />
              <span>Read-Only Oversight</span>
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Quotations are authored exclusively by Team Leads; decisions are made by customers.
          </p>
        </div>
      </div>

      {/* Info Notice */}
      <div className="flex items-center gap-2.5 p-3.5 bg-[#FFF8EB] border border-[#FDE68A] rounded-[10px] text-[#92400E] text-[13px]">
        <Info className="w-4 h-4 shrink-0 stroke-[1.5] text-[#B45309]" />
        <span>
          <strong>Commercial Policy:</strong> Administrative accounts have read-only oversight on commercial pricing proposals. Accept or Reject actions cannot be performed from the Admin dashboard.
        </span>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        <FilterBar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search quotation ref (QT-...) or booking ref (AF-...)..."
          filters={[
            {
              key: 'status',
              label: 'Quotation State',
              options: [
                { label: 'Accepted', value: 'Accepted' },
                { label: 'Issued', value: 'Issued' },
                { label: 'Rejected', value: 'Rejected' },
                { label: 'Expired', value: 'Expired' },
              ],
            },
          ]}
          activeFilters={{ status: statusFilter }}
          onFilterChange={(k, v) => {
            if (k === 'status') setStatusFilter(v);
            setCurrentPage(1);
          }}
          onReset={() => {
            setSearchQuery('');
            setStatusFilter('all');
            setCurrentPage(1);
          }}
        >
          <ExportCsvButton fileName={statusFilter === 'all' ? 'quotations' : `quotations-${statusFilter.toLowerCase()}`} rows={filtered} columns={QUOTATION_COLUMNS} />
        </FilterBar>

        {isLoading ? (
          <TableLoadingSkeleton rows={4} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                  <th scope="col" className="pb-3 font-medium">Quotation Ref</th>
                  <th scope="col" className="pb-3 font-medium">Version</th>
                  <th scope="col" className="pb-3 font-medium">Linked Booking</th>
                  <th scope="col" className="pb-3 font-medium">Quoted Total</th>
                  <th scope="col" className="pb-3 font-medium">Quotation Status</th>
                  <th scope="col" className="pb-3 font-medium">Customer Decision</th>
                  <th scope="col" className="pb-3 font-medium">Validity</th>
                  <th scope="col" className="pb-3 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {paginated.map((q) => (
                  <tr
                    key={q.id}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                    onClick={() => navigate(`/admin/quotations/${q.id}`)}
                  >
                    <td className="py-3.5 pr-3">
                      <Link
                        to={`/admin/quotations/${q.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#1257D6] hover:underline font-mono text-[12px] font-semibold"
                      >
                        {q.id}
                      </Link>
                    </td>

                    <td className="py-3.5 pr-3 text-[#596273] font-mono text-[12px]">
                      v{q.version}
                    </td>

                    <td className="py-3.5 pr-3">
                      <Link
                        to={`/admin/bookings/${q.bookingId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#1257D6] hover:underline font-mono text-[12px]"
                      >
                        {q.bookingId}
                      </Link>
                    </td>

                    <td className="py-3.5 pr-3 font-semibold text-[#111827] tabular-nums">
                      ₹{q.totalAmount.toLocaleString('en-IN')}
                    </td>

                    <td className="py-3.5 pr-3">
                      <StatusBadge kind="quotation" value={q.status} />
                    </td>

                    <td className="py-3.5 pr-3 font-medium text-[#111827]">
                      {q.customerDecision}
                    </td>

                    <td className="py-3.5 pr-3 text-[#596273] tabular-nums text-[12px]">
                      Until {q.validUntil}
                    </td>

                    <td className="py-3.5 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/admin/quotations/${q.id}`);
                        }}
                        className="px-3 py-1 text-[12px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px] hover:bg-[#F9FAFB] transition-colors"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalPages={Math.ceil(totalRecords / pageSize)}
          pageSize={pageSize}
          totalRecords={totalRecords}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </div>
  );
};
