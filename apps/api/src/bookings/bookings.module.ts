import { Module } from '@nestjs/common';
import { AssignmentService } from './assignment.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { TripStatusService } from './trip-status';

@Module({
  controllers: [BookingsController],
  providers: [BookingsService, AssignmentService, TripStatusService],
  exports: [AssignmentService, TripStatusService],
})
export class BookingsModule {}
