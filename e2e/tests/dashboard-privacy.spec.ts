import { expect, test } from '@playwright/test';
import { loginToDashboard, sidebar } from '../support/dashboard';
import { URLS, uniqueId } from '../support/env';

/** GDPR: an admin downloads everything stored for one email address, then erases it. */
test.describe('Dashboard: privacy requests', () => {
  test('the privacy endpoints need a login', async ({ request }) => {
    const res = await request.post(`${URLS.api}/privacy/export`, { data: { email: 'someone@example.com' } });
    expect(res.status()).toBe(401);
  });

  test('a customer\'s data can be exported and erased', async ({ page, request }) => {
    const email = `e2e-privacy-${uniqueId().toLowerCase()}@example.com`;
    const sent = await request.post(`${URLS.api}/public/enquiries`, {
      data: { type: 'GENERAL', name: 'E2E Privacy', email, message: 'Please tell me about airport pickups.', language: 'en' },
    });
    expect(sent.status()).toBe(201);

    await loginToDashboard(page);
    await sidebar(page).getByRole('link', { name: 'Privacy requests' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy requests', level: 1 })).toBeVisible();
    await page.getByLabel('Customer email').fill(email);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download their data' }).click();
    expect((await download).suggestedFilename()).toMatch(/^privacy-export-\d{4}-\d{2}-\d{2}\.json$/);
    await expect(page.getByRole('status')).toContainText('1 messages');

    await page.getByRole('button', { name: 'Erase their data…' }).click();
    const dialog = page.getByRole('dialog', { name: "Erase this customer's data" });
    const erase = dialog.getByRole('button', { name: 'Erase permanently' });
    await expect(erase).toBeDisabled();
    await dialog.getByLabel('Reason').fill('E2E test: customer asked by email');
    await dialog.getByLabel(`Type ${email} to confirm`).fill(email);
    await erase.click();
    await expect(page.getByRole('status')).toContainText('1 messages');
    await expect(dialog).toBeHidden();

    await page.getByRole('button', { name: 'Download their data' }).click();
    await expect(page.getByRole('status')).toHaveText('Nothing is stored for this email address.');
  });
});
