import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { ADMIN, IS_LOCAL, URLS, uniqueId } from '../support/env';
import { emailText } from '../support/mailpit';
import { chooseAddress, copenhagenDate } from '../support/website';

async function staffToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${URLS.api}/auth/login`, { data: { email: ADMIN.email, password: ADMIN.password, app: 'dashboard' } });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

async function acceptInvite(browser: Browser, request: APIRequestContext, email: string, name: string): Promise<{ page: Page; text: string }> {
  const text = await emailText(request, email, 'business portal');
  const link = /https?:\/\/\S+\/portal\/set-password#invite=[A-Za-z0-9_-]+/.exec(text)?.[0];
  expect(link, 'invite link in the email').toBeTruthy();
  const page = await (await browser.newContext()).newPage();
  await page.goto(link!);
  await page.getByLabel('New password').fill('Harbour-View-2027!');
  await page.getByLabel('Repeat password').fill('Harbour-View-2027!');
  await page.getByRole('button', { name: 'Save password and sign in' }).click();
  await expect(page.getByRole('heading', { name: `Welcome, ${name}` })).toBeVisible();
  return { page, text };
}

/**
 * Company portal, slice 5b (docs/business-accounts.md): a company admin invites a colleague and
 * removes their access again, bookers can't manage users, and a Group Coach is asked for as a
 * quote request that lands in Enquiries on the client's account.
 */
test.describe('Company portal: users and quote requests', () => {
  test.skip(!IS_LOCAL, 'Reads the invite emails from Mailpit (local only).');

  test('admin invites and removes a booker; quote request reaches Enquiries', async ({ browser, request }) => {
    test.setTimeout(180_000);
    const id = uniqueId().toLowerCase();
    const hotel = `E2E Team Hotel ${id}`;
    const adminEmail = `e2e-pt-admin-${id}@example.com`;
    const bookerEmail = `e2e-pt-booker-${id}@example.com`;

    const auth = { Authorization: `Bearer ${await staffToken(request)}` };
    const company = await request.post(`${URLS.api}/companies`, {
      headers: auth,
      data: { name: hotel, billingEmail: `billing-${id}@example.com`, billingMode: 'INVOICE', paymentTermsDays: 14, discountBps: 0, currency: 'EUR' },
    });
    expect(company.status()).toBe(201);
    const companyId = ((await company.json()) as { id: string }).id;
    const invited = await request.post(`${URLS.api}/companies/${companyId}/portal-users`, {
      headers: auth,
      data: { name: 'Front Desk Manager', email: adminEmail, role: 'CORPORATE_ADMIN', language: 'en' },
    });
    expect(invited.status()).toBe(201);

    // 1. The company admin invites a booker from the Users page.
    const { page: admin } = await acceptInvite(browser, request, adminEmail, 'Front Desk Manager');
    await admin.getByRole('link', { name: 'Users', exact: true }).click();
    await expect(admin.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
    const self = admin.getByRole('listitem').filter({ hasText: adminEmail });
    await expect(self).toContainText('you');
    await expect(self.getByRole('button')).toHaveCount(0); // no actions on yourself
    await admin.getByLabel('Name').fill('Night Manager');
    await admin.getByLabel('Email', { exact: true }).fill(bookerEmail);
    await admin.getByRole('button', { name: 'Send invite' }).click();
    await expect(admin.getByText('Invite sent to Night Manager.')).toBeVisible();
    await expect(admin.getByRole('listitem').filter({ hasText: bookerEmail })).toContainText('Invited');

    // 2. The booker signs in: invite names who sent it; no Users page for bookers.
    const { page: booker, text } = await acceptInvite(browser, request, bookerEmail, 'Night Manager');
    expect(text).toContain('Front Desk Manager has given you access');
    await expect(booker.getByRole('link', { name: 'Users', exact: true })).toHaveCount(0);
    await booker.goto(`${URLS.website}/en/portal/users`);
    await expect(booker.getByText('Only company admins can manage users.')).toBeVisible();

    // 3. A Group Coach can't be booked online: the booker asks for a quote.
    await booker.getByRole('link', { name: 'Book rides' }).first().click();
    await expect(booker.getByRole('heading', { name: 'Book rides' })).toBeVisible();
    await chooseAddress(booker, 'ride-0-pickup', 'Copenhagen Airport');
    await chooseAddress(booker, 'ride-0-dropoff', 'Nyhavn');
    await booker.locator('#ride-0-date').fill(copenhagenDate(5));
    await booker.locator('#ride-0-time').fill('18:00');
    await booker.locator('#ride-0-passengers').fill('14');
    await booker.locator('#ride-0-notes').fill('Conference guests, return at 23:00');
    const coach = booker.getByRole('listitem').filter({ hasText: 'Group Coach' });
    await expect(coach.getByRole('radio')).toBeDisabled();
    await coach.getByRole('button', { name: 'Request a quote' }).click();
    await expect(coach.getByText('Quote request sent')).toBeVisible();

    // …and it is in Enquiries on the client's account, with the trip.
    const enquiries = await request.get(`${URLS.api}/enquiries?companyId=${companyId}`, { headers: auth });
    expect(enquiries.status()).toBe(200);
    const items = ((await enquiries.json()) as { items: { topic: string | null; message: string; email: string }[] }).items;
    const quote = items.find((e) => e.topic === 'portal-quote');
    expect(quote, 'quote request in Enquiries').toBeTruthy();
    expect(quote!.email).toBe(bookerEmail);
    expect(quote!.message).toContain('Class: Group Coach');
    expect(quote!.message).toContain('Passengers: 14');
    expect(quote!.message).toContain('return at 23:00');

    // 4. The admin removes the booker's access: they are signed out.
    await admin.reload();
    const row = admin.getByRole('listitem').filter({ hasText: bookerEmail });
    await expect(row).toContainText('Active');
    await row.getByRole('button', { name: 'Remove access' }).click();
    await expect(admin.getByText('Night Manager no longer has access.')).toBeVisible();
    await expect(row).toContainText('No access');
    await booker.goto(`${URLS.website}/en/portal`);
    await expect(booker.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  });
});
