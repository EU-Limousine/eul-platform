import { create } from 'zustand';
import { apiUrl, configureHttp, http } from '@eul/api-client';
import { forgetThisDevice } from '@/push/use-push';
import { runtimeConfig } from '@/shared/runtime';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  roles: string[];
  permissions: string[];
}

interface TokenResponse {
  accessToken: string;
  expiresIn: number;
  user: SessionUser;
}

interface SessionState {
  accessToken: string | null; // memory only — never localStorage/sessionStorage
  user: SessionUser | null;
  setSession: (accessToken: string, user: SessionUser) => void;
  clear: () => void;
}

export const useSession = create<SessionState>((set) => ({
  accessToken: null,
  user: null,
  setSession: (accessToken, user) => set({ accessToken, user }),
  clear: () => set({ accessToken: null, user: null }),
}));

/** Only driver accounts may use this app; anything else is treated as signed out. */
function accept(body: TokenResponse): boolean {
  if (!body.user.roles.includes('DRIVER')) {
    useSession.getState().clear();
    return false;
  }
  useSession.getState().setSession(body.accessToken, body.user);
  return true;
}

/** Uses the HttpOnly refresh cookie to get a new access token. This is how a driver stays signed in. */
export async function refreshSession(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/auth/refresh'), { method: 'POST', credentials: 'include' });
    if (!res.ok) {
      useSession.getState().clear();
      return false;
    }
    return accept((await res.json()) as TokenResponse);
  } catch {
    return false;
  }
}

/** Step 1: the API emails a 6-digit code (it answers the same for every email). */
export function requestCode(email: string): Promise<void> {
  return http<void>('/auth/driver/code', { method: 'POST', body: JSON.stringify({ email }) });
}

/** Step 2: the code signs the driver in and sets the refresh cookie. */
export async function verifyCode(email: string, code: string): Promise<void> {
  const body = await http<TokenResponse>('/auth/driver/verify', { method: 'POST', body: JSON.stringify({ email, code }) });
  accept(body);
}

export async function logout(): Promise<void> {
  await forgetThisDevice(); // while still signed in, so the API accepts it
  try {
    await http<void>('/auth/logout', { method: 'POST' });
  } finally {
    useSession.getState().clear();
  }
}

/** On app start the token is gone (memory only); try the refresh cookie once. */
let restoring: Promise<boolean> | null = null;
export function restoreSession(): Promise<boolean> {
  if (useSession.getState().accessToken) return Promise.resolve(true);
  restoring ??= refreshSession().finally(() => {
    restoring = null;
  });
  return restoring;
}

export function setupHttp(onSessionExpired: () => void): void {
  configureHttp({
    baseUrl: runtimeConfig.apiUrl,
    getAccessToken: () => useSession.getState().accessToken,
    refresh: refreshSession,
    onSessionExpired: () => {
      useSession.getState().clear();
      onSessionExpired();
    },
  });
}
