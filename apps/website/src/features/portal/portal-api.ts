/**
 * Website → API for the company portal (docs/business-accounts.md, slice 4).
 * The access token lives in memory only (never localStorage); the refresh token is an HttpOnly cookie
 * on /portal/auth that this code never sees. Types come from the generated API client (type-only import).
 */
import type { PortalLinkInfoDto, PortalMeDto, PortalTokenResponseDto } from '@eul/api-client';

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080').replace(/\/$/, '');

export class PortalApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
let refreshing: Promise<PortalMeDto | null> | null = null;

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new PortalApiError(0, 'NETWORK', 'Network error');
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string; fieldErrors?: Record<string, string[]> };
  if (!res.ok) throw new PortalApiError(res.status, body.code ?? 'ERROR', body.message ?? 'Error', body.fieldErrors);
  return body as T;
}

function signedIn(tokens: PortalTokenResponseDto): PortalMeDto {
  accessToken = tokens.accessToken;
  return tokens.user;
}

export async function login(email: string, password: string): Promise<PortalMeDto> {
  return signedIn(await call<PortalTokenResponseDto>('/portal/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }));
}

/** Restores the session from the cookie (page load). Null when not signed in. One request at a time. */
export function restore(): Promise<PortalMeDto | null> {
  refreshing ??= call<PortalTokenResponseDto>('/portal/auth/refresh', { method: 'POST' })
    .then(signedIn)
    .catch(() => {
      accessToken = null;
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function logout(): Promise<void> {
  try {
    await call<void>('/portal/auth/logout', { method: 'POST' });
  } finally {
    accessToken = null;
  }
}

export const linkInfo = (token: string) =>
  call<PortalLinkInfoDto>('/portal/auth/link', { method: 'POST', body: JSON.stringify({ token }) });

export async function setPassword(token: string, password: string): Promise<PortalMeDto> {
  return signedIn(await call<PortalTokenResponseDto>('/portal/auth/set-password', { method: 'POST', body: JSON.stringify({ token, password }) }));
}

export const forgotPassword = (email: string) =>
  call<void>('/portal/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
