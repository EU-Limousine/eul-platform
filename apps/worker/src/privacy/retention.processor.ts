import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { CheckoutStatus, ERASED, anonymiseBookings, erasedEmail } from '@eul/db';
import { PrismaService } from '../prisma.service';
import { QUEUE_MAINTENANCE } from '../queues';
import { cutoffs, retentionPolicy } from './retention';

const BATCH = 500;

/**
 * Deletes or anonymises personal data that is older than the retention policy. Runs every night
 * (03:15 Copenhagen time); safe to run again (only touches rows not yet handled).
 */
@Processor(QUEUE_MAINTENANCE)
export class RetentionProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(RetentionProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUE_MAINTENANCE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    retentionPolicy(); // fail at start-up on a bad env value, not at 3 am
    await this.queue.upsertJobScheduler('retention-nightly', { pattern: '15 3 * * *', tz: 'Europe/Copenhagen' }, { name: 'retention' });
  }

  async process(): Promise<void> {
    const c = cutoffs(retentionPolicy());
    const db = this.prisma.db;

    // 1. Abandoned checkouts and price checks. A PAID checkout without a booking is kept: it needs
    //    a human (refund), see audit H3.
    const checkouts = await db.checkoutSession.deleteMany({
      where: { bookingId: null, createdAt: { lt: c.unbooked }, status: { not: CheckoutStatus.PAID } },
    });
    const quotes = await db.quote.deleteMany({ where: { createdAt: { lt: c.unbooked }, booking: null, checkouts: { none: {} } } });

    // 2. Website messages and the notification log.
    const enquiries = await db.enquiry.deleteMany({ where: { createdAt: { lt: c.enquiries } } });
    const notifications = await db.notificationLog.deleteMany({ where: { createdAt: { lt: c.notifications } } });

    // 3. Old bookings: remove personal data, keep reference, date and amount (bookkeeping).
    let bookings = 0;
    for (;;) {
      const ids = (
        await db.booking.findMany({ where: { anonymisedAt: null, pickupAt: { lt: c.bookings } }, select: { id: true }, take: BATCH })
      ).map((b) => b.id);
      if (ids.length === 0) break;
      bookings += (await db.$transaction((tx) => anonymiseBookings(tx, ids))).bookings;
    }

    // 4. Customers whose bookings are all anonymised and who have not booked since the cut-off.
    const customers = await db.customer.findMany({
      where: { anonymisedAt: null, createdAt: { lt: c.bookings }, bookings: { none: { anonymisedAt: null } } },
      select: { id: true },
      take: BATCH,
    });
    for (const { id } of customers) {
      await db.customer.update({ where: { id }, data: { email: erasedEmail(id), name: ERASED, phone: null, anonymisedAt: new Date() } });
    }

    // 5. Audit log: same age as bookings (it can hold staff and driver contact details).
    const audit = await db.auditLog.deleteMany({ where: { createdAt: { lt: c.bookings } } });

    // Counts only, never personal data.
    this.logger.log(
      `retention: checkouts ${checkouts.count}, quotes ${quotes.count}, enquiries ${enquiries.count}, ` +
        `notifications ${notifications.count}, bookings ${bookings}, customers ${customers.length}, audit ${audit.count}`,
    );
  }
}
