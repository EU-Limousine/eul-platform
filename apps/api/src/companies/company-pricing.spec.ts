import { applyDiscount, newOrderReference } from './company-pricing';

describe('applyDiscount', () => {
  it('takes the agreed percentage off the website price', () => {
    expect(applyDiscount(120_000, 1000)).toEqual({ priceMinor: 108_000, discountMinor: 12_000 });
  });

  it('changes nothing without a discount', () => {
    expect(applyDiscount(54_321, 0)).toEqual({ priceMinor: 54_321, discountMinor: 0 });
  });

  it('rounds half an øre in the customer’s favour', () => {
    // 12.5 % of 4 øre = 0.5 øre → discount 1 øre, price 3 øre
    expect(applyDiscount(4, 1250)).toEqual({ priceMinor: 3, discountMinor: 1 });
    // 7.5 % of 999 = 74.925 → 75
    expect(applyDiscount(999, 750)).toEqual({ priceMinor: 924, discountMinor: 75 });
  });

  it('allows 100 % (a free ride) but nothing beyond', () => {
    expect(applyDiscount(10_000, 10_000)).toEqual({ priceMinor: 0, discountMinor: 10_000 });
    expect(() => applyDiscount(10_000, 10_001)).toThrow(RangeError);
  });

  it('refuses fractions and negative numbers', () => {
    expect(() => applyDiscount(100.5, 0)).toThrow(RangeError);
    expect(() => applyDiscount(-1, 0)).toThrow(RangeError);
    expect(() => applyDiscount(100, 12.5)).toThrow(RangeError);
  });
});

describe('newOrderReference', () => {
  it('looks like ORD- and six easy-to-read characters', () => {
    for (let i = 0; i < 50; i++) expect(newOrderReference()).toMatch(/^ORD-[A-HJ-NP-Z2-9]{6}$/);
  });
});
