import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { assertTransition, tripPath, type TripStep } from './booking-rules';

/**
 * Dispatcher records the trip's progress (on the way → arrived → passenger on board → completed).
 * Each step goes through the state machine and is written to the status history; COMPLETED sets
 * completedAt, which decides the payout period. Locked like an assignment, so two clicks cannot race.
 */
@Injectable()
export class TripStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async update(actor: AuthUser, bookingId: string, target: TripStep, requestId: string): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ status: BookingStatus }[]>`
        SELECT status::text AS status FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;
      const current = locked[0];
      if (!current) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
      const assignment = await tx.bookingAssignment.findUnique({ where: { bookingId }, select: { id: true } });
      const path = tripPath(current.status, target);
      if (!assignment || path.length === 0) {
        throw new ConflictException({ code: 'TRIP_STATUS_NOT_ALLOWED', message: 'This ride cannot move to that step.' });
      }

      let from = current.status;
      for (const status of path) {
        assertTransition(from, status);
        await tx.bookingStatusHistory.create({
          data: { bookingId, fromStatus: from, toStatus: status, actorId: actor.id, reason: 'Updated by dispatcher' },
        });
        from = status;
      }
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: target, ...(target === BookingStatus.COMPLETED ? { completedAt: new Date() } : {}) },
      });
      await this.audit.log(
        {
          actorId: actor.id,
          action: 'booking.trip_status',
          entityType: 'booking',
          entityId: bookingId,
          before: { status: current.status },
          after: { status: target },
          requestId,
        },
        tx,
      );
    });
    // TODO(phase 1C/1D): the driver app sets these itself; payment capture after COMPLETED (D-01).
  }
}
