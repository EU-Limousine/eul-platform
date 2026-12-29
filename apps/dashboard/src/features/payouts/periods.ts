import type { SettlementPeriod } from '@eul/api-client';

/** A period of Copenhagen calendar days, both inclusive (YYYY-MM-DD). */
export interface Period {
  from: string;
  to: string;
}

export const PRESETS = ['thisWeek', 'lastWeek', 'last2Weeks', 'thisMonth', 'lastMonth'] as const;
export type Preset = (typeof PRESETS)[number];

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: string, days: number) => {
  const x = d(date);
  x.setUTCDate(x.getUTCDate() + days);
  return iso(x);
};

/** Monday of the week that contains `date` (weeks run Monday–Sunday in Denmark). */
export function mondayOf(date: string): string {
  const weekday = (d(date).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(date, -weekday);
}

/** Calendar maths only: `today` is Copenhagen's date (copenhagenToday()). */
export function presetPeriod(preset: Preset, today: string): Period {
  const monday = mondayOf(today);
  const first = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case 'thisWeek':
      return { from: monday, to: addDays(monday, 6) };
    case 'lastWeek':
      return { from: addDays(monday, -7), to: addDays(monday, -1) };
    case 'last2Weeks':
      return { from: addDays(monday, -14), to: addDays(monday, -1) };
    case 'thisMonth': {
      const next = d(first);
      next.setUTCMonth(next.getUTCMonth() + 1);
      return { from: first, to: addDays(iso(next), -1) };
    }
    case 'lastMonth': {
      const start = d(first);
      start.setUTCMonth(start.getUTCMonth() - 1);
      return { from: iso(start), to: addDays(first, -1) };
    }
  }
}

/** The last finished period for a settlement frequency: what is normally paid out now. */
export function lastFinishedPeriod(period: SettlementPeriod, today: string): Period {
  if (period === 'WEEKLY') return presetPeriod('lastWeek', today);
  if (period === 'BIWEEKLY') return presetPeriod('last2Weeks', today);
  return presetPeriod('lastMonth', today);
}
