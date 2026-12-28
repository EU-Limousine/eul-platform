import type { NextFunction, Request, Response } from 'express';
import { csrfProtection, hasBody, isJson } from './csrf';

const ORIGINS = ['https://eulimousine.com', 'https://app.eulimousine.com'];

function run(req: Partial<Request>): { status?: number; body?: unknown; passed: boolean } {
  const out: { status?: number; body?: unknown; passed: boolean } = { passed: false };
  const res = {
    status(code: number) {
      out.status = code;
      return this;
    },
    json(body: unknown) {
      out.body = body;
      return this;
    },
  } as unknown as Response;
  const next: NextFunction = () => {
    out.passed = true;
  };
  csrfProtection(ORIGINS)({ method: 'POST', path: '/public/enquiries', headers: {}, ...req } as Request, res, next);
  return out;
}

describe('JSON only', () => {
  it('recognises JSON content types', () => {
    expect(isJson('application/json')).toBe(true);
    expect(isJson('application/json; charset=utf-8')).toBe(true);
    expect(isJson('application/vnd.api+json')).toBe(true);
    expect(isJson('text/plain')).toBe(false);
    expect(isJson('application/x-www-form-urlencoded')).toBe(false);
    expect(isJson(undefined)).toBe(false);
  });

  it('knows when a request carries data', () => {
    expect(hasBody({ headers: { 'content-length': '12' } })).toBe(true);
    expect(hasBody({ headers: { 'transfer-encoding': 'chunked' } })).toBe(true);
    expect(hasBody({ headers: { 'content-length': '0' } })).toBe(false);
    expect(hasBody({ headers: {} })).toBe(false);
  });

  it('refuses a cross-site HTML form post (urlencoded, multipart, text/plain)', () => {
    for (const type of ['application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'text/plain']) {
      const r = run({ headers: { 'content-type': type, 'content-length': '20' } });
      expect(r).toMatchObject({ status: 415, passed: false });
    }
  });

  it('lets JSON and bodiless posts through', () => {
    expect(run({ headers: { 'content-type': 'application/json', 'content-length': '20' } }).passed).toBe(true);
    expect(run({ path: '/fake-pay/abc/pay', headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': '0' } }).passed).toBe(true);
    expect(run({ method: 'GET', headers: { 'content-type': 'text/plain', 'content-length': '5' } }).passed).toBe(true);
  });
});

describe('login cookie endpoints', () => {
  const json = { 'content-type': 'application/json', 'content-length': '2' };

  it('refuses /auth requests from another website', () => {
    const r = run({ path: '/auth/refresh', headers: { ...json, origin: 'https://evil.example' } });
    expect(r).toMatchObject({ status: 403, passed: false });
  });

  it('protects the company portal cookie the same way', () => {
    expect(run({ path: '/portal/auth/refresh', headers: { ...json, origin: 'https://evil.example' } })).toMatchObject({ status: 403 });
    expect(run({ path: '/portal/auth/refresh', headers: { ...json, origin: 'https://eulimousine.com' } }).passed).toBe(true);
  });

  it('allows our own websites and non-browser clients (no Origin)', () => {
    expect(run({ path: '/auth/refresh', headers: { ...json, origin: 'https://app.eulimousine.com' } }).passed).toBe(true);
    expect(run({ path: '/auth/login', headers: json }).passed).toBe(true);
  });

  it('does not restrict other paths by origin (CORS handles reading the answer)', () => {
    expect(run({ path: '/public/quotes', headers: { ...json, origin: 'https://evil.example' } }).passed).toBe(true);
  });
});
