import { expect, test } from 'vitest';
import { isAvailableNow } from '../../shared/adminMetrics';
import { daysUntil, expiresWithin } from './verificationStore';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test('an unavailable ambulance is not counted as available', () => {
  expect(isAvailableNow('available')).toBe(true);
  expect(isAvailableNow('unavailable')).toBe(false);
});

test('the licence filter uses the real expiry date', () => {
  expect(expiresWithin(inDays(10), 30)).toBe(true);
  expect(expiresWithin(inDays(60), 30)).toBe(false);
  expect(expiresWithin(undefined, 30)).toBe(false);
  expect(daysUntil(undefined)).toBeNull();
});
