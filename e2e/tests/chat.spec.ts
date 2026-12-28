import { expect, test } from '@playwright/test';
import { URLS } from '../support/env';

test.describe('WhatsApp and guided chat', () => {
  test('WhatsApp button opens a chat with +45 60 200 114 and a prefilled message', async ({ page }) => {
    await page.goto(`${URLS.website}/en/services`);
    const link = page.getByRole('link', { name: 'Chat with us on WhatsApp' }).first();
    await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/4560200114\?text=/);
    await expect(link).toHaveAttribute('target', '_blank');
    const text = new URL((await link.getAttribute('href')) ?? '').searchParams.get('text') ?? '';
    expect(text).toContain('Hello EU Limousine');
    expect(text).toContain('/en/services');
  });

  test('chat books an airport ride: opens the booking form with CPH and the passengers filled in', async ({ page }) => {
    await page.goto(`${URLS.website}/en`);
    await page.getByRole('button', { name: 'Chat with us' }).click();
    const chat = page.getByRole('dialog', { name: 'EU Limousine' });
    await chat.getByRole('button', { name: 'Book a ride or get a price' }).click();
    await chat.getByRole('button', { name: 'From Copenhagen Airport (CPH)' }).click();
    await chat.getByRole('button', { name: 'More passengers' }).click();
    await chat.getByRole('button', { name: 'Continue to prices' }).click();

    await expect(page).toHaveURL(/\/en\/book/);
    await expect(page.locator('#pickup')).toHaveValue(/Copenhagen Airport/i);
    await expect(page.locator('#passengers')).toHaveValue('2');
  });

  test('chat answers questions from the FAQ', async ({ page }) => {
    await page.goto(`${URLS.website}/en/about`);
    await page.getByRole('button', { name: 'Chat with us' }).click();
    const chat = page.getByRole('dialog', { name: 'EU Limousine' });
    await chat.getByRole('button', { name: 'Ask a question' }).click();
    await chat.getByRole('button', { name: 'Booking', exact: true }).click();
    await chat.getByRole('button', { name: 'Can I book for someone else?' }).click();
    await expect(chat.getByText("add the passenger's name and phone")).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(chat).toBeHidden();
  });
});
