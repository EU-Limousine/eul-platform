import { describe, expect, it } from 'vitest';
import { describeMinutes, describeSeconds } from './durations';

describe('durations', () => {
  it('reads seconds', () => {
    expect(describeSeconds(45)).toBe('45 s');
    expect(describeSeconds(600)).toBe('10 min');
    expect(describeSeconds(150)).toBe('2 min 30 s');
  });

  it('reads minutes', () => {
    expect(describeMinutes(10)).toBe('10 min');
    expect(describeMinutes(60)).toBe('1 h');
    expect(describeMinutes(1440)).toBe('1 day');
    expect(describeMinutes(1530)).toBe('1 day 1 h 30 min');
    expect(describeMinutes(2880)).toBe('2 days');
  });
});
