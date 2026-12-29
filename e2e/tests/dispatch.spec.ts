import { expect, test, type APIRequestContext } from '@playwright/test';
import { loginToDashboard, sidebar } from '../support/dashboard';
import { ADMIN, IS_LOCAL, URLS, uniqueId } from '../support/env';

type Json = Record<string, unknown>;

async function token(request: APIRequestContext, email: string, password: string, app: 'dashboard' | 'driver'): Promise<string> {
  const res = await request.post(`${URLS.api}/auth/login`, { data: { email, password, app } });
  expect(res.status(), await res.text()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

/**
 * Automatic dispatch (docs/dispatch.md), API + worker end to end:
 * a new ride is offered to every eligible on-duty driver at once, the first to accept gets it,
 * the second gets 409 "no longer available", and the driver records the trip steps one at a time.
 * Local only: it switches automatic dispatch on for a moment and back to what it was.
 */
test.describe('Automatic dispatch', () => {
  test.skip(!IS_LOCAL, 'Switches dispatch settings; local only.');

  test('first driver to accept gets the ride; the other offer closes', async ({ page, request }) => {
    test.setTimeout(120_000);
    const id = uniqueId().toUpperCase();
    const admin = { Authorization: `Bearer ${await token(request, ADMIN.email, ADMIN.password, 'dashboard')}` };
    const api = async (method: 'get' | 'post' | 'put', path: string, headers: Record<string, string>, data?: Json) => {
      const res = await request[method](`${URLS.api}${path}`, { headers, ...(data ? { data } : {}) });
      expect(res.ok(), `${method.toUpperCase()} ${path} → ${res.status()} ${await res.text()}`).toBe(true);
      return res.status() === 204 ? {} : ((await res.json()) as Json);
    };

    const original = await api('get', '/dispatch/settings', admin);
    try {
      await api('put', '/dispatch/settings', admin, { ...original, autoDispatch: true, regularStrategy: 'BROADCAST', leadTimeMinutes: 1440, busyWindowMinutes: 120 });

      // Two on-duty drivers with a car in the booked class.
      const categories = (await api('get', '/vehicle-categories', admin)) as unknown as { id: string; name: string; quoteOnly: boolean; isActive: boolean }[];
      const business = categories.find((c) => c.name === 'Business / First Class') ?? categories.find((c) => c.isActive && !c.quoteOnly)!;
      const drivers: { id: string; token: Record<string, string> }[] = [];
      for (const n of [1, 2]) {
        const car = await api('post', '/vehicles', admin, { categoryId: business.id, make: 'Mercedes-Benz', model: 'E-Class', plate: `DS${n}${id.slice(-5)}` });
        const email = `dispatch-${n}-${id.toLowerCase()}@example.com`;
        const d = await api('post', '/drivers', admin, { email, name: `Dispatch Driver ${n} ${id}`, password: 'Dispatch-Driver-2027!', workPhone: '+45 44 55 66 77', driverType: 'EMPLOYEE', vehicleId: car.id });
        const auth = { Authorization: `Bearer ${await token(request, email, 'Dispatch-Driver-2027!', 'driver')}` };
        await api('post', '/driver/duty', auth, { onDuty: true });
        drivers.push({ id: d.id as string, token: auth });
      }
      const [first, second] = drivers as [(typeof drivers)[0], (typeof drivers)[0]];

      // A business booking 3 hours ahead: its dispatch window is already open.
      const company = await api('post', '/companies', admin, { name: `E2E Dispatch Hotel ${id}`, billingEmail: `dispatch-${id.toLowerCase()}@example.com`, billingMode: 'INVOICE', paymentTermsDays: 14, discountBps: 0, currency: 'EUR' });
      const ride = { categoryId: business.id, pickupAt: new Date(Date.now() + 3 * 3_600_000).toISOString(), passengers: 1, pickup: { address: 'Copenhagen Airport (CPH)', lat: 55.618, lng: 12.6476 }, dropoff: { address: 'Nyhavn, Copenhagen', lat: 55.6797, lng: 12.5907 } };
      const order = (await api('post', `/companies/${company.id}/orders`, admin, { bookerName: 'Front Desk', bookerEmail: `desk-${id.toLowerCase()}@example.com`, sendEmail: false, rides: [ride] })) as { bookings: { id: string }[] };
      const bookingId = order.bookings[0]!.id;

      // The worker sends both drivers an offer within seconds.
      const offerFor = async (auth: Record<string, string>) => {
        let offerId = '';
        await expect
          .poll(async () => {
            const list = (await api('get', '/driver/offers', auth)) as { offers: { id: string; canAccept: boolean; ride: { pickupAt: string } }[] };
            // Other test rides may be offered too: find this one by its pickup time.
            offerId = list.offers.find((o) => o.canAccept && o.ride.pickupAt === ride.pickupAt)?.id ?? '';
            return offerId;
          }, { timeout: 30_000, message: 'offer reaches the driver (is the worker running?)' })
          .not.toBe('');
        return offerId;
      };
      const offerA = await offerFor(first.token);
      const offerB = await offerFor(second.token);
      expect(((await api('get', `/bookings/${bookingId}`, admin)) as { status: string }).status).toBe('DRIVERS_NOTIFIED');

      // Before accepting, no passenger details; another driver's offer does not exist for you.
      const one = (await api('get', `/driver/offers/${offerA}`, first.token)) as { offer: Json };
      expect(JSON.stringify(one.offer)).not.toContain('Front Desk');
      expect((await request.get(`${URLS.api}/driver/offers/${offerA}`, { headers: second.token })).status()).toBe(404);

      // First acceptance wins; the second gets 409 and its offer is closed.
      const accepted = await api('post', `/driver/offers/${offerA}/accept`, first.token);
      expect(accepted.bookingId).toBe(bookingId);
      const late = await request.post(`${URLS.api}/driver/offers/${offerB}/accept`, { headers: second.token });
      expect(late.status()).toBe(409);
      expect(((await late.json()) as { message: string }).message).toBe('This ride is no longer available.');
      expect(((await api('get', `/driver/offers/${offerB}`, second.token)) as { offer: { status: string; canAccept: boolean } }).offer).toMatchObject({ status: 'CLOSED', canAccept: false });

      const detail = (await api('get', `/bookings/${bookingId}`, admin)) as { status: string; reference: string };
      expect(detail.status).toBe('ASSIGNED');

      // Dashboard: the Dispatch page shows the switch on; the booking shows who was offered the ride and how they answered.
      await loginToDashboard(page);
      await sidebar(page).getByRole('link', { name: 'Dispatch' }).click();
      await expect(page.getByRole('heading', { name: 'Automatic dispatch is on' })).toBeVisible();
      await expect(page.getByRole('switch', { name: 'Automatic dispatch' })).toHaveAttribute('aria-checked', 'true');
      await page.goto(`${URLS.dashboard}/bookings/${bookingId}`);
      const offersCard = page.locator('section', { has: page.getByRole('heading', { name: 'Offers to drivers' }) });
      await expect(offersCard.getByRole('row', { name: new RegExp(`Dispatch Driver 1 ${id}.*Accepted`) })).toBeVisible();
      await expect(offersCard.getByRole('row', { name: new RegExp(`Dispatch Driver 2 ${id}.*Closed`) })).toBeVisible();

      // The winner sees the ride with the passenger contact; the other driver does not.
      const mine = (await api('get', '/driver/rides', first.token)) as unknown as { bookingId: string; nextStep: string }[];
      expect(mine.find((r) => r.bookingId === bookingId)?.nextStep).toBe('DRIVER_EN_ROUTE');
      const theirs = (await api('get', '/driver/rides', second.token)) as unknown as { bookingId: string }[];
      expect(theirs.some((r) => r.bookingId === bookingId)).toBe(false);
      expect((await request.post(`${URLS.api}/driver/rides/${bookingId}/status`, { headers: second.token, data: { status: 'DRIVER_EN_ROUTE' } })).status()).toBe(404);

      // Trip steps one at a time: skipping ahead is refused.
      expect((await request.post(`${URLS.api}/driver/rides/${bookingId}/status`, { headers: first.token, data: { status: 'COMPLETED' } })).status()).toBe(409);
      for (const step of ['DRIVER_EN_ROUTE', 'ARRIVED', 'IN_JOURNEY', 'COMPLETED']) {
        const r = (await api('post', `/driver/rides/${bookingId}/status`, first.token, { status: step })) as { status: string };
        expect(r.status).toBe(step);
      }

      for (const d of drivers) await api('post', '/driver/duty', d.token, { onDuty: false });
    } finally {
      await api('put', '/dispatch/settings', admin, original);
    }
  });
});
