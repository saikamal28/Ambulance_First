// Turns the rows an Admin page is showing into a CSV file the browser downloads.
// Nothing is sent anywhere: the file is built from data already on screen.

import { looksLikeUuid } from '../../shared/displayId';

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

const cell = (v: string | number | boolean | null | undefined): string => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Same rule as the screens: a database UUID is never shown.
  if (looksLikeUuid(s)) return '';
  // Stop spreadsheet apps from running a cell as a formula (CSV injection).
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const lines = [columns.map((c) => cell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(c.value(row))).join(','));
  return lines.join('\r\n');
}

/** Today's date in IST as YYYY-MM-DD, for file names. */
export const istDate = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export function downloadCsv<T>(baseName: string, rows: readonly T[], columns: readonly CsvColumn<T>[]): void {
  // BOM so Excel reads the ₹ sign and Indian names correctly.
  const blob = new Blob(['\uFEFF', toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}-${istDate()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
