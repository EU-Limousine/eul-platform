import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import { ADMIN, URLS } from './env';

/**
 * Logins for tests. The API allows 10 staff logins per minute per address (auth.controller.ts), and a full
 * run logs in more often than that. So: one staff token is reused across tests (worker = 1 process), and a
 * login that gets 429 waits as long as the API says (Retry-After) and tries again.
 */
const TOKEN_REUSE_MS = 10 * 60_000; // access tokens live 15 minutes

let cached: { token: string; at: number } | null = null;

/** Waits out a 429 (Retry-After seconds, else a minute) and repeats the call, up to 3 times. */
export async function withRateLimitRetry(call: () => Promise<APIResponse>): Promise<APIResponse> {
  let res = await call();
  for (let attempt = 0; attempt < 3 && res.status() === 429; attempt++) {
    const seconds = Number(res.headers()['retry-after']) || 60;
    await new Promise((r) => setTimeout(r, (seconds + 1) * 1000));
    res = await call();
  }
  return res;
}

/** Access token for any staff user (dashboard or driver app). */
export async function apiLogin(request: APIRequestContext, email: string, password: string, app: 'dashboard' | 'driver'): Promise<string> {
  const res = await withRateLimitRetry(() => request.post(`${URLS.api}/auth/login`, { data: { email, password, app } }));
  expect(res.status(), await res.text()).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

/** The test admin's access token, reused while fresh. */
export async function staffToken(request: APIRequestContext): Promise<string> {
  if (cached && Date.now() - cached.at < TOKEN_REUSE_MS) return cached.token;
  const token = await apiLogin(request, ADMIN.email, ADMIN.password, 'dashboard');
  cached = { token, at: Date.now() };
  return token;
}
