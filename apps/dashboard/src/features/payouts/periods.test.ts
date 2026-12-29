import { describe, expect, it } from 'vitest';
import { lastFinishedPeriod, mondayOf, presetPeriod } from './periods';
import { parsePercent, bpsToInput } from '@/shared/lib/percent';

describe('payout periods (weeks run Monday–Sunday)', () => {
  it('finds the Monday of a week, also across a new year', () => {
    expect(mondayOf('2027-01-06')).toBe('2027-01-04'); // Wednesday
    expect(mondayOf('2027-01-03')).toBe('2026-12-28'); // Sunday
    expect(mondayOf('2027-01-04')).toBe('2027-01-04'); // Monday itself
  });

  it('gives this week, last week and the last two weeks', () => {
    expect(presetPeriod('thisWeek', '2027-01-06')).toEqual({ from: '2027-01-04', to: '2027-01-10' });
    expect(presetPeriod('lastWeek', '2027-01-06')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(presetPeriod('last2Weeks', '2027-01-06')).toEqual({ from: '2026-12-21', to: '2027-01-03' });
  });

  it('gives this month and last month, February and leap years included', () => {
    expect(presetPeriod('thisMonth', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(presetPeriod('lastMonth', '2027-03-15')).toEqual({ from: '2027-02-01', to: '2027-02-28' });
    expect(presetPeriod('lastMonth', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('picks the last finished period for each settlement frequency', () => {
    expect(lastFinishedPeriod('WEEKLY', '2027-01-06')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(lastFinishedPeriod('BIWEEKLY', '2027-01-06')).toEqual({ from: '2026-12-21', to: '2027-01-03' });
    expect(lastFinishedPeriod('MONTHLY', '2027-01-06')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('commission % input', () => {
  it('reads percent as basis points', () => {
    expect(parsePercent('20')).toBe(2000);
    expect(parsePercent('12,5')).toBe(1250);
    expect(parsePercent('0')).toBe(0);
    expect(bpsToInput(1250)).toBe('12.5');
  });

  it('refuses empty, negative and more than 100 %', () => {
    expect(parsePercent('')).toBeNull();
    expect(parsePercent('-5')).toBeNull();
    expect(parsePercent('100.01')).toBeNull();
  });
});
