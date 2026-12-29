import {
  BookingType,
  DEFAULT_DISPATCH,
  copenhagenDay,
  dispatchOpensAt,
  ineligibleReason,
  nextBatch,
  OfferRound,
  OfferStrategy,
  offerExpiry,
  type DriverForDispatch,
} from '@eul/db';

const ride = { categoryId: 'business', passengers: 3, pickupAt: new Date('2027-01-04T10:00:00Z') };
const driver = (over: Partial<DriverForDispatch> = {}): DriverForDispatch => ({
  id: 'd1',
  name: 'Anna',
  isActive: true,
  userActive: true,
  onDuty: true,
  vehicle: { isActive: true, categoryId: 'business', maxPassengers: 3 },
  spareOrder: null,
  otherPickups: [],
  ...over,
});

describe('ineligibleReason', () => {
  it('lets an on-duty driver with the right car take the ride', () => {
    expect(ineligibleReason(driver(), ride, 120)).toBeNull();
  });

  it('says why a driver is left out', () => {
    expect(ineligibleReason(driver({ isActive: false }), ride, 120)).toBe('inactive');
    expect(ineligibleReason(driver({ userActive: false }), ride, 120)).toBe('inactive');
    expect(ineligibleReason(driver({ onDuty: false }), ride, 120)).toBe('off-duty');
    expect(ineligibleReason(driver({ vehicle: null }), ride, 120)).toBe('no-vehicle');
    expect(ineligibleReason(driver({ vehicle: { isActive: false, categoryId: 'business', maxPassengers: 3 } }), ride, 120)).toBe('no-vehicle');
    expect(ineligibleReason(driver({ vehicle: { isActive: true, categoryId: 'van', maxPassengers: 7 } }), ride, 120)).toBe('wrong-category');
    expect(ineligibleReason(driver({ vehicle: { isActive: true, categoryId: 'business', maxPassengers: 2 } }), ride, 120)).toBe('too-small');
  });

  it('keeps drivers with another ride close in time out, but not one further away', () => {
    expect(ineligibleReason(driver({ otherPickups: [new Date('2027-01-04T11:30:00Z')] }), ride, 120)).toBe('busy');
    expect(ineligibleReason(driver({ otherPickups: [new Date('2027-01-04T12:00:00Z')] }), ride, 120)).toBeNull();
    expect(ineligibleReason(driver({ otherPickups: [new Date('2027-01-04T11:30:00Z')] }), ride, 0)).toBeNull();
  });

  it('asks spare drivers even when they are off duty', () => {
    expect(ineligibleReason(driver({ onDuty: false, spareOrder: 0 }), ride, 120)).toBeNull();
  });
});

describe('nextBatch', () => {
  const eligible = [
    { id: 'b', name: 'Bo', spareOrder: null, ridesToday: 2 },
    { id: 'a', name: 'Anna', spareOrder: null, ridesToday: 0 },
    { id: 'c', name: 'Carl', spareOrder: null, ridesToday: 0 },
    { id: 's2', name: 'Spare Two', spareOrder: 1, ridesToday: 0 },
    { id: 's1', name: 'Spare One', spareOrder: 0, ridesToday: 0 },
    { id: 's3', name: 'Spare Three', spareOrder: 2, ridesToday: 0 },
  ];
  const base = { eligible, offered: new Set<string>(), spareChunksSent: 0, strategy: OfferStrategy.BROADCAST, spareChunkSize: 2 };

  it('broadcast: all regular drivers at once, fewest rides first', () => {
    expect(nextBatch(base)).toEqual({ round: OfferRound.REGULAR, chunk: null, driverIds: ['a', 'c', 'b'] });
  });

  it('sequential: one regular driver at a time, never asking anyone twice', () => {
    expect(nextBatch({ ...base, strategy: OfferStrategy.SEQUENTIAL })?.driverIds).toEqual(['a']);
    expect(nextBatch({ ...base, strategy: OfferStrategy.SEQUENTIAL, offered: new Set(['a']) })?.driverIds).toEqual(['c']);
  });

  it('then spare drivers in their order, in chunks', () => {
    const regularsAsked = new Set(['a', 'b', 'c']);
    expect(nextBatch({ ...base, offered: regularsAsked })).toEqual({ round: OfferRound.SPARE, chunk: 1, driverIds: ['s1', 's2'] });
    expect(nextBatch({ ...base, offered: new Set([...regularsAsked, 's1', 's2']), spareChunksSent: 1 })).toEqual({ round: OfferRound.SPARE, chunk: 2, driverIds: ['s3'] });
  });

  it('returns null when everybody was asked', () => {
    expect(nextBatch({ ...base, offered: new Set(eligible.map((d) => d.id)) })).toBeNull();
    expect(nextBatch({ ...base, eligible: [] })).toBeNull();
  });
});

describe('offer timing', () => {
  const now = new Date('2027-01-04T08:00:00Z');

  it('gives same-day rides the shorter answer time', () => {
    const pickup = new Date('2027-01-04T10:00:00Z');
    expect(offerExpiry(BookingType.FUTURE, pickup, DEFAULT_DISPATCH, now).toISOString()).toBe('2027-01-04T08:10:00.000Z');
    expect(offerExpiry(BookingType.SAME_DAY, pickup, DEFAULT_DISPATCH, now).toISOString()).toBe('2027-01-04T08:03:00.000Z');
  });

  it('never lets an offer run past the pickup (but gives at least 30 s)', () => {
    expect(offerExpiry(BookingType.FUTURE, new Date('2027-01-04T08:05:00Z'), DEFAULT_DISPATCH, now).toISOString()).toBe('2027-01-04T08:05:00.000Z');
    expect(offerExpiry(BookingType.FUTURE, new Date('2027-01-04T08:00:10Z'), DEFAULT_DISPATCH, now).toISOString()).toBe('2027-01-04T08:00:30.000Z');
  });

  it('opens dispatch the lead time before pickup', () => {
    expect(dispatchOpensAt(new Date('2027-01-05T10:00:00Z'), { leadTimeMinutes: 60 }).toISOString()).toBe('2027-01-05T09:00:00.000Z');
  });

  it('uses the Copenhagen date for the spare list, also around midnight and DST', () => {
    expect(copenhagenDay(new Date('2027-01-04T23:30:00Z')).toISOString()).toBe('2027-01-05T00:00:00.000Z'); // 00:30 in Copenhagen
    expect(copenhagenDay(new Date('2027-03-28T21:59:00Z')).toISOString()).toBe('2027-03-28T00:00:00.000Z'); // 23:59 CEST
    expect(copenhagenDay(new Date('2027-10-30T22:30:00Z')).toISOString()).toBe('2027-10-31T00:00:00.000Z'); // 00:30 CEST on the day clocks go back
  });
});
