import React from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { THEMES, useTheme } from '../../../app/theme/ThemeProvider';
import { Card, CardHeader } from '../../../components/ui/Card';
import { StatusPill } from '../../../components/ui/StatusPill';

const sampleData = [
  { day: 'Mon', calls: 22, verifications: 15, quotes: 11, allocations: 7, care: 4 },
  { day: 'Tue', calls: 29, verifications: 19, quotes: 13, allocations: 8, care: 5 },
  { day: 'Wed', calls: 18, verifications: 14, quotes: 10, allocations: 6, care: 4 },
  { day: 'Thu', calls: 34, verifications: 23, quotes: 17, allocations: 11, care: 8 },
  { day: 'Fri', calls: 26, verifications: 18, quotes: 14, allocations: 9, care: 6 },
];
const chartColors = {
  light: ['#2563EB', '#0F766E', '#B45309', '#7C3AED', '#BE185D'],
  dark: ['#60A5FA', '#2DD4BF', '#FBBF24', '#A78BFA', '#F472B6'],
};

export const ThemePreviewPage: React.FC = () => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-6 pb-10 text-fg">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Developer preview</p>
        <h1 className="mt-1 text-2xl font-bold">Operations theme preview</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Check shell navigation, component contrast, focus states, and chart colors.
        </p>
      </header>

      <Card>
        <CardHeader title="Choose a palette" subtitle="The workspace sidebar is visible alongside this preview." />
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {THEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setTheme(option.id)}
              aria-pressed={theme === option.id}
              data-theme={option.id}
              className={`rounded-xl border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                theme === option.id ? 'border-primary ring-2 ring-primary/30' : 'border-line'
              }`}
            >
              <span className="mb-2 flex h-10 overflow-hidden rounded border border-line">
                <span className="w-1/3 bg-sidebar" />
                <span className="flex-1 bg-app-bg p-1">
                  <span className="block h-full rounded border border-line bg-surface">
                    <span className="m-1 block h-1 w-1/2 rounded bg-primary" />
                  </span>
                </span>
              </span>
              <span className="block text-xs font-semibold text-fg">{option.name}</span>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-4">
          <CardHeader title="Status indicators" subtitle="Every state includes a text label and shape." />
          <div className="flex flex-wrap gap-2">
            <StatusPill label="Urgent" variant="danger" />
            <StatusPill label="Waiting" variant="warning" />
            <StatusPill label="Ready" variant="success" />
            <StatusPill label="In review" variant="info" />
            <StatusPill label="Routine" variant="neutral" />
          </div>
        </Card>

        <Card className="space-y-4">
          <CardHeader title="Buttons and input" subtitle="Primary, secondary, disabled, and focused controls." />
          <div className="flex flex-wrap gap-2">
            <button className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus">
              Primary action
            </button>
            <button className="min-h-10 rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-fg">
              Secondary
            </button>
            <button disabled className="min-h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary opacity-50">
              Disabled
            </button>
          </div>
          <label className="block text-sm font-medium text-fg" htmlFor="theme-preview-input">Search label</label>
          <input
            id="theme-preview-input"
            className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base text-fg placeholder:text-fg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            placeholder="Search bookings"
          />
        </Card>
      </div>

      <Card>
        <CardHeader title="Operations table" subtitle="Clear table head, borders, hover, and status text." />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-app-bg text-xs uppercase tracking-wide text-fg-muted">
              <tr>
                <th className="border-b border-line px-3 py-2">Reference</th>
                <th className="border-b border-line px-3 py-2">Patient</th>
                <th className="border-b border-line px-3 py-2">Queue</th>
                <th className="border-b border-line px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr className="hover:bg-surface-hover">
                <td className="border-b border-line px-3 py-3 font-mono">AF-2048</td>
                <td className="border-b border-line px-3 py-3">Anita Rao</td>
                <td className="border-b border-line px-3 py-3">Quotation</td>
                <td className="border-b border-line px-3 py-3"><StatusPill label="Ready" variant="success" /></td>
              </tr>
              <tr className="hover:bg-surface-hover">
                <td className="border-b border-line px-3 py-3 font-mono">AF-2051</td>
                <td className="border-b border-line px-3 py-3">Mohammed Khan</td>
                <td className="border-b border-line px-3 py-3">Verification</td>
                <td className="border-b border-line px-3 py-3"><StatusPill label="Waiting" variant="warning" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Colorblind-safe chart series" subtitle="Blue, teal, amber, purple, and rose with axis labels." />
        <div className="mt-4 h-64 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sampleData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
              <XAxis dataKey="day" stroke="var(--fg-muted)" />
              <YAxis stroke="var(--fg-muted)" />
              <Tooltip />
              <Legend />
              <Bar dataKey="calls" name="Calls" fill={chartColors[theme === 'graphite-dark' ? 'dark' : 'light'][0]} radius={[4, 4, 0, 0]} />
              <Bar dataKey="verifications" name="Verifications" fill={chartColors[theme === 'graphite-dark' ? 'dark' : 'light'][1]} />
              <Bar dataKey="quotes" name="Quotes" fill={chartColors[theme === 'graphite-dark' ? 'dark' : 'light'][2]} />
              <Bar dataKey="allocations" name="Allocations" fill={chartColors[theme === 'graphite-dark' ? 'dark' : 'light'][3]} />
              <Bar dataKey="care" name="Care bookings" fill={chartColors[theme === 'graphite-dark' ? 'dark' : 'light'][4]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
