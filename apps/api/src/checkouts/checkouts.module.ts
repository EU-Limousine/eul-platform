import { Module } from '@nestjs/common';
import { FrisbiiReturnController } from './frisbii-return.controller';
import { CheckoutsController } from './checkouts.controller';
import { CheckoutsService } from './checkouts.service';
import { FakePayController } from './fake-pay.controller';

@Module({
  controllers: [CheckoutsController, FakePayController, FrisbiiReturnController],
  providers: [CheckoutsService],
})
export class CheckoutsModule {}
