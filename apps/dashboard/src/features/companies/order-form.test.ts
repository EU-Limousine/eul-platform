import { describe, expect, it } from 'vitest';
import { copenhagenToIso, emptyRide, orderSchema, toOrderRequest, type OrderValues } from './order-form';

const cph = { address: 'Copenhagen Airport (CPH)', lat: 55.618, lng: 12.6476 };
const hotel = { address: 'Nyhavn', lat: 55.6798, lng: 12.5911 };

function order(rides: OrderValues['rides']): OrderValues {
  return {
    bookerName: 'Front desk',
    bookerEmail: 'desk@hotel.example',
    bookerPhone: '',
    costCentre: ' PO-77 ',
    language: 'da',
    sendEmail: true,
    rides,
  };
}

describe('copenhagenToIso', () => {
  it('converts Copenhagen time to UTC in winter and summer', () => {
    expect(copenhagenToIso('2027-01-15', '08:00')).toBe('2027-01-15T07:00:00.000Z');
    expect(copenhagenToIso('2027-07-01', '08:00')).toBe('2027-07-01T06:00:00.000Z');
  });

  it('handles the last Sunday of March and October', () => {
    expect(copenhagenToIso('2027-03-28', '04:00')).toBe('2027-03-28T02:00:00.000Z'); // after the change: CEST
    expect(copenhagenToIso('2027-10-31', '04:00')).toBe('2027-10-31T03:00:00.000Z'); // after the change: CET
  });
});

describe('order form', () => {
  it('turns "1 Business + 2 Group Coach" into one request with three rides', () => {
    const business = { ...emptyRide('2027-01-15'), categoryId: 'business', pickup: hotel, dropoff: cph, time: '08:00', passengers: '2' };
    const coach = { ...emptyRide('2027-01-15'), categoryId: 'coach', pickup: cph, dropoff: hotel, time: '18:00', passengers: '14', manualPriceMinor: '2500' };
    const values = order([business, coach, { ...coach, manualPriceMinor: '2 500,50' }]);
    expect(orderSchema.safeParse(values).success).toBe(true);

    const req = toOrderRequest(values);
    expect(req.costCentre).toBe('PO-77');
    expect(req.bookerPhone).toBeUndefined();
    expect(req.rides).toHaveLength(3);
    expect(req.rides[0]).toMatchObject({ categoryId: 'business', pickupAt: '2027-01-15T07:00:00.000Z', passengers: 2, manualPriceMinor: undefined });
    expect(req.rides[1]).toMatchObject({ categoryId: 'coach', pickupAt: '2027-01-15T17:00:00.000Z', manualPriceMinor: 250_000 });
    expect(req.rides[2]?.manualPriceMinor).toBe(250_050);
  });

  it('asks for addresses picked from the list, a time and a valid price', () => {
    const result = orderSchema.safeParse(order([{ ...emptyRide('2027-01-15'), categoryId: 'x', manualPriceMinor: 'abc' }]));
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path.join('.')) ?? [];
    expect(paths).toEqual(expect.arrayContaining(['rides.0.pickup', 'rides.0.dropoff', 'rides.0.time', 'rides.0.manualPriceMinor']));
  });
});
