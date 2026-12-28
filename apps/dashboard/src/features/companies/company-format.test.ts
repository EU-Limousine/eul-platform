import { describe, expect, it } from 'vitest';
import { bpsToInput, formatDiscount, parsePercent } from './company-format';

describe('parsePercent', () => {
  it('reads whole and decimal percentages as basis points', () => {
    expect(parsePercent('10')).toBe(1000);
    expect(parsePercent('12.5')).toBe(1250);
    expect(parsePercent('7,25')).toBe(725);
    expect(parsePercent('100')).toBe(10_000);
    expect(parsePercent('0.29')).toBe(29); // no floating-point error
  });

  it('treats an empty field as no discount and accepts a % sign', () => {
    expect(parsePercent('')).toBe(0);
    expect(parsePercent(' 15 % ')).toBe(1500);
  });

  it('refuses anything else', () => {
    for (const bad of ['-5', '100.01', '101', '1.234', 'ten']) expect(parsePercent(bad)).toBeNull();
  });
});

describe('formatDiscount / bpsToInput', () => {
  it('shows basis points as a percentage', () => {
    expect(formatDiscount(1250)).toBe('12.5 %');
    expect(formatDiscount(0)).toBe('—');
    expect(bpsToInput(1250)).toBe('12.5');
    expect(bpsToInput(10_000)).toBe('100');
  });
});
