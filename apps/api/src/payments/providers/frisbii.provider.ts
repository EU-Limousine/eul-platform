import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  InvalidWebhookSignatureError,
  type CreatePaymentInput,
  type Money,
  type PaymentProvider,
  type ProviderEvent,
  type ProviderPaymentStatus,
} from '../payment-provider';

/**
 * Flatpay Online (D-01). Flatpay's online payments run on Frisbii (formerly Reepay): we use Frisbii's
 * public API with the private API key Flatpay issues.
 *
 * Flow:
 * 1. createPayment → Checkout API `POST /v1/session/charge` with `settle: true` (money taken when the
 *    customer pays, D-01 "prepay at booking"). order.handle = our checkout id. The answer holds the
 *    URL of Frisbii's hosted payment page; the website sends the customer there. Card and MobilePay
 *    details are typed on that page only (PCI-DSS SAQ A).
 * 2. After paying, Frisbii sends the customer to our API (accept / cancel URL) and posts webhooks.
 * 3. We NEVER trust either of them for the result: parseWebhook takes only the order handle and asks
 *    `GET /v1/charge/{handle}` for the real state and amount. If a webhook secret is set, webhook
 *    signatures are checked too (HMAC-SHA256 of timestamp + id).
 * 4. Refunds → `POST /v1/refund` with an idempotency key.
 */
export interface FrisbiiConfig {
  /** Private API key from Flatpay (`priv_…`): Secret Manager `frisbii-api-key`. Test and live keys differ. */
  apiKey: string;
  /** Webhook secret (Secret Manager `frisbii-webhook-secret`); empty = signatures not checked (state is always fetched). */
  webhookSecret: string;
  /** Our API's public URL; the customer comes back to {apiPublicUrl}/payments/frisbii/{accept|cancel}. */
  apiPublicUrl: string;
  /** Warning logger (the module passes Nest's Logger; this file stays free of Nest so unit tests load it). */
  warn?: (message: string) => void;
  /** Overridable for tests. */
  apiUrl?: string;
  checkoutApiUrl?: string;
}

export const FRISBII_RETURN_KINDS = ['accept', 'cancel'] as const;
export type FrisbiiReturnKind = (typeof FRISBII_RETURN_KINDS)[number];

/** Frisbii's payment page languages; Romansh customers get German. */
const PAGE_LOCALE: Record<string, string> = {
  en: 'en_GB',
  da: 'da_DK',
  de: 'de_DE',
  fr: 'fr_FR',
  es: 'es_ES',
  it: 'it_IT',
  rm: 'de_DE',
};

/** Order handles: Frisbii allows [a-zA-Z0-9_.-@]; our checkout ids are UUIDs. */
const HANDLE = /^[a-zA-Z0-9_.\-@]{1,64}$/;

/**
 * Frisbii charge state → ours. We create charges with settle=true, so `settled` is paid.
 * `authorized` (reserved, not taken) stays PENDING and is logged: it should not happen with
 * instant settle; if a payment method does it, it needs a look (Frisbii admin → settle).
 */
export function mapChargeState(state: string): ProviderPaymentStatus {
  switch (state) {
    case 'settled':
      return 'PAID';
    case 'failed':
      return 'FAILED';
    case 'cancelled':
      return 'CANCELLED';
    default:
      return 'PENDING'; // created, pending, authorized
  }
}

/** hex(HMAC-SHA256(secret, timestamp + id)), compared in constant time. */
export function validSignature(secret: string, timestamp: string, id: string, signature: string): boolean {
  const expected = createHmac('sha256', secret).update(timestamp + id).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

interface Charge {
  handle: string;
  state: string;
  /** Amount taken from the customer, surcharge included. */
  amount: number;
  currency: string;
  /**
   * Card fee Frisbii added on top of our price (Flatpay "surcharge"; only company cards and cards from
   * outside Europe, never private EU cards). Not ours: it is taken off before comparing with the quote.
   * TODO(verify): field name not in Frisbii's public docs; confirm with a company test card in the test account.
   */
  surcharge_fee?: number;
}

/** What the customer paid for the ride itself: the charged amount minus any card surcharge. */
export function rideAmount(charge: { amount: number; surcharge_fee?: number }): number {
  const fee = charge.surcharge_fee ?? 0;
  return Number.isInteger(fee) && fee > 0 && fee < charge.amount ? charge.amount - fee : charge.amount;
}

const CURRENCIES: Money['currency'][] = ['DKK', 'EUR', 'USD'];

export class FrisbiiProvider implements PaymentProvider {
  readonly name = 'frisbii';
  private readonly auth: string;
  private readonly apiUrl: string;
  private readonly checkoutApiUrl: string;

  constructor(private readonly config: FrisbiiConfig) {
    // Basic auth: private key as user name, empty password.
    this.auth = `Basic ${Buffer.from(`${config.apiKey}:`).toString('base64')}`;
    this.apiUrl = config.apiUrl ?? 'https://api.frisbii.com/v1';
    this.checkoutApiUrl = config.checkoutApiUrl ?? 'https://checkout-api.frisbii.com/v1';
  }

  returnUrl(kind: FrisbiiReturnKind, checkoutId: string): string {
    return `${this.config.apiPublicUrl}/payments/frisbii/${kind}?checkout=${encodeURIComponent(checkoutId)}`;
  }

  async createPayment(input: CreatePaymentInput) {
    const session = await this.request<{ id: string; url: string }>(`${this.checkoutApiUrl}/session/charge`, 'POST', {
      order: {
        handle: input.checkoutId,
        amount: input.amount.amountMinor,
        currency: input.amount.currency,
        ordertext: input.description,
        customer: {
          email: input.customerEmail,
          ...(input.customerPhone ? { phone: input.customerPhone } : {}),
          generate_handle: true,
        },
      },
      settle: true,
      locale: PAGE_LOCALE[input.language ?? 'en'] ?? 'en_GB',
      accept_url: this.returnUrl('accept', input.checkoutId),
      cancel_url: this.returnUrl('cancel', input.checkoutId),
    });
    if (!session?.url) throw new Error('Frisbii did not return a payment page URL');
    // The checkout id is the Frisbii order handle: one key for returns, webhooks, status and refunds.
    return { providerPaymentId: input.checkoutId, redirectUrl: session.url };
  }

  async getPayment(providerPaymentId: string): Promise<ProviderPaymentStatus> {
    const charge = await this.charge(providerPaymentId);
    return charge ? mapChargeState(charge.state) : 'PENDING';
  }

  async refund(input: { providerPaymentId: string; amount: Money; reason: string; idempotencyKey: string }) {
    const refund = await this.request<{ id: string; state: string }>(`${this.apiUrl}/refund`, 'POST', {
      invoice: input.providerPaymentId,
      amount: input.amount.amountMinor,
      key: input.idempotencyKey,
      text: input.reason.slice(0, 200),
    });
    const status = refund?.state === 'refunded' ? 'SUCCEEDED' : refund?.state === 'processing' ? 'PENDING' : 'FAILED';
    return { providerRefundId: refund?.id ?? input.idempotencyKey, status } as const;
  }

  /**
   * Accepts a Frisbii webhook ({ id, timestamp, signature, event_type, invoice }) or our own return
   * call ({ invoice }). Either way only the order handle is used; state and amount come from the API.
   */
  async parseWebhook(rawBody: Buffer): Promise<ProviderEvent> {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
    } catch {
      throw new InvalidWebhookSignatureError('Not JSON');
    }
    const handle = typeof body.invoice === 'string' ? body.invoice : '';
    if (!HANDLE.test(handle)) throw new InvalidWebhookSignatureError('Missing invoice handle');

    if (typeof body.signature === 'string' && this.config.webhookSecret) {
      const ok = validSignature(this.config.webhookSecret, String(body.timestamp ?? ''), String(body.id ?? ''), body.signature);
      if (!ok) throw new InvalidWebhookSignatureError('Bad Frisbii webhook signature');
    }

    const charge = await this.charge(handle);
    if (!charge || charge.handle !== handle) throw new InvalidWebhookSignatureError('Unknown Frisbii charge');
    const currency = CURRENCIES.find((c) => c === charge.currency);
    if (!currency) throw new Error(`Frisbii charge ${handle} has unsupported currency ${charge.currency}`);

    const status = mapChargeState(charge.state);
    if (charge.state === 'authorized') this.config.warn?.(`Frisbii charge ${handle} is authorized but not settled`);
    const amountMinor = rideAmount(charge);
    if (amountMinor !== charge.amount) this.config.warn?.(`Frisbii charge ${handle} includes a card surcharge of ${charge.amount - amountMinor}`);

    return {
      // Same charge + same state = same event (webhooks are retried; return + webhook both arrive).
      eventId: `frisbii:${handle}:${charge.state}`,
      type: `charge.${charge.state}`,
      providerPaymentId: handle,
      status,
      amount: { amountMinor, currency },
    };
  }

  // ───────── HTTP ─────────

  private async charge(handle: string): Promise<Charge | undefined> {
    return this.request<Charge>(`${this.apiUrl}/charge/${encodeURIComponent(handle)}`, 'GET', undefined, true);
  }

  private async request<T>(url: string, method: 'GET' | 'POST', body?: unknown, notFoundIsEmpty = false): Promise<T | undefined> {
    const res = await fetch(url, {
      method,
      headers: { Authorization: this.auth, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (notFoundIsEmpty && res.status === 404) return undefined;
    if (!res.ok) {
      // Frisbii error bodies hold a code and message, never card data; no customer data is logged here.
      const detail = await res.text().catch(() => '');
      throw new Error(`Frisbii ${method} ${new URL(url).pathname} answered HTTP ${res.status}: ${detail.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }
}
