import { expect, test, type APIRequestContext } from '@playwright/test';
import { loginToDashboard } from '../support/dashboard';
import { ADMIN, IS_LOCAL, URLS, uniqueId } from '../support/env';
import { emailText } from '../support/mailpit';

/** Staff access token through the API (no browser), for setting up a business client. */
async function staffToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${URLS.api}/auth/login`, { data: { email: ADMIN.email, password: ADMIN.password, app: 'dashboard' } });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

function linkFrom(text: string, kind: 'invite' | 'reset'): string {
  const link = new RegExp(`https?://\\S+/portal/set-password#${kind}=[A-Za-z0-9_-]+`).exec(text)?.[0];
  expect(link, `${kind} link in the email`).toBeTruthy();
  return link!;
}

/**
 * Company portal sign-in (docs/business-accounts.md, slice 4): staff invite a hotel's employee,
 * they choose a password from the email link, sign out and in, reset a forgotten password, and lose
 * access when staff remove it. Portal and staff logins never open each other's doors.
 */
test.describe('Company portal: sign-in', () => {
  test.skip(!IS_LOCAL, 'Reads the invite and reset emails from Mailpit (local only).');

  test('invite → choose password → sign out and in → reset → access removed', async ({ page, request }) => {
    test.setTimeout(120_000);
    const id = uniqueId().toLowerCase();
    const hotel = `E2E Portal Hotel ${id}`;
    const email = `e2e-portal-${id}@example.com`;
    const first = 'Harbour-View-2027!';
    const second = 'Nyhavn-Canal-Boats-88';

    // 1. Staff add the hotel and invite its front-desk manager as company admin.
    const token = await staffToken(request);
    const auth = { Authorization: `Bearer ${token}` };
    const company = await request.post(`${URLS.api}/companies`, {
      headers: auth,
      data: { name: hotel, billingEmail: `billing-${id}@example.com`, billingMode: 'INVOICE', paymentTermsDays: 14, discountBps: 1000, currency: 'EUR' },
    });
    expect(company.status()).toBe(201);
    const companyId = ((await company.json()) as { id: string }).id;
    const invited = await request.post(`${URLS.api}/companies/${companyId}/portal-users`, {
      headers: auth,
      data: { name: 'Front Desk Manager', email, role: 'CORPORATE_ADMIN', language: 'en' },
    });
    expect(invited.status()).toBe(201);
    const customerId = ((await invited.json()) as { id: string; status: string }).id;

    // 2. The invite link: who it is for, password rules, then signed in.
    const inviteLink = linkFrom(await emailText(request, email, 'business portal'), 'invite');
    await page.goto(inviteLink);
    await expect(page.getByRole('heading', { name: 'Welcome to the business portal' })).toBeVisible();
    await expect(page.getByText(`Front Desk Manager, choose a password for ${hotel}.`)).toBeVisible();
    expect(page.url()).not.toContain('#invite='); // token removed from the address bar
    await page.getByLabel('New password').fill('too-short');
    await page.getByRole('button', { name: 'Save password and sign in' }).click();
    await expect(page.getByText('Use at least 12 characters.')).toBeVisible();
    await page.getByLabel('New password').fill(first);
    await page.getByLabel('Repeat password').fill(`${first}x`);
    await page.getByRole('button', { name: 'Save password and sign in' }).click();
    await expect(page.getByText('The passwords are not the same.')).toBeVisible();
    await page.getByLabel('Repeat password').fill(first);
    await page.getByRole('button', { name: 'Save password and sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome, Front Desk Manager' })).toBeVisible();
    await expect(page.getByText('Company admin')).toBeVisible();
    await expect(page.getByText('10 %')).toBeVisible();

    // 3. The same link cannot be used twice.
    await page.goto(inviteLink);
    await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();

    // 4. Sign out, wrong password, right password.
    await page.goto(`${URLS.website}/en/portal`);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    await page.locator('#portal-email').fill(email);
    await page.locator('#portal-password').fill('Wrong-password-123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
    await page.locator('#portal-password').fill(first);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome, Front Desk Manager' })).toBeVisible();

    // 5. Staying signed in: a reload restores the session from the cookie.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome, Front Desk Manager' })).toBeVisible();

    // 6. Forgot password → reset link → new password; the old one stops working.
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('link', { name: 'Forgot your password?' }).click();
    // Wait for the new page: the sign-in page also has an "Email" field.
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await page.locator('#forgot-email').fill(email);
    await page.getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByText(`If ${email} has a portal account, a link is on its way.`)).toBeVisible();
    await page.goto(linkFrom(await emailText(request, email, 'reset'), 'reset'));
    await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
    await page.getByLabel('New password').fill(second);
    await page.getByLabel('Repeat password').fill(second);
    await page.getByRole('button', { name: 'Save password and sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome, Front Desk Manager' })).toBeVisible();
    const oldLogin = await request.post(`${URLS.api}/portal/auth/login`, { data: { email, password: first } });
    expect(oldLogin.status()).toBe(401);

    // 7. Portal and staff logins never open each other's doors.
    const portalLogin = await request.post(`${URLS.api}/portal/auth/login`, { data: { email, password: second } });
    expect(portalLogin.status()).toBe(200);
    const portalToken = ((await portalLogin.json()) as { accessToken: string }).accessToken;
    expect((await request.get(`${URLS.api}/companies`, { headers: { Authorization: `Bearer ${portalToken}` } })).status()).toBe(401);
    expect((await request.get(`${URLS.api}/portal/auth/me`, { headers: auth })).status()).toBe(401);
    expect((await request.get(`${URLS.api}/portal/auth/me`, { headers: { Authorization: `Bearer ${portalToken}` } })).status()).toBe(200);

    // 8. Staff see the person as active in the dashboard, then remove access: signed out at once.
    await loginToDashboard(page);
    await page.goto(`${URLS.dashboard}/companies/${companyId}`);
    const card = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Portal users', exact: true }) }).last();
    await expect(card.getByText('Front Desk Manager')).toBeVisible();
    await expect(card.getByText('Active', { exact: true })).toBeVisible();
    const removed = await request.patch(`${URLS.api}/companies/${companyId}/portal-users/${customerId}`, { headers: auth, data: { active: false } });
    expect(removed.status()).toBe(200);
    expect((await request.post(`${URLS.api}/portal/auth/login`, { data: { email, password: second } })).status()).toBe(401);
    await page.goto(`${URLS.website}/en/portal`);
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  });

  test('forgot password gives the same answer for unknown emails', async ({ request }) => {
    const res = await request.post(`${URLS.api}/portal/auth/forgot-password`, { data: { email: `nobody-${uniqueId().toLowerCase()}@example.com` } });
    expect(res.status()).toBe(204);
  });
});
