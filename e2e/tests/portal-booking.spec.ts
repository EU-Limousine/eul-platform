import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { ADMIN, IS_LOCAL, URLS, uniqueId } from '../support/env';
import { emailText } from '../support/mailpit';
import { chooseAddress, copenhagenDate } from '../support/website';

async function staffToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${URLS.api}/auth/login`, { data: { email: ADMIN.email, password: ADMIN.password, app: 'dashboard' } });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

/** Opens the invite email's link in a fresh browser and chooses a password: signed in to the portal. */
async function acceptInvite(browser: Browser, request: APIRequestContext, email: string, name: string): Promise<Page> {
  const text = await emailText(request, email, 'business portal');
  const link = /https?:\/\/\S+\/portal\/set-password#invite=[A-Za-z0-9_-]+/.exec(text)?.[0];
  expect(link, 'invite link in the email').toBeTruthy();
  const page = await (await browser.newContext()).newPage();
  await page.goto(link!);
  await page.getByLabel('New password').fill('Harbour-View-2027!');
  await page.getByLabel('Repeat password').fill('Harbour-View-2027!');
  await page.getByRole('button', { name: 'Save password and sign in' }).click();
  await expect(page.getByRole('heading', { name: `Welcome, ${name}` })).toBeVisible();
  return page;
}

/** Fills one vehicle of the booking form (the class is chosen by the caller). */
async function fillTrip(page: Page, index: number, passengers: string) {
  await chooseAddress(page, `ride-${index}-pickup`, 'Copenhagen Airport');
  await chooseAddress(page, `ride-${index}-dropoff`, 'Nyhavn');
  await page.locator(`#ride-${index}-date`).fill(copenhagenDate(3));
  await page.locator(`#ride-${index}-time`).fill('10:00');
  await page.locator(`#ride-${index}-passengers`).fill(passengers);
}

const rideCards = (page: Page) => page.getByRole('listitem').filter({ hasText: 'From' });

/**
 * Booking in the company portal (docs/business-accounts.md, slice 5a): a hotel's company admin books
 * two vehicles on account in one order, coaches can't be booked online, and a booker sees only the
 * rides they booked while the company admin sees them all.
 */
test.describe('Company portal: booking', () => {
  test.skip(!IS_LOCAL, 'Reads the invite emails from Mailpit (local only).');

  test('admin books 2 vehicles on account; booker sees only own rides', async ({ browser, request }) => {
    test.setTimeout(180_000);
    const id = uniqueId().toLowerCase();
    const hotel = `E2E Booking Hotel ${id}`;
    const adminEmail = `e2e-pb-admin-${id}@example.com`;
    const bookerEmail = `e2e-pb-booker-${id}@example.com`;

    // 1. Staff add the hotel (10 % discount, invoice) and invite an admin and a booker.
    const auth = { Authorization: `Bearer ${await staffToken(request)}` };
    const company = await request.post(`${URLS.api}/companies`, {
      headers: auth,
      data: { name: hotel, billingEmail: `billing-${id}@example.com`, billingMode: 'INVOICE', paymentTermsDays: 14, discountBps: 1000, currency: 'EUR' },
    });
    expect(company.status()).toBe(201);
    const companyId = ((await company.json()) as { id: string }).id;
    for (const [email, name, role] of [
      [adminEmail, 'Front Desk Manager', 'CORPORATE_ADMIN'],
      [bookerEmail, 'Concierge Booker', 'CORPORATE_USER'],
    ] as const) {
      const res = await request.post(`${URLS.api}/companies/${companyId}/portal-users`, { headers: auth, data: { name, email, role, language: 'en' } });
      expect(res.status()).toBe(201);
    }

    // 2. The admin books two vehicles for the same trip.
    const admin = await acceptInvite(browser, request, adminEmail, 'Front Desk Manager');
    await admin.getByRole('link', { name: 'Book rides' }).first().click();
    await expect(admin.getByRole('heading', { name: 'Book rides' })).toBeVisible();
    await fillTrip(admin, 0, '2');
    const first = admin.getByRole('group', { name: 'Vehicle' });
    await expect(first.getByRole('radio', { name: /^Business \/ First Class/ })).toBeEnabled();
    await expect(first.getByRole('radio', { name: /^Group Coach/ })).toBeDisabled(); // priced on request
    await first.getByRole('radio', { name: /^Business \/ First Class/ }).check();

    await admin.getByRole('button', { name: 'Add a vehicle for the same trip' }).click();
    const second = admin.getByRole('group', { name: 'Vehicle 2' });
    await expect(second.locator('#ride-1-time')).toHaveValue('10:00'); // trip copied
    await second.getByRole('radio', { name: /^Business Van/ }).check();
    await second.getByLabel('Guest name').fill('Guest Two');
    await admin.getByLabel('Cost centre or PO number').fill('PO-4711');
    await admin.getByRole('button', { name: 'Book 2 vehicles on account' }).click();

    await expect(admin.getByRole('heading', { name: 'Rides booked' })).toBeVisible();
    await expect(admin.getByText(/Order ORD-[A-Z0-9]+\./)).toBeVisible();

    // 3. The booker books one ride and sees only that one.
    const booker = await acceptInvite(browser, request, bookerEmail, 'Concierge Booker');
    await booker.getByRole('link', { name: 'Book rides' }).first().click();
    await expect(booker.getByRole('heading', { name: 'Book rides' })).toBeVisible();
    await fillTrip(booker, 0, '1');
    await booker.getByRole('group', { name: 'Vehicle' }).getByRole('radio', { name: /^Electric Class/ }).check();
    await booker.getByRole('button', { name: 'Book on account' }).click();
    await expect(booker.getByRole('heading', { name: 'Rides booked' })).toBeVisible();
    await booker.getByRole('link', { name: 'See your rides' }).click();
    await expect(booker.getByRole('heading', { name: 'Your rides' })).toBeVisible();
    await expect(rideCards(booker)).toHaveCount(1);
    await expect(booker.getByText('Booked by')).toHaveCount(0);

    // 4. The admin sees all three, with who booked them and the cost centre.
    await admin.getByRole('link', { name: 'Your rides', exact: true }).click(); // the menu link, not "See your rides"
    await expect(admin.getByRole('heading', { name: 'Your rides' })).toBeVisible();
    await expect(rideCards(admin)).toHaveCount(3);
    await expect(admin.getByText('Booked by Concierge Booker')).toBeVisible();
    await expect(admin.getByText('Booked by Front Desk Manager · PO-4711')).toHaveCount(2);
    await expect(admin.getByText('Guest Two')).toBeVisible();
  });
});
