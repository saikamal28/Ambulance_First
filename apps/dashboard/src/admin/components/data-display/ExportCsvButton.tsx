import React from 'react';
import { Download } from 'lucide-react';
import { downloadCsv, type CsvColumn } from '../../lib/exportCsv';

interface Props<T> {
  /** File name without date or extension, e.g. "bookings". */
  fileName: string;
  rows: readonly T[];
  columns: readonly CsvColumn<T>[];
  label?: string;
}

/** Downloads the rows currently shown (after filters) as a CSV file. */
export function ExportCsvButton<T>({ fileName, rows, columns, label = 'Export CSV' }: Props<T>) {
  const empty = rows.length === 0;
  return (
    <button
      type="button"
      disabled={empty}
      onClick={() => downloadCsv(fileName, rows, columns)}
      title={empty ? 'Nothing to export with the current filters' : `Download ${rows.length} row${rows.length === 1 ? '' : 's'} as CSV`}
      className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#D9DDE5] hover:bg-[#F9FAFB] disabled:opacity-50 disabled:cursor-not-allowed text-[#111827] text-[13px] font-medium rounded-[8px] transition-colors shadow-xs self-start sm:self-auto"
    >
      <Download className="w-4 h-4 stroke-[1.5]" />
      <span>{label}{empty ? '' : ` (${rows.length})`}</span>
    </button>
  );
}
