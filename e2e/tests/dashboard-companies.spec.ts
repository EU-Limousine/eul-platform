import { expect, test, type Locator, type Page } from '@playwright/test';
import { loginToDashboard, sidebar } from '../support/dashboard';
import { URLS, uniqueId } from '../support/env';
import { expectEmail } from '../support/mailpit';

/** A Copenhagen calendar date a few days ahead, as YYYY-MM-DD (for the date input). */
function inDays(days: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(Date.now() + days * 86_400_000),
  );
}

/**
 * Types into an address field and picks the first suggestion containing `pick`. Waits for the place
 * details answer: only then is the address (with its coordinates) in the form. With Google on staging
 * this takes longer than the development list, and clicking "Book" earlier finds the address still empty.
 */
async function chooseAddress(page: Page, field: Locator, text: string, pick: RegExp): Promise<void> {
  await field.fill(text);
  const option = page.getByRole('option', { name: pick }).first();
  await expect(option).toBeVisible();
  const details = page.waitForResponse(
    (res) => res.request().method() === 'GET' && /\/public\/places\/(?!autocomplete(?:\?|$))[^/?]+(?:\?|$)/.test(res.url()),
  );
  await option.click();
  expect((await details).ok(), 'address details request failed').toBe(true);
  await expect(field).toHaveValue(pick);
}

/** Picks a vehicle class by its name (the option also shows seats). */
async function chooseClass(select: Locator, name: string): Promise<void> {
  const value = await select.locator('option', { hasText: name }).first().getAttribute('value');
  await select.selectOption(value ?? '');
}

/**
 * The hotel example (docs/business-accounts.md): a hotel calls for 1 Business / First Class and 2 Group Coaches.
 * Staff add the hotel, book the three vehicles on its account, and its requests show up on the account.
 */
test.describe('Dashboard: business clients', () => {
  test('business clients need a login', async ({ request }) => {
    expect((await request.get(`${URLS.api}/companies`)).status()).toBe(401);
  });

  test('a hotel books 1 Business / First Class and 2 Group Coaches on account', async ({ page, request }) => {
    test.setTimeout(120_000);
    const id = uniqueId();
    const hotel = `E2E Hotel ${id}`;
    const concierge = `e2e-concierge-${id.toLowerCase()}@example.com`;

    // 1. Add the hotel: 10 % discount, monthly invoice, EUR (the demo prices are in EUR).
    await loginToDashboard(page);
    await sidebar(page).getByRole('link', { name: 'Business clients' }).click();
    await expect(page.getByRole('heading', { name: 'Business clients', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Add business client' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add business client' });
    await dialog.getByLabel('Company name').fill(hotel);
    await dialog.getByLabel('Contact person').fill('Front Desk');
    await dialog.getByLabel('Billing email').fill(`e2e-billing-${id.toLowerCase()}@example.com`);
    await dialog.getByLabel('Discount (%)').fill('10');
    await dialog.getByLabel('Currency').selectOption('EUR');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: hotel, level: 1 })).toBeVisible();
    await expect(page.getByText('Monthly invoice')).toBeVisible();
    await expect(page.getByText('10 %')).toBeVisible();
    const companyUrl = page.url();

    // 2. Book: vehicle 1 = Business / First Class to the airport in the morning.
    await page.getByRole('link', { name: 'Book rides' }).click();
    await expect(page.getByRole('heading', { name: `Book rides for ${hotel}` })).toBeVisible();
    await page.getByLabel('Email', { exact: true }).fill(concierge);
    await page.getByLabel('Cost centre / PO').fill('PO-E2E');

    await chooseClass(page.locator('#ride-0-categoryId'), 'Business / First Class');
    await page.locator('#ride-0-passengers').fill('2');
    await chooseAddress(page, page.locator('#ride-0-pickup'), 'Nyhavn', /Nyhavn/);
    await chooseAddress(page, page.locator('#ride-0-dropoff'), 'Copenhagen Airport', /Copenhagen Airport/);
    await page.locator('#ride-0-pickupAt').fill(inDays(3));
    await page.locator('#ride-0-time').fill('08:00');

    // Vehicles 2 and 3 = Group Coach, from the airport in the evening. "Add" copies the previous vehicle.
    await page.getByRole('button', { name: 'Add another vehicle' }).click();
    await chooseClass(page.locator('#ride-1-categoryId'), 'Group Coach');
    await page.locator('#ride-1-passengers').fill('14');
    await chooseAddress(page, page.locator('#ride-1-pickup'), 'Copenhagen Airport', /Copenhagen Airport/);
    await chooseAddress(page, page.locator('#ride-1-dropoff'), 'Nyhavn', /Nyhavn/);
    await page.locator('#ride-1-time').fill('18:00');

    // Group Coach has no online price: booking without the agreed price is refused.
    await page.getByRole('button', { name: 'Book 2 rides on account' }).click();
    await expect(page.getByText('Enter the price agreed for this Group Coach.')).toBeVisible();
    await page.locator('#ride-1-manualPriceMinor').fill('2500');

    await page.getByRole('button', { name: 'Add another vehicle' }).click();
    await chooseClass(page.locator('#ride-2-categoryId'), 'Group Coach');
    await page.locator('#ride-2-manualPriceMinor').fill('2500');
    await page.getByRole('button', { name: 'Book 3 rides on account' }).click();

    // 3. One order, three bookings; Group Coach at the agreed price, total shown.
    const done = page.getByRole('heading', { name: /^Order ORD-[A-Z0-9]{6} booked$/ });
    await expect(done).toBeVisible({ timeout: 30_000 });
    const orderReference = ((await done.textContent()) ?? '').match(/ORD-[A-Z0-9]{6}/)?.[0] ?? '';
    await expect(page.getByText(`3 rides are booked on the account of ${hotel}`)).toBeVisible();
    await expect(page.getByRole('link', { name: /^EUL-/ })).toHaveCount(3);
    await expect(page.getByRole('cell', { name: '€2,500.00' })).toHaveCount(2);
    await expectEmail(request, orderReference, '3 rides');

    // 4. The rides are on the hotel's account, on account (no card payment).
    await page.getByRole('link', { name: `Back to ${hotel}` }).click();
    // The Rides card (the page itself is a section too, so take the innermost one).
    const rides = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Rides', exact: true }) }).last();
    await expect(rides.getByText(orderReference)).toHaveCount(3);
    await rides.getByRole('link', { name: /^EUL-/ }).first().click();
    await expect(page.getByText('On account (invoiced to the client)')).toBeVisible();
    await expect(page.getByRole('link', { name: hotel })).toBeVisible();
    await expect(page.getByText('PO-E2E')).toBeVisible();

    // 5. A website message from the concierge is linked to the hotel automatically.
    const sent = await request.post(`${URLS.api}/public/enquiries`, {
      data: { type: 'BUSINESS', name: `E2E Concierge ${id}`, email: concierge, message: 'Please add a child seat to tomorrow’s ride.', language: 'en' },
    });
    expect(sent.status()).toBe(201);
    await page.goto(companyUrl); // fresh load: the account's requests list was cached a moment ago
    await expect(page.getByRole('link', { name: `E2E Concierge ${id}` })).toBeVisible();
  });
});
