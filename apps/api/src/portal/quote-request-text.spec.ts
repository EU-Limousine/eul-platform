import { copenhagenDateTime, quoteRequestText } from './quote-request-text';

describe('quoteRequestText', () => {
  const base = {
    className: 'Group Coach',
    pickupAddress: 'Copenhagen Airport (CPH)',
    dropoffAddress: 'Nyhavn',
    pickupAt: new Date('2027-03-28T16:00:00Z'), // first day of summer time
    passengers: 14,
    bookedBy: 'Front Desk Manager',
    companyName: 'Harbour Hotel',
  };

  it('lists the trip with the Copenhagen time', () => {
    const text = quoteRequestText(base);
    expect(text).toContain('Class: Group Coach');
    expect(text).toContain('Passengers: 14');
    expect(text).toContain('18:00'); // 16:00 UTC = 18:00 CEST
    expect(text).toContain('Requested by: Front Desk Manager');
    expect(text).not.toContain('Guest:');
  });

  it('adds guest and notes only when given', () => {
    const text = quoteRequestText({ ...base, passengerName: 'Wedding party', notes: 'Return at 23:00' });
    expect(text).toContain('Guest: Wedding party');
    expect(text).toContain('Notes:\nReturn at 23:00');
  });

  it('uses winter time in January', () => {
    expect(copenhagenDateTime(new Date('2027-01-15T07:00:00Z'))).toContain('08:00');
  });
});
