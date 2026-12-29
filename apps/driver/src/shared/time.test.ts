import { describe, expect, it } from 'vitest';
import { clockOffset, formatCountdown, formatPickup, secondsLeft } from './time';

describe('driver app time', () => {
  it('shows pickups in Copenhagen time, also across daylight saving', () => {
    expect(formatPickup('2027-01-04T09:00:00Z')).toBe('Mon 4 Jan, 10:00');
    expect(formatPickup('2027-03-28T09:00:00Z')).toBe('Sun 28 Mar, 11:00'); // CEST from that morning
    expect(formatPickup('2027-10-31T09:00:00Z')).toBe('Sun 31 Oct, 10:00'); // back to CET
  });

  it('counts down with the server clock, not the phone clock', () => {
    // The phone is 2 minutes slow: server says 10:00:00 when the phone says 09:58:00.
    const offset = clockOffset('2027-01-04T10:00:00Z', Date.parse('2027-01-04T09:58:00Z'));
    expect(offset).toBe(120_000);
    expect(secondsLeft('2027-01-04T10:01:30Z', offset, Date.parse('2027-01-04T09:58:00Z'))).toBe(90);
    expect(secondsLeft('2027-01-04T10:01:30Z', offset, Date.parse('2027-01-04T10:00:00Z'))).toBe(0);
  });

  it('formats the countdown', () => {
    expect(formatCountdown(75)).toBe('1:15');
    expect(formatCountdown(5)).toBe('0:05');
    expect(formatCountdown(3725)).toBe('1:02:05');
  });
});
