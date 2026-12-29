import { copenhagenMidnight, newStatementReference, payeeFor, periodRange, splitRide } from './payout-rules';

describe('splitRide', () => {
  it('splits a ride into our commission and the payee’s share', () => {
    expect(splitRide(100_000, 2000)).toEqual({ commissionMinor: 20_000, payoutMinor: 80_000 });
  });

  it('rounds the commission half up and keeps the total exact', () => {
    const { commissionMinor, payoutMinor } = splitRide(12_345, 1550); // 15.5 % of 123.45
    expect(commissionMinor).toBe(1913);
    expect(commissionMinor + payoutMinor).toBe(12_345);
  });

  it('handles 0 % and 100 %', () => {
    expect(splitRide(5000, 0)).toEqual({ commissionMinor: 0, payoutMinor: 5000 });
    expect(splitRide(5000, 10_000)).toEqual({ commissionMinor: 5000, payoutMinor: 0 });
  });

  it('refuses impossible values', () => {
    expect(() => splitRide(-1, 2000)).toThrow(RangeError);
    expect(() => splitRide(100, 10_001)).toThrow(RangeError);
    expect(() => splitRide(10.5, 2000)).toThrow(RangeError);
  });
});

describe('payeeFor', () => {
  it('pays the partner company for its drivers', () => {
    expect(payeeFor({ partnerId: 'p1', driverId: 'd1', driverType: 'CONTRACTOR' })).toEqual({ type: 'PARTNER', id: 'p1' });
    expect(payeeFor({ partnerId: 'p1', driverId: 'd1', driverType: 'EMPLOYEE' })).toEqual({ type: 'PARTNER', id: 'p1' });
  });

  it('pays contract drivers themselves', () => {
    expect(payeeFor({ partnerId: null, driverId: 'd1', driverType: 'CONTRACTOR' })).toEqual({ type: 'DRIVER', id: 'd1' });
  });

  it('gives employees no ride earnings (they get a salary)', () => {
    expect(payeeFor({ partnerId: null, driverId: 'd1', driverType: 'EMPLOYEE' })).toBeNull();
  });
});

describe('periods in Copenhagen time', () => {
  it('starts a winter day at 23:00 UTC the day before', () => {
    expect(copenhagenMidnight('2027-01-04').toISOString()).toBe('2027-01-03T23:00:00.000Z');
  });

  it('starts a summer day at 22:00 UTC the day before', () => {
    expect(copenhagenMidnight('2027-07-05').toISOString()).toBe('2027-07-04T22:00:00.000Z');
  });

  it('handles the last Sunday of March and October (clock changes)', () => {
    expect(copenhagenMidnight('2027-03-28').toISOString()).toBe('2027-03-27T23:00:00.000Z');
    expect(copenhagenMidnight('2027-03-29').toISOString()).toBe('2027-03-28T22:00:00.000Z');
    expect(copenhagenMidnight('2027-10-31').toISOString()).toBe('2027-10-30T22:00:00.000Z');
    expect(copenhagenMidnight('2027-11-01').toISOString()).toBe('2027-10-31T23:00:00.000Z');
  });

  it('includes the whole last day of a period', () => {
    const r = periodRange('2027-01-04', '2027-01-10');
    expect(r.gte.toISOString()).toBe('2027-01-03T23:00:00.000Z');
    expect(r.lt.toISOString()).toBe('2027-01-10T23:00:00.000Z');
  });

  it('refuses a period that ends before it starts', () => {
    expect(() => periodRange('2027-01-10', '2027-01-04')).toThrow(RangeError);
  });
});

describe('newStatementReference', () => {
  it('looks like PAY-XXXXXX without confusable characters', () => {
    expect(newStatementReference()).toMatch(/^PAY-[A-HJ-NP-Z2-9]{6}$/);
  });
});
