import { describe, expect, it } from 'vitest';
import { toCsv } from './exportCsv';

describe('toCsv', () => {
  const cols = [
    { header: 'Ref', value: (r: { ref: string; amt?: number; note?: string }) => r.ref },
    { header: 'Amount', value: (r: { ref: string; amt?: number; note?: string }) => r.amt },
    { header: 'Note', value: (r: { ref: string; amt?: number; note?: string }) => r.note },
  ];

  it('quotes commas, quotes and new lines', () => {
    expect(toCsv([{ ref: 'AF-2026-000001', amt: 1500, note: 'Hyderabad, "Gate 2"\nleft' }], cols)).toBe(
      'Ref,Amount,Note\r\nAF-2026-000001,1500,"Hyderabad, ""Gate 2""\nleft"',
    );
  });

  it('leaves missing values empty and keeps negative numbers', () => {
    expect(toCsv([{ ref: 'X', amt: -20 }], cols)).toBe('Ref,Amount,Note\r\nX,-20,');
  });

  it('stops formulas and hides database ids', () => {
    expect(toCsv([{ ref: '=HYPERLINK("x")', note: '3f2b8c1e-1d2a-4b5c-9d8e-0a1b2c3d4e5f' }], cols)).toBe(
      'Ref,Amount,Note\r\n"\'=HYPERLINK(""x"")",,',
    );
  });
});
