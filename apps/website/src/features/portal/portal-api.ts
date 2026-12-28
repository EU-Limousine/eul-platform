/**
 * Website → API for the company portal (docs/business-accounts.md, slice 4).
 * The access token lives in memory only (never localStorage); the refresh token is an HttpOnly cookie
 * on /portal/auth that this code never sees. Types come from the generated API client (type-only import).
 */
import type {
  CompanyOrderCreatedDto,
  InvitePortalUserDto,
  PortalClassPriceDto,
  PortalQuoteRequestCreatedDto,
  PortalQuoteRequestDto,
  PortalUserDto,
  UpdatePortalUserDto,
  PortalLinkInfoDto,
  PortalMeDto,
  PortalOrderDto,
  PortalPriceRequestDto,
  PortalRidePageDto,
  PortalTokenResponseDto,
} from '@eul/api-client';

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
/** The signed-in person, kept with the access token so moving between portal pages needs no new request. */
let currentUser: PortalMeDto | null = null;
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
  currentUser = tokens.user;
  return tokens.user;
}

export async function login(email: string, password: string): Promise<PortalMeDto> {
  return signedIn(await call<PortalTokenResponseDto>('/portal/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }));
}

/** Restores the session from the cookie (page load). Null when not signed in. One request at a time. */
export function restore(force = false): Promise<PortalMeDto | null> {
  if (!force && accessToken && currentUser) return Promise.resolve(currentUser);
  refreshing ??= call<PortalTokenResponseDto>('/portal/auth/refresh', { method: 'POST' })
    .then(signedIn)
    .catch(() => {
      accessToken = null;
      currentUser = null;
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
    currentUser = null;
  }
}

export const linkInfo = (token: string) =>
  call<PortalLinkInfoDto>('/portal/auth/link', { method: 'POST', body: JSON.stringify({ token }) });

export async function setPassword(token: string, password: string): Promise<PortalMeDto> {
  return signedIn(await call<PortalTokenResponseDto>('/portal/auth/set-password', { method: 'POST', body: JSON.stringify({ token, password }) }));
}

export const forgotPassword = (email: string) =>
  call<void>('/portal/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });

/**
 * Calls that need the signed-in person. The access token lives 15 minutes: on a 401 the session is
 * restored from the cookie once and the call repeated. Still 401 → signed out (the caller sends them to sign-in).
 */
async function authed<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await call<T>(path, init);
  } catch (err) {
    if (!(err instanceof PortalApiError) || err.status !== 401) throw err;
    if (!(await restore(true))) throw err;
    return call<T>(path, init);
  }
}

/** The API takes address + coordinates only (the place id stays in the browser; extra fields are refused). */
const place = (p: { address: string; lat: number; lng: number }) => ({ address: p.address, lat: p.lat, lng: p.lng });

export const getPrices = (trip: PortalPriceRequestDto) =>
  authed<PortalClassPriceDto[]>('/portal/prices', {
    method: 'POST',
    body: JSON.stringify({ ...trip, pickup: place(trip.pickup), dropoff: place(trip.dropoff) }),
  });

export const placeOrder = (order: PortalOrderDto) =>
  authed<CompanyOrderCreatedDto>('/portal/orders', {
    method: 'POST',
    body: JSON.stringify({ ...order, rides: order.rides.map((r) => ({ ...r, pickup: place(r.pickup), dropoff: place(r.dropoff) })) }),
  });

export const listRides = (when: 'upcoming' | 'past', page: number, pageSize = 20) =>
  authed<PortalRidePageDto>(`/portal/rides?when=${when}&page=${page}&pageSize=${pageSize}`);

export const requestQuote = (q: PortalQuoteRequestDto) =>
  authed<PortalQuoteRequestCreatedDto>('/portal/quote-requests', {
    method: 'POST',
    body: JSON.stringify({ ...q, pickup: place(q.pickup), dropoff: place(q.dropoff) }),
  });

// Company admins: colleagues' portal access.
export const listUsers = () => authed<PortalUserDto[]>('/portal/users');
export const inviteUser = (dto: InvitePortalUserDto) => authed<PortalUserDto>('/portal/users', { method: 'POST', body: JSON.stringify(dto) });
export const resendInvite = (id: string) => authed<void>(`/portal/users/${encodeURIComponent(id)}/resend`, { method: 'POST' });
export const updateUser = (id: string, dto: UpdatePortalUserDto) =>
  authed<PortalUserDto>(`/portal/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(dto) });
