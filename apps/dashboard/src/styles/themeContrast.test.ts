import { describe, expect, it } from 'vitest';

const palettes = {
  'Ops Navy': {
    appBg: '#F1F5F9', surface: '#FFFFFF', lineStrong: '#64748B', fg: '#0F1B2A',
    fgMuted: '#475569', primary: '#0F766E', onPrimary: '#FFFFFF',
    sidebarBg: '#0F2A43', sidebarFg: '#D6E2EE', sidebarMuted: '#9DB3C8',
    sidebarActiveBg: '#1C4466', sidebarActiveFg: '#FFFFFF',
    danger: '#B42318', dangerSoft: '#FEE4E2', warning: '#92400E', warningSoft: '#FEF3C7',
    success: '#047857', successSoft: '#D1FAE5', info: '#1D4ED8', infoSoft: '#DBEAFE',
  },
  'Clear Light': {
    appBg: '#F8FAFC', surface: '#FFFFFF', lineStrong: '#64748B', fg: '#0F172A',
    fgMuted: '#475569', primary: '#0F766E', onPrimary: '#FFFFFF',
    sidebarBg: '#FFFFFF', sidebarFg: '#1E293B', sidebarMuted: '#475569',
    sidebarActiveBg: '#E0F2F1', sidebarActiveFg: '#0B5D56',
    danger: '#B42318', dangerSoft: '#FEE4E2', warning: '#92400E', warningSoft: '#FEF3C7',
    success: '#047857', successSoft: '#D1FAE5', info: '#1D4ED8', infoSoft: '#DBEAFE',
  },
  'Graphite Dark': {
    appBg: '#0F172A', surface: '#182236', lineStrong: '#6B7F99', fg: '#E8EEF6',
    fgMuted: '#A3B1C2', primary: '#2DD4BF', onPrimary: '#06231F',
    sidebarBg: '#0B1220', sidebarFg: '#D5DEE9', sidebarMuted: '#93A4B8',
    sidebarActiveBg: '#1E2A3F', sidebarActiveFg: '#FFFFFF',
    danger: '#FDA29B', dangerSoft: '#4A1D1A', warning: '#FCD34D', warningSoft: '#45300A',
    success: '#6EE7B7', successSoft: '#0B3B2B', info: '#93C5FD', infoSoft: '#172E5A',
  },
  'High Contrast': {
    appBg: '#FFFFFF', surface: '#FFFFFF', lineStrong: '#000000', fg: '#000000',
    fgMuted: '#333333', primary: '#0047AB', onPrimary: '#FFFFFF',
    sidebarBg: '#000000', sidebarFg: '#FFFFFF', sidebarMuted: '#D0D0D0',
    sidebarActiveBg: '#FFD400', sidebarActiveFg: '#000000',
    danger: '#A40000', dangerSoft: '#FFE0E0', warning: '#7A3E00', warningSoft: '#FFF0CC',
    success: '#005A2B', successSoft: '#D6F5E3', info: '#0047AB', infoSoft: '#DCE8FF',
  },
} as const;

function linearize(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const channels = hex.match(/[0-9a-f]{2}/gi)?.map((channel) => parseInt(channel, 16)) ?? [];
  const [red, green, blue] = channels.map(linearize);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('operations theme contrast', () => {
  for (const [name, palette] of Object.entries(palettes)) {
    it(`${name} meets required text and border contrast`, () => {
      const textPairs: Array<[string, string, string]> = [
        ['foreground on app background', palette.fg, palette.appBg],
        ['foreground on surface', palette.fg, palette.surface],
        ['muted foreground on surface', palette.fgMuted, palette.surface],
        ['on-primary on primary', palette.onPrimary, palette.primary],
        ['sidebar foreground on sidebar', palette.sidebarFg, palette.sidebarBg],
        ['sidebar muted on sidebar', palette.sidebarMuted, palette.sidebarBg],
        ['active sidebar foreground on active background', palette.sidebarActiveFg, palette.sidebarActiveBg],
        ['danger status text on soft background', palette.danger, palette.dangerSoft],
        ['warning status text on soft background', palette.warning, palette.warningSoft],
        ['success status text on soft background', palette.success, palette.successSoft],
        ['info status text on soft background', palette.info, palette.infoSoft],
      ];

      for (const [description, foreground, background] of textPairs) {
        expect(contrast(foreground, background), `${description}: ${name}`).toBeGreaterThanOrEqual(4.5);
      }

      expect(contrast(palette.lineStrong, palette.surface), `strong border: ${name}`).toBeGreaterThanOrEqual(3);
    });
  }
});
