import React from 'react';
import { Search, RotateCcw, Filter } from 'lucide-react';

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterConfig {
  key: string;
  label: string;
  options: FilterOption[];
}

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchPlaceholder?: string;
  filters?: FilterConfig[];
  activeFilters?: Record<string, string>;
  onFilterChange?: (key: string, value: string) => void;
  onReset?: () => void;
  children?: React.ReactNode;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  filters = [],
  activeFilters = {},
  onFilterChange,
  onReset,
  children,
}) => {
  const hasActiveFilters =
    Boolean(searchQuery) || Object.values(activeFilters).some((v) => v !== '' && v !== 'all');

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 sm:min-w-[280px]">
        {/* Search Input */}
        <div className="relative flex-1 sm:max-w-[280px]">
          <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 stroke-[1.5]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-3 py-1.5 text-[13px] rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] placeholder:text-[#667085] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        {/* Dynamic Select Filters */}
        {filters.map((f) => (
          <div key={f.key} className="relative">
            <select
              aria-label={`Filter by ${f.label}`}
              value={activeFilters[f.key] || 'all'}
              onChange={(e) => onFilterChange && onFilterChange(f.key, e.target.value)}
              className="appearance-none pl-3 pr-7 py-1.5 text-[13px] rounded-[8px] border border-[#D9DDE5] bg-white text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer"
            >
              <option value="all">All {f.label}</option>
              {f.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] text-[10px]">
              ▼
            </div>
          </div>
        ))}

        {/* Reset button */}
        {hasActiveFilters && onReset && (
          <button
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12px] font-medium text-[#596273] hover:text-[#111827] bg-[#F3F4F6] rounded-[8px] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
};

export const Pagination: React.FC<{
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalRecords: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}> = ({
  currentPage,
  totalPages,
  pageSize,
  totalRecords,
  onPageChange,
  onPageSizeChange,
}) => {
  const start = totalRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalRecords);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 px-4 border-t border-[#ECEEF3] text-[13px] text-[#596273]">
      <div className="flex items-center gap-3">
        <span>
          Showing <strong className="font-semibold text-[#111827]">{start}</strong>–
          <strong className="font-semibold text-[#111827]">{end}</strong> of{' '}
          <strong className="font-semibold text-[#111827]">{totalRecords}</strong> records
        </span>

        {onPageSizeChange && (
          <div className="flex items-center gap-1.5 pl-3 border-l border-[#ECEEF3]">
            <span className="text-[12px]">Rows:</span>
            <select
              aria-label="Rows"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="text-[12px] rounded-[6px] border border-[#D9DDE5] bg-white px-2 py-0.5 text-[#374151]"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="px-3 py-1 text-[12px] font-medium rounded-[8px] border border-[#ECEEF3] bg-white text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Previous
        </button>
        <span className="text-[12px] tabular-nums font-medium text-[#111827]">
          {currentPage} / {Math.max(totalPages, 1)}
        </span>
        <button
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="px-3 py-1 text-[12px] font-medium rounded-[8px] border border-[#ECEEF3] bg-white text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Next
        </button>
      </div>
    </div>
  );
};
