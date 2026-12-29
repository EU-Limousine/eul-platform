import { expect, test, type APIRequestContext } from '@playwright/test';
import { ADMIN, IS_LOCAL, URLS, uniqueId } from '../support/env';
import { emailText } from '../support/mailpit';

async function staffToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${URLS.api}/auth/login`, { data: { email: ADMIN.email, password: ADMIN.password, app: 'dashboard' } });
  expect(res.status()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

/**
 * Driver app login by email code and the driver's own endpoints (docs/driver-app.md):
 * same answer for unknown emails, wrong codes refused, the right code works once,
 * the driver sees only their own profile and can go on and off duty.
 */
test.describe('Driver app login', () => {
  test.skip(!IS_LOCAL, 'Reads the login code from Mailpit (local only).');

  test('a driver logs in with an email code and goes on duty', async ({ request }) => {
    const id = uniqueId().toLowerCase();
    const email = `drv-${id}@example.com`;
    const admin = { Authorization: `Bearer ${await staffToken(request)}` };
    const created = await request.post(`${URLS.api}/drivers`, {
      headers: admin,
      data: { email, name: `App Driver ${id}`, password: 'App-Driver-2027!', workPhone: '+45 33 44 55 66', driverType: 'EMPLOYEE' },
    });
    expect(created.ok(), await created.text()).toBe(true);

    // Unknown email: the same 204, so nobody can find out who is a driver.
    expect((await request.post(`${URLS.api}/auth/driver/code`, { data: { email: `nobody-${id}@example.com` } })).status()).toBe(204);

    const sentAt = new Date().toISOString();
    expect((await request.post(`${URLS.api}/auth/driver/code`, { data: { email: email.toUpperCase() } })).status()).toBe(204);
    const code = /(\d{3}) (\d{3})/.exec(await emailText(request, email, 'login code', sentAt));
    expect(code).not.toBeNull();
    const digits = `${code![1]}${code![2]}`;

    const wrong = await request.post(`${URLS.api}/auth/driver/verify`, { data: { email, code: digits === '000000' ? '111111' : '000000' } });
    expect(wrong.status()).toBe(401);
    expect(((await wrong.json()) as { code: string }).code).toBe('INVALID_CODE');

    const ok = await request.post(`${URLS.api}/auth/driver/verify`, { data: { email, code: `${code![1]} ${code![2]}` } });
    expect(ok.status(), await ok.text()).toBe(200);
    expect(ok.headers()['set-cookie']).toContain('eul_rt=');
    const token = ((await ok.json()) as { accessToken: string }).accessToken;
    // The code works only once.
    expect((await request.post(`${URLS.api}/auth/driver/verify`, { data: { email, code: digits } })).status()).toBe(401);

    const driver = { Authorization: `Bearer ${token}` };
    const me = await request.get(`${URLS.api}/driver/me`, { headers: driver });
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({ email, onDuty: false, vehicle: null });

    const on = await request.post(`${URLS.api}/driver/duty`, { headers: driver, data: { onDuty: true } });
    expect(on.status()).toBe(200);
    expect(((await on.json()) as { onDuty: boolean }).onDuty).toBe(true);
    await request.post(`${URLS.api}/driver/duty`, { headers: driver, data: { onDuty: false } });

    // Push: this phone is saved for the driver; endpoints that aren't a real push service are refused.
    expect((await request.get(`${URLS.api}/push/public-key`)).status()).toBe(200);
    const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${id}`;
    const keys = { p256dh: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U', auth: 'tBHItJI5svbpez7KI4CCXg' };
    const evil = await request.post(`${URLS.api}/push/subscriptions`, { headers: driver, data: { endpoint: 'https://evil.example/push', keys, app: 'driver' } });
    expect(evil.status()).toBe(400);
    expect((await request.post(`${URLS.api}/push/subscriptions`, { headers: driver, data: { endpoint, keys, app: 'driver' } })).status()).toBe(204);
    expect((await request.post(`${URLS.api}/push/subscriptions`, { headers: admin, data: { endpoint, keys, app: 'driver' } })).status()).toBe(400); // not a driver
    expect((await request.post(`${URLS.api}/push/test`, { headers: driver })).status()).toBe(204);
    expect((await request.delete(`${URLS.api}/push/subscriptions`, { headers: driver, data: { endpoint } })).status()).toBe(204);

    // Staff tokens can't use the driver endpoints, and drivers can't use the dashboard's.
    expect((await request.get(`${URLS.api}/driver/me`, { headers: admin })).status()).toBe(403);
    expect((await request.get(`${URLS.api}/drivers`, { headers: driver })).status()).toBe(403);
  });
});
