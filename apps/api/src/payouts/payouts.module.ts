import { Module } from '@nestjs/common';
import { PartnersController, PartnersService } from '../partners/partners';
import { PayoutsController, PayoutsService } from './payouts';

/** Partner companies, driver and partner earnings, payout statements (docs/partners-and-payouts.md). */
@Module({
  controllers: [PartnersController, PayoutsController],
  providers: [PartnersService, PayoutsService],
})
export class PayoutsModule {}
