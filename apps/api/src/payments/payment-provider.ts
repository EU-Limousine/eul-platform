/**
 * The only payment contract the platform knows (CLAUDE.md §4.10). Provider: Flatpay Online, which runs
 * on Frisbii (D-01, December 2026). A provider = one file in ./providers implementing this + config.
 * Nothing outside payments/ ever sees a provider's own types or statuses.
 */
export interface Money {
  amountMinor: number;
  currency: 'DKK' | 'EUR' | 'USD';
}

export type ProviderPaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';

export interface ProviderEvent {
  /** Provider's unique event ID — used to ignore resent webhooks. */
  eventId: string;
  type: string;
  providerPaymentId: string;
  status: ProviderPaymentStatus;
  amount: Money;
}

export interface CreatePaymentInput {
  checkoutId: string;
  amount: Money;
  description: string;
  customerEmail: string;
  customerPhone?: string;
  returnUrl: string;
  idempotencyKey: string;
  /** Website language of the customer (en, da, de, fr, es, it, rm), for the provider's payment page. */
  language?: string;
}

export interface PaymentProvider {
  readonly name: string;
  createPayment(input: CreatePaymentInput): Promise<{ providerPaymentId: string; redirectUrl?: string; clientToken?: string }>;
  getPayment(providerPaymentId: string): Promise<ProviderPaymentStatus>;
  refund(input: {
    providerPaymentId: string;
    amount: Money;
    reason: string;
    idempotencyKey: string;
  }): Promise<{ providerRefundId: string; status: 'PENDING' | 'SUCCEEDED' | 'FAILED' }>;
  /**
   * Turns a provider callback into a verified event. Throws InvalidWebhookSignatureError if it cannot be
   * trusted (bad signature, or the provider's API does not confirm it). May call the provider (async).
   */
  parseWebhook(rawBody: Buffer, headers: Record<string, string>): ProviderEvent | Promise<ProviderEvent>;
}

/** Nest injection token for the active provider. */
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export class InvalidWebhookSignatureError extends Error {}
