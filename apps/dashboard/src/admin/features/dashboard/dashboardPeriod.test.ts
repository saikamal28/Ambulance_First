import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  filterTrendPoints,
  getTrendCoverageMessage,
  getTrendPeriodLabel,
  type TrendPeriod,
} from './dashboardPeriod.ts';

const points = [
  { date: '2026-10-24', day: 'Oct 24', bookings: 10 },
  { date: '2026-10-25', day: 'Oct 25', bookings: 20 },
  { date: '2026-10-26', day: 'Oct 26', bookings: 30 },
  { date: '2026-10-27', day: 'Oct 27', bookings: 40 },
  { date: '2026-10-28', day: 'Oct 28', bookings: 50 },
  { date: '2026-10-29', day: 'Oct 29', bookings: 60 },
  { date: '2026-10-30', day: 'Oct 30', bookings: 70 },
];

const customRange = { start: '2026-10-25', end: '2026-10-27' };

test('today uses the latest date with data', () => {
  assert.deepEqual(filterTrendPoints(points, 'today'), [points[6]]);
});

test('seven-day window includes the latest seven calendar days', () => {
  assert.deepEqual(filterTrendPoints(points, '7d'), points);
});

test('thirty-day window discloses incomplete coverage', () => {
  assert.deepEqual(filterTrendPoints(points, '30d'), points);
  assert.equal(
    getTrendCoverageMessage(points, '30d'),
    'Showing 7 of 30 days with data for this range.'
  );
});

test('custom window includes both boundary dates', () => {
  assert.deepEqual(filterTrendPoints(points, 'custom', customRange), points.slice(1, 4));
});

test('invalid and reversed custom windows return no data', () => {
  assert.deepEqual(filterTrendPoints(points, 'custom', { start: '2026-02-31', end: '2026-10-30' }), []);
  assert.deepEqual(filterTrendPoints(points, 'custom', { start: '2026-10-30', end: '2026-10-24' }), []);
});

test('period label follows the selected custom window', () => {
  assert.equal(getTrendPeriodLabel('custom', customRange), 'Custom range: 25 Oct 2026 – 27 Oct 2026');
});

test('unknown period values are treated as an empty range', () => {
  assert.deepEqual(filterTrendPoints(points, 'future' as TrendPeriod), []);
});
