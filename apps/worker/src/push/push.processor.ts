import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import webpush from 'web-push';
import { NotificationChannel, NotificationStatus } from '@eul/db';
import { PrismaService } from '../prisma.service';
import { QUEUE_PUSH, type PushJob } from '../queues';

/**
 * Sends one push to every device of a user (docs/driver-app.md, phase 2) and records the result
 * in notification_logs. Devices the push service no longer knows (404/410) are removed.
 * The payload is generic text plus a path; the app loads the details itself.
 */
@Processor(QUEUE_PUSH)
export class PushProcessor extends WorkerHost {
  private readonly logger = new Logger(PushProcessor.name);
  private readonly enabled: boolean;

  constructor(private readonly prisma: PrismaService) {
    super();
    const publicKey = (process.env.VAPID_PUBLIC_KEY ?? '').trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
    this.enabled = Boolean(publicKey && privateKey);
    if (this.enabled) {
      webpush.setVapidDetails((process.env.VAPID_SUBJECT ?? 'mailto:booking@eulimousine.com').trim(), publicKey, privateKey);
    } else {
      this.logger.warn('VAPID keys missing: push notifications are switched off');
    }
  }

  async process(job: Job<PushJob>): Promise<void> {
    const data = job.data;
    if (!this.enabled) return this.record(data, NotificationStatus.SUPPRESSED, 'push switched off (no VAPID keys)');

    const devices = await this.prisma.db.pushSubscription.findMany({ where: { userId: data.userId, app: data.app } });
    if (devices.length === 0) return this.record(data, NotificationStatus.FAILED, 'no device with notifications turned on');

    const payload = JSON.stringify({ title: data.title, body: data.body, url: data.url, tag: data.tag });
    let delivered = 0;
    let lastError: unknown;
    for (const device of devices) {
      try {
        await webpush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, {
          TTL: data.ttlSeconds,
          urgency: 'high',
          topic: data.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined,
        });
        delivered++;
        await this.prisma.db.pushSubscription.update({ where: { id: device.id }, data: { lastSentAt: new Date() } });
      } catch (error) {
        if (error instanceof webpush.WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
          await this.prisma.db.pushSubscription.deleteMany({ where: { id: device.id } }); // gone for good
        } else {
          lastError = error;
        }
      }
    }

    if (delivered > 0) return this.record(data, NotificationStatus.SENT);
    if (lastError) {
      const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      if (isLastAttempt) await this.record(data, NotificationStatus.FAILED, lastError);
      this.logger.warn(`Push job ${job.id} (${data.template}) failed`); // no endpoint: it identifies the device
      throw lastError;
    }
    return this.record(data, NotificationStatus.FAILED, 'all devices had expired');
  }

  private async record(data: PushJob, status: NotificationStatus, error?: unknown): Promise<void> {
    const message = typeof error === 'string' ? error : error instanceof Error ? error.message : undefined;
    await this.prisma.db.notificationLog.create({
      data: {
        channel: NotificationChannel.WEB_PUSH,
        recipient: `user:${data.userId}`,
        template: data.template,
        status,
        error: message?.slice(0, 500),
        bookingId: data.bookingId,
        sentAt: status === NotificationStatus.SENT ? new Date() : undefined,
      },
    });
  }
}
