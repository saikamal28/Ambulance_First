import { apiMe, updateApiMe } from '../../../shared/opsServer';

export type TrendPeriod = 'today' | '7d' | '30d' | 'custom';

export type CustomTrendRange = {
  start: string;
  end: string;
};

type DatedPoint = {
  date: string;
};

/** The range the dashboard opens with: chosen in Profile and stored with the account. */
export function defaultTrendPeriod(): '7d' | '30d' {
  return apiMe()?.preferences?.dashboardRange ?? '7d';
}

export async function saveDefaultTrendPeriod(period: '7d' | '30d') {
  await updateApiMe({ dashboardRange: period });
}

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDayValue(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    return null;
  }

  return timestamp;
}

function formatDate(value: string): string {
  const timestamp = utcDayValue(value);
  if (timestamp === null) return value;

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(timestamp).replace('.', '');
}

export function filterTrendPoints<T extends DatedPoint>(
  points: readonly T[],
  period: TrendPeriod,
  range?: CustomTrendRange
): T[] {
  const validPoints = points
    .filter((point) => utcDayValue(point.date) !== null)
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date));

  if (period === 'custom') {
    if (!range) return [];
    const start = utcDayValue(range.start);
    const end = utcDayValue(range.end);
    if (start === null || end === null || start > end) return [];
    return validPoints.filter((point) => point.date >= range.start && point.date <= range.end);
  }

  if (period === 'today') {
    const latestDate = validPoints.at(-1)?.date;
    return latestDate ? validPoints.filter((point) => point.date === latestDate) : [];
  }

  const windowDays = period === '7d' ? 7 : period === '30d' ? 30 : null;
  if (windowDays === null) return [];

  const latestTimestamp = validPoints.length ? utcDayValue(validPoints.at(-1)!.date) : null;
  if (latestTimestamp === null) return [];

  const startDate = new Date(latestTimestamp - (windowDays - 1) * DAY_MS).toISOString().slice(0, 10);
  return validPoints.filter((point) => point.date >= startDate);
}

export function getTrendPeriodLabel(period: TrendPeriod, range?: CustomTrendRange): string {
  switch (period) {
    case 'today':
      return 'Latest day';
    case '7d':
      return 'Last 7 days';
    case '30d':
      return 'Last 30 days';
    case 'custom':
      if (!range || utcDayValue(range.start) === null || utcDayValue(range.end) === null || range.start > range.end) {
        return 'Custom range';
      }
      return `Custom range: ${formatDate(range.start)} – ${formatDate(range.end)}`;
    default:
      return 'Selected range';
  }
}

export function getTrendCoverageMessage<T extends DatedPoint>(
  points: readonly T[],
  period: TrendPeriod,
  range?: CustomTrendRange
): string | null {
  if (points.length === 0) return 'No bookings data for this range.';

  let expectedDays: number;
  if (period === 'today') {
    expectedDays = 1;
  } else if (period === '7d') {
    expectedDays = 7;
  } else if (period === '30d') {
    expectedDays = 30;
  } else if (period === 'custom' && range) {
    const start = utcDayValue(range.start);
    const end = utcDayValue(range.end);
    if (start === null || end === null || start > end) return 'Choose a valid date range to view trend data.';
    expectedDays = Math.floor((end - start) / DAY_MS) + 1;
  } else {
    return 'Choose a valid date range to view trend data.';
  }

  if (points.length >= expectedDays) return null;
  const dayWord = points.length === 1 ? 'day' : 'days';
  return `Showing ${points.length} of ${expectedDays} ${dayWord} with data for this range.`;
}
