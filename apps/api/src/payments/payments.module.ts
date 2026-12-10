import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment-provider';
import { FakePaymentProvider } from './providers/fake.provider';
import { FrisbiiProvider } from './providers/frisbii.provider';

/** Picks the provider named in PAYMENT_PROVIDER: `frisbii` (Flatpay Online, D-01) or `fake` (dev, tests, pre-launch staging). */
@Global()
@Module({
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PaymentProvider => {
        const name = config.get('PAYMENT_PROVIDER', { infer: true });
        if (name === 'fake') {
          return new FakePaymentProvider(
            config.get('FAKE_PAYMENT_SECRET', { infer: true }),
            config.get('API_PUBLIC_URL', { infer: true }),
          );
        }
        if (name === 'frisbii') {
          const logger = new Logger('Frisbii');
          return new FrisbiiProvider({
            apiKey: config.get('FRISBII_API_KEY', { infer: true }),
            webhookSecret: config.get('FRISBII_WEBHOOK_SECRET', { infer: true }),
            apiPublicUrl: config.get('API_PUBLIC_URL', { infer: true }),
            warn: (message) => logger.warn(message),
          });
        }
        throw new Error(`Unknown PAYMENT_PROVIDER "${name}"`);
      },
    },
  ],
  exports: [PAYMENT_PROVIDER],
})
export class PaymentsModule {}
