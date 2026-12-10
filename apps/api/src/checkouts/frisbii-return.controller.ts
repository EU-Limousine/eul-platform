import { Controller, Get, Logger, NotFoundException, Param, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/decorators';
import { FRISBII_RETURN_KINDS, type FrisbiiReturnKind } from '../payments/providers/frisbii.provider';
import { CheckoutsService } from './checkouts.service';

/**
 * Frisbii's payment page sends the customer here after paying (accept) or giving up (cancel).
 * We look the charge up at Frisbii right away (same path as a webhook: the result comes from
 * Frisbii's API, never from this URL), so the booking usually exists before the confirmation page
 * loads. Then the customer is redirected to the website. Webhooks (POST /webhooks/payments/frisbii)
 * deliver the same result if the customer closes the browser.
 */
@ApiExcludeController()
@Public()
@Throttle({ default: { limit: 60, ttl: 60_000 } }) // each call asks Frisbii once
@Controller('payments/frisbii')
export class FrisbiiReturnController {
  private readonly logger = new Logger(FrisbiiReturnController.name);

  constructor(private readonly checkouts: CheckoutsService) {}

  @Get(':kind')
  async back(@Param('kind') kind: string, @Query('checkout') checkout: string | undefined, @Res() res: Response): Promise<void> {
    if (!FRISBII_RETURN_KINDS.includes(kind as FrisbiiReturnKind)) throw new NotFoundException();
    const checkoutId = typeof checkout === 'string' ? checkout : '';

    if (kind === 'accept' && checkoutId) {
      try {
        await this.checkouts.handleWebhook('frisbii', Buffer.from(JSON.stringify({ invoice: checkoutId })), {});
      } catch (error) {
        // The confirmation page polls, and the webhook retries: never show an error to someone who paid.
        this.logger.warn(`Frisbii return for ${checkoutId} not processed yet: ${(error as Error).message}`);
      }
    }
    res.redirect(303, await this.checkouts.returnUrlFor(checkoutId));
  }
}
