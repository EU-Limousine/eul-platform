import { expect, test } from '@playwright/test';
import { URLS } from '../support/env';

/** Field limits on the website, and the API's protection against cross-site requests (CSRF). */
test.describe('Forms and request security', () => {
  test('contact form fields have limits and only accept sensible characters', async ({ page }) => {
    await page.goto(`${URLS.website}/en/contact`);

    // Phone: letters and symbols are dropped, + only at the start.
    await page.locator('#enq-phone').fill('abc+45 12#34+56\\x');
    await expect(page.locator('#enq-phone')).toHaveValue('+45 123456');

    // Email: no spaces. Name: one line, no angle brackets.
    await page.locator('#enq-email').fill(' test @demo.com ');
    await expect(page.locator('#enq-email')).toHaveValue('test@demo.com');
    await page.locator('#enq-name').fill('Ann <b>Smith</b>');
    await expect(page.locator('#enq-name')).toHaveValue('Ann bSmith/b');

    // Same limits as the API.
    await expect(page.locator('#enq-name')).toHaveAttribute('maxlength', '120');
    await expect(page.locator('#enq-email')).toHaveAttribute('maxlength', '200');
    await expect(page.locator('#enq-phone')).toHaveAttribute('maxlength', '20');
    await expect(page.locator('#enq-message')).toHaveAttribute('maxlength', '4000');

    // Long messages show how much room is left; nothing beyond the limit is kept.
    await page.locator('#enq-message').fill('x'.repeat(4100));
    await expect(page.locator('#enq-message')).toHaveValue('x'.repeat(4000));
    await expect(page.getByText('4,000 / 4,000')).toBeVisible();
  });

  test('the API refuses form posts that are not JSON (cross-site HTML forms)', async ({ request }) => {
    const res = await request.post(`${URLS.api}/public/enquiries`, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: 'type=GENERAL&name=Evil&email=evil%40example.com&message=hello+there+friend',
    });
    expect(res.status()).toBe(415);
  });

  test('the staff login cookie cannot be used from another website', async ({ request }) => {
    const res = await request.post(`${URLS.api}/auth/refresh`, { headers: { Origin: 'https://evil.example' } });
    expect(res.status()).toBe(403);
  });
});
