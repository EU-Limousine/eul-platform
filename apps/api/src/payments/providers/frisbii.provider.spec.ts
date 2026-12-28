import { createHmac } from 'node:crypto';
import { InvalidWebhookSignatureError } from '../payment-provider';
import { FrisbiiProvider, mapChargeState, rideAmount, validSignature } from './frisbii.provider';

const CHECKOUT = '0b6f4e3a-2f0e-4c39-9a51-6a3f4b1f2c11';
const SECRET = 'whsec_test';

type Call = { url: string; init: RequestInit };

function mockFetch(...responses: { status?: number; body: unknown }[]) {
  const calls: Call[] = [];
  const queue = [...responses];
  global.fetch = jest.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = queue.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return calls;
}

function call(calls: Call[], n: number): Call {
  const c = calls[n];
  if (!c) throw new Error(`fetch call #${n} was not made`);
  return c;
}

const sent = (c: Call) => JSON.parse(String(c.init.body)) as Record<string, unknown>;

function provider(webhookSecret = SECRET) {
  return new FrisbiiProvider({ apiKey: 'priv_test', webhookSecret, apiPublicUrl: 'https://api.example.com' });
}

const settled = { handle: CHECKOUT, state: 'settled', amount: 45000, currency: 'DKK' };

describe('Frisbii states and signatures', () => {
  it('maps charge states', () => {
    expect(mapChargeState('settled')).toBe('PAID');
    expect(mapChargeState('failed')).toBe('FAILED');
    expect(mapChargeState('cancelled')).toBe('CANCELLED');
    expect(mapChargeState('authorized')).toBe('PENDING');
    expect(mapChargeState('created')).toBe('PENDING');
  });

  it('checks hex(HMAC-SHA256(secret, timestamp + id))', () => {
    const sig = createHmac('sha256', SECRET).update('2026-12-10T10:00:00.000Z' + 'evt1').digest('hex');
    expect(validSignature(SECRET, '2026-12-10T10:00:00.000Z', 'evt1', sig)).toBe(true);
    expect(validSignature(SECRET, '2026-12-10T10:00:00.000Z', 'evt2', sig)).toBe(false);
    expect(validSignature('other', '2026-12-10T10:00:00.000Z', 'evt1', sig)).toBe(false);
  });
});

describe('FrisbiiProvider', () => {
  it('creates an instant-settle charge session and returns the payment page', async () => {
    const calls = mockFetch({ body: { id: 'cs_1', url: 'https://checkout.reepay.com/#/cs_1' } });
    const result = await provider().createPayment({
      checkoutId: CHECKOUT,
      amount: { amountMinor: 45000, currency: 'DKK' },
      description: 'EU Limousine – Business Class',
      customerEmail: 'anna@example.com',
      returnUrl: 'unused',
      idempotencyKey: CHECKOUT,
      language: 'rm',
    });
    expect(result).toEqual({ providerPaymentId: CHECKOUT, redirectUrl: 'https://checkout.reepay.com/#/cs_1' });
    const c = call(calls, 0);
    expect(c.url).toBe('https://checkout-api.frisbii.com/v1/session/charge');
    expect((c.init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('priv_test:').toString('base64')}`);
    const body = sent(c);
    expect(body.settle).toBe(true);
    expect(body.order).toMatchObject({ handle: CHECKOUT, amount: 45000, currency: 'DKK' });
    expect(body.locale).toBe('de_DE');
    expect(body.accept_url).toBe(`https://api.example.com/payments/frisbii/accept?checkout=${CHECKOUT}`);
  });

  it('a signed webhook becomes PAID only after Frisbii confirms the charge', async () => {
    const calls = mockFetch({ body: settled });
    const timestamp = '2026-12-10T10:00:00.000Z';
    const id = 'evt_1';
    const signature = createHmac('sha256', SECRET).update(timestamp + id).digest('hex');
    const event = await provider().parseWebhook(Buffer.from(JSON.stringify({ id, timestamp, signature, event_type: 'invoice_settled', invoice: CHECKOUT })));
    expect(call(calls, 0).url).toBe(`https://api.frisbii.com/v1/charge/${CHECKOUT}`);
    expect(event).toEqual({
      eventId: `frisbii:${CHECKOUT}:settled`,
      type: 'charge.settled',
      providerPaymentId: CHECKOUT,
      status: 'PAID',
      amount: { amountMinor: 45000, currency: 'DKK' },
    });
  });

  it('refuses a webhook with a wrong signature before calling Frisbii', async () => {
    const calls = mockFetch({ body: settled });
    const body = { id: 'evt_1', timestamp: 't', signature: 'deadbeef', invoice: CHECKOUT };
    await expect(provider().parseWebhook(Buffer.from(JSON.stringify(body)))).rejects.toBeInstanceOf(InvalidWebhookSignatureError);
    expect(calls).toHaveLength(0);
  });

  it('the customer return (no signature) is still decided by Frisbii\'s own answer', async () => {
    mockFetch({ body: { ...settled, state: 'failed' } });
    const event = await provider().parseWebhook(Buffer.from(JSON.stringify({ invoice: CHECKOUT })));
    expect(event.status).toBe('FAILED');
  });

  it('compares the ride price without the card surcharge (company and non-EU cards)', async () => {
    mockFetch({ body: { ...settled, amount: 46_346, surcharge_fee: 1_346 } });
    const event = await provider().parseWebhook(Buffer.from(JSON.stringify({ invoice: CHECKOUT })));
    expect(event.amount).toEqual({ amountMinor: 45000, currency: 'DKK' });
  });

  it('ignores a surcharge field that makes no sense', () => {
    expect(rideAmount({ amount: 45000 })).toBe(45000);
    expect(rideAmount({ amount: 45000, surcharge_fee: 0 })).toBe(45000);
    expect(rideAmount({ amount: 45000, surcharge_fee: -5 })).toBe(45000);
    expect(rideAmount({ amount: 45000, surcharge_fee: 45000 })).toBe(45000);
    expect(rideAmount({ amount: 45000, surcharge_fee: 12.5 })).toBe(45000);
  });

  it('rejects unknown charges and bad input', async () => {
    mockFetch({ status: 404, body: { code: 1, error: 'Not found' } });
    await expect(provider().parseWebhook(Buffer.from(JSON.stringify({ invoice: CHECKOUT })))).rejects.toBeInstanceOf(InvalidWebhookSignatureError);
    await expect(provider().parseWebhook(Buffer.from('not json'))).rejects.toBeInstanceOf(InvalidWebhookSignatureError);
    await expect(provider().parseWebhook(Buffer.from(JSON.stringify({ invoice: 'bad handle!' })))).rejects.toBeInstanceOf(InvalidWebhookSignatureError);
  });

  it('refunds with an idempotency key', async () => {
    const calls = mockFetch({ body: { id: 'rf_1', state: 'refunded' } });
    const refund = await provider().refund({ providerPaymentId: CHECKOUT, amount: { amountMinor: 20000, currency: 'DKK' }, reason: 'late', idempotencyKey: 'r1' });
    expect(refund).toEqual({ providerRefundId: 'rf_1', status: 'SUCCEEDED' });
    const c = call(calls, 0);
    expect(c.url).toBe('https://api.frisbii.com/v1/refund');
    expect(sent(c)).toMatchObject({ invoice: CHECKOUT, amount: 20000, key: 'r1' });
  });

  it('turns an API error into an error without the key', async () => {
    mockFetch({ status: 401, body: { error: 'Unauthorized' } });
    await expect(provider().getPayment(CHECKOUT)).rejects.toThrow(/HTTP 401/);
  });
});
