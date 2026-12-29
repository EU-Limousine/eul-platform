import { renderDriverLoginCode } from './driver-emails';
import { renderBookingConfirmed } from './booking-confirmed';
import { renderBookingReceived } from './booking-received';
import { renderOrderReceived } from './order-received';
import { renderPortalInvite, renderPortalReset } from './portal-emails';

const base = {
  language: 'en',
  customerName: 'Test <Person>',
  reference: 'EUL-ABC234',
  pickupAt: new Date('2026-11-20T09:00:00Z'),
  pickupAddress: 'Pickup A',
  dropoffAddress: 'Drop-off B',
};

describe('email templates', () => {
  it('booking received never says "confirmed"', () => {
    const mail = renderBookingReceived({ ...base, categoryName: 'Business', amountMinor: 12_000, currency: 'EUR' });
    expect(mail.subject).toContain('EUL-ABC234');
    expect(mail.text.toLowerCase()).not.toContain('confirmed');
    expect(mail.text).toContain('10:00'); // 09:00 UTC = 10:00 Copenhagen in November
  });

  it('booking confirmed includes driver name, phone, model and plate', () => {
    const mail = renderBookingConfirmed({
      ...base,
      driver: { name: 'Driver Name', phone: '+45 11 22 33 44' },
      vehicle: { make: 'Make', model: 'Model', plate: 'AB 12 345' },
    });
    for (const s of ['Driver Name', '+45 11 22 33 44', 'Model', 'AB 12 345']) expect(mail.text).toContain(s);
  });

  it('escapes HTML in customer input', () => {
    const mail = renderBookingConfirmed({ ...base, driver: { name: 'D', phone: 'P' }, vehicle: null });
    expect(mail.html).toContain('Test &lt;Person&gt;');
    expect(mail.html).not.toContain('<Person>');
  });

  it('order on account lists every ride, the total and the company, and never says "confirmed"', () => {
    const ride = { pickupAddress: 'Hotel <A>', dropoffAddress: 'CPH', passengers: 2, passengerName: null };
    const mail = renderOrderReceived({
      language: 'en',
      bookerName: 'Concierge',
      companyName: 'Hotel Test',
      orderReference: 'ORD-ABC234',
      costCentre: 'PO-77',
      currency: 'DKK',
      rides: [
        { ...ride, reference: 'EUL-AAA222', pickupAt: new Date('2027-01-15T07:00:00Z'), categoryName: 'Business / First Class', amountMinor: 90_000 },
        { ...ride, reference: 'EUL-BBB333', pickupAt: new Date('2027-01-15T17:00:00Z'), categoryName: 'Group Coach', amountMinor: 250_000 },
      ],
    });
    expect(mail.subject).toContain('ORD-ABC234');
    expect(mail.subject).toContain('2 rides');
    for (const s of ['EUL-AAA222', 'EUL-BBB333', 'PO-77', 'Hotel Test', '08:00', '18:00']) expect(mail.text).toContain(s);
    expect(mail.text).toMatch(/Total: DKK\s?3,400\.00/);
    expect(mail.text.toLowerCase()).not.toContain('confirmed');
    expect(mail.html).toContain('Hotel &lt;A&gt;');
  });

  it('portal invite and reset carry the link, escape names and say how long the link works', () => {
    const link = 'https://eulimousine.com/en/portal/set-password#invite=abc_123';
    const invite = renderPortalInvite({ name: 'Ann <Desk>', companyName: 'Hotel Test', invitedBy: 'EU Limousine', link });
    expect(invite.subject).toContain('Hotel Test');
    expect(invite.text).toContain(link);
    expect(invite.text).toContain('7 days');
    expect(invite.html).toContain('Ann &lt;Desk&gt;');
    expect(invite.html).toContain(`href="${link}"`);
    const reset = renderPortalReset({ name: 'Ann', link: link.replace('invite', 'reset') });
    expect(reset.subject).toMatch(/reset/i);
    expect(reset.text).toContain('#reset=abc_123');
    expect(reset.text).toContain('1 hour');
  });
});

describe('driver login code email', () => {
  it('shows the code spaced and says nothing about rides', () => {
    const mail = renderDriverLoginCode({ name: 'Ahmed', code: '042913' });
    expect(mail.subject).toContain('042 913');
    expect(mail.text).toContain('042 913');
    expect(mail.html).toContain('042 913');
    expect(mail.text).toContain('expires in 10 minutes');
  });

  it('escapes the name in the HTML', () => {
    expect(renderDriverLoginCode({ name: '<b>x</b>', code: '000001' }).html).not.toContain('<b>x</b>');
  });
});

