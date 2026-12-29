import { expect, test, type APIRequestContext } from '@playwright/test';
import { ADMIN, URLS, uniqueId } from '../support/env';
import { loginToDashboard, sidebar } from '../support/dashboard';

type Json = Record<string, unknown>;

async function staffToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${URLS.api}/auth/login`, { data: { email: ADMIN.email, password: ADMIN.password, app: 'dashboard' } });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

/**
 * Partner companies, driver earnings and payouts (docs/partners-and-payouts.md):
 * a partner's driver and a contract driver each complete a ride; the payout preview splits the ride
 * value into EU Limousine's commission and the payee's share; statements are created and marked paid.
 */
test.describe('Partners and payouts', () => {
  test('completed rides become payout statements for a partner and a contract driver', async ({ page, request }) => {
    test.setTimeout(150_000);
    const id = uniqueId().toUpperCase();
    const auth = { Authorization: `Bearer ${await staffToken(request)}` };
    const api = async (method: 'get' | 'post' | 'patch', path: string, data?: Json) => {
      const res = await request[method](`${URLS.api}${path}`, { headers: auth, ...(data ? { data } : {}) });
      expect(res.ok(), `${method.toUpperCase()} ${path} → ${res.status()} ${await res.text()}`).toBe(true);
      return (await res.json()) as Json;
    };

    // Setup through the API: a partner (20 %), a car, a partner driver and a contract driver (15 %).
    const partner = await api('post', '/partners', { name: `E2E Fleet ${id}`, email: `fleet-${id.toLowerCase()}@example.com`, commissionBps: 2000, settlementPeriod: 'WEEKLY' });
    const categories = (await api('get', '/vehicle-categories')) as unknown as { id: string; name: string; quoteOnly: boolean; isActive: boolean }[];
    const business = categories.find((c) => c.name === 'Business / First Class') ?? categories.find((c) => c.isActive && !c.quoteOnly);
    expect(business).toBeTruthy();
    const car = await api('post', '/vehicles', { categoryId: business!.id, make: 'Mercedes-Benz', model: 'E-Class', plate: `PO${id.slice(-6)}`, partnerId: partner.id });
    const partnerDriver = await api('post', '/drivers', {
      email: `pd-${id.toLowerCase()}@example.com`, name: `Partner Driver ${id}`, password: 'Fleet-Driver-2027!', workPhone: '+45 11 22 33 44', driverType: 'CONTRACTOR', vehicleId: car.id, partnerId: partner.id,
    });
    const contractDriver = await api('post', '/drivers', {
      email: `cd-${id.toLowerCase()}@example.com`, name: `Contract Driver ${id}`, password: 'Contract-Driver-2027!', workPhone: '+45 22 33 44 55', driverType: 'CONTRACTOR', vehicleId: car.id, commissionBps: 1500, settlementPeriod: 'WEEKLY',
    });

    // Two rides booked on a business account, assigned and completed.
    const company = await api('post', '/companies', { name: `E2E Payout Hotel ${id}`, billingEmail: `billing-${id.toLowerCase()}@example.com`, billingMode: 'INVOICE', paymentTermsDays: 14, discountBps: 0, currency: 'EUR' });
    const pickupAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const ride = { categoryId: business!.id, pickupAt, passengers: 1, pickup: { address: 'Copenhagen Airport (CPH)', lat: 55.618, lng: 12.6476 }, dropoff: { address: 'Nyhavn, Copenhagen', lat: 55.6797, lng: 12.5907 } };
    const order = (await api('post', `/companies/${company.id}/orders`, { bookerName: 'Front Desk', bookerEmail: `desk-${id.toLowerCase()}@example.com`, sendEmail: false, rides: [ride, ride] })) as {
      bookings: { id: string; reference: string; priceMinor: number }[];
    };
    const [rideA, rideB] = order.bookings;
    for (const [booking, driver] of [[rideA!, partnerDriver], [rideB!, contractDriver]] as const) {
      await api('post', `/bookings/${booking.id}/assign`, { driverId: driver.id });
      const done = await api('post', `/bookings/${booking.id}/status`, { status: 'COMPLETED' });
      expect(done.status).toBe('COMPLETED');
    }

    // Dashboard: the Payouts screen shows both payees with the split, for this week.
    await loginToDashboard(page);
    await sidebar(page).getByRole('link', { name: 'Payouts' }).click();
    await expect(page.getByRole('heading', { name: 'Payouts', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'This week' }).click();
    const fleetRow = page.getByRole('row').filter({ hasText: `E2E Fleet ${id}` });
    await expect(fleetRow).toContainText('20 %');
    await expect(page.getByRole('row').filter({ hasText: `Contract Driver ${id}` })).toContainText('15 %');

    await page.getByRole('button', { name: /^Create \d+ statements?$/ }).click();
    await expect(page.getByText(/statements? created\./)).toBeVisible();

    // The partner's statement: ride value − 20 % = payout, then marked paid.
    const statements = (await api('get', `/payouts/statements?partnerId=${partner.id}`)) as { items: { id: string; reference: string; grossMinor: number; commissionMinor: number; payoutMinor: number; status: string }[] };
    const st = statements.items[0]!;
    expect(st.grossMinor).toBe(rideA!.priceMinor);
    expect(st.commissionMinor).toBe(Math.floor((rideA!.priceMinor * 2000 + 5000) / 10_000));
    expect(st.payoutMinor).toBe(st.grossMinor - st.commissionMinor);
    expect(st.status).toBe('DRAFT');

    await page.getByRole('button', { name: st.reference }).click();
    await page.getByLabel('Transfer reference').fill(`BANK-${id}`);
    await page.getByRole('button', { name: 'Mark paid' }).click();
    await expect(page.getByRole('dialog').getByText(`Paid ·`, { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).first().click();

    // The contract driver's own page lists the ride with their share.
    await page.goto(`${URLS.dashboard}/drivers/${contractDriver.id}`);
    await expect(page.getByRole('heading', { name: `Contract Driver ${id}` })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: rideB!.reference })).toBeVisible();
    await expect(page.getByText('15 %')).toBeVisible();

    // A ride can never be paid twice: nothing left to settle for these two.
    const again = (await api('get', `/payouts/preview?from=2000-01-01&to=2100-12-31`)) as unknown as { name: string }[];
    expect(again.find((r) => r.name === `E2E Fleet ${id}` || r.name === `Contract Driver ${id}`)).toBeUndefined();
  });
});
