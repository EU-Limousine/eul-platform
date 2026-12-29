import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnModuleInit } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { advanceDispatch, dueDispatchWork, escalateSameDay, expireOffer, openDispatch, pushMessage, type DispatchOutcome } from '@eul/db';
import { PrismaService } from '../prisma.service';
import { QUEUE_DISPATCH, QUEUE_PUSH, type DispatchJob, type PushJob } from '../queues';

const JOB_DEFAULTS = { attempts: 3, backoff: { type: 'exponential', delay: 2_000 }, removeOnComplete: true, removeOnFail: 1000 } as const;

/**
 * Runs automatic dispatch (docs/dispatch.md). All rules and database steps are in @eul/db (dispatch.ts);
 * this class only turns their outcome into jobs: a push per offer, an expiry per offer, an escalation check.
 * Every step is safe to run twice (it locks the booking and checks the current state first).
 */
@Processor(QUEUE_DISPATCH, { concurrency: 5 })
export class DispatchProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(DispatchProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUE_DISPATCH) private readonly dispatch: Queue<DispatchJob>,
    @InjectQueue(QUEUE_PUSH) private readonly push: Queue<PushJob>,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    // Safety net every minute: opens rides whose window has come, expires offers whose job was lost.
    await this.dispatch.upsertJobScheduler('dispatch-sweep', { every: 60_000 }, { name: 'sweep', data: { kind: 'sweep' } });
  }

  async process(job: Job<DispatchJob>): Promise<void> {
    const db = this.prisma.db;
    const data = job.data;
    switch (data.kind) {
      case 'open':
        return this.after(await openDispatch(db, data.bookingId, new Date(), { force: data.force }));
      case 'advance':
        return this.after(await advanceDispatch(db, data.bookingId));
      case 'expire': {
        const bookingId = await expireOffer(db, data.offerId);
        if (bookingId) await this.after(await advanceDispatch(db, bookingId));
        return;
      }
      case 'escalate':
        if (await escalateSameDay(db, data.bookingId)) this.logger.log(`Booking ${data.bookingId} needs attention (same-day, not accepted)`);
        return;
      case 'sweep': {
        const due = await dueDispatchWork(db);
        for (const bookingId of due.bookingIds) await this.dispatch.add('open', { kind: 'open', bookingId }, { ...JOB_DEFAULTS, jobId: `open-${bookingId}` });
        for (const offerId of due.offerIds) await this.dispatch.add('expire', { kind: 'expire', offerId }, { ...JOB_DEFAULTS, jobId: offerId });
        return;
      }
    }
  }

  /** After the transaction: tell the drivers, schedule the expiries, log what happened (ids only, no personal data). */
  private async after(outcome: DispatchOutcome | null): Promise<void> {
    if (!outcome) return;
    const now = Date.now();
    for (const offer of outcome.offers) {
      const ttlSeconds = Math.max(30, Math.round((offer.expiresAt.getTime() - now) / 1000));
      const message = pushMessage('ride-offer', { id: offer.offerId, ttlSeconds });
      await this.push.add(
        'push-ride-offer',
        { ...message, userId: offer.driverUserId, app: 'driver', template: 'push-ride-offer', bookingId: outcome.bookingId },
        { jobId: `push-ride-offer-${offer.offerId}`, attempts: 3, backoff: { type: 'exponential', delay: 5_000 }, removeOnComplete: 1000, removeOnFail: 5000 },
      );
      // Job id = offer id (CLAUDE.md §4.2): the API removes it when the ride is taken.
      await this.dispatch.add('expire', { kind: 'expire', offerId: offer.offerId }, { ...JOB_DEFAULTS, jobId: offer.offerId, delay: Math.max(0, offer.expiresAt.getTime() - now + 1_000) });
    }
    if (outcome.escalateAt) {
      await this.dispatch.add(
        'escalate',
        { kind: 'escalate', bookingId: outcome.bookingId },
        { ...JOB_DEFAULTS, jobId: `escalate-${outcome.bookingId}`, delay: Math.max(0, outcome.escalateAt.getTime() - now) },
      );
    }
    if (outcome.offers.length) this.logger.log(`Booking ${outcome.bookingId}: ${outcome.offers.length} offer(s) sent`);
    if (outcome.needsAttention) this.logger.warn(`Booking ${outcome.bookingId} needs attention: no driver left to ask`);
  }
}
