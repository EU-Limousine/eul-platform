import { randomUUID } from 'node:crypto';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Body, Controller, Delete, Get, Global, HttpCode, Injectable, Module, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsIn, IsString, IsUrl, MaxLength, ValidateNested } from 'class-validator';
import type { Queue } from 'bullmq';
import type { Request } from 'express';
import { CurrentUser, Public, type AuthUser } from '../auth/decorators';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { isPushEndpoint, pushMessage, type PushKind, type PushMessage } from './push-rules';

/** Same name and payload as apps/worker/src/queues.ts — keep in sync. */
export const QUEUE_PUSH = 'push';
export interface PushJob extends PushMessage {
  userId: string;
  app: 'driver' | 'dashboard';
  template: string; // for notification_logs, e.g. "push-ride-offer"
  bookingId?: string;
}

export class PushKeysDto {
  @ApiProperty() @IsString() @MaxLength(200) p256dh!: string;
  @ApiProperty() @IsString() @MaxLength(100) auth!: string;
}

/** What the browser's PushSubscription.toJSON() gives, plus which app it belongs to. */
export class PushSubscriptionDto {
  @ApiProperty() @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(1000) endpoint!: string;
  @ApiProperty({ type: PushKeysDto }) @ValidateNested() @Type(() => PushKeysDto) keys!: PushKeysDto;
  @ApiProperty({ enum: ['driver', 'dashboard'] }) @IsIn(['driver', 'dashboard']) app!: 'driver' | 'dashboard';
}

export class PushEndpointDto {
  @ApiProperty() @IsString() @MaxLength(1000) endpoint!: string;
}

export class PushPublicKeyDto {
  @ApiPropertyOptional({ nullable: true, type: String, description: 'VAPID public key; null = push is switched off' })
  publicKey!: string | null;
}

/** Queues pushes; the worker sends them and writes notification_logs. */
@Injectable()
export class PushQueue {
  constructor(@InjectQueue(QUEUE_PUSH) private readonly queue: Queue<PushJob>) {}

  async send(userId: string, app: PushJob['app'], kind: PushKind, ref?: { id: string; ttlSeconds?: number; bookingId?: string }): Promise<void> {
    const message = pushMessage(kind, ref);
    const job: PushJob = { ...message, userId, app, template: `push-${kind}`, bookingId: ref?.bookingId };
    await this.queue.add(job.template, job, {
      jobId: `${job.template}-${ref?.id ?? randomUUID()}-${userId}`,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }
}

@Injectable()
export class PushService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly queue: PushQueue,
  ) {}

  publicKey(): PushPublicKeyDto {
    return { publicKey: this.config.get('VAPID_PUBLIC_KEY', { infer: true }) || null };
  }

  async subscribe(user: AuthUser, dto: PushSubscriptionDto, userAgent?: string): Promise<void> {
    if (!isPushEndpoint(dto.endpoint)) {
      throw new BadRequestException({ code: 'PUSH_ENDPOINT_NOT_ALLOWED', message: 'This browser’s push service is not supported.' });
    }
    if (dto.app === 'driver' && !user.roles.includes('DRIVER')) {
      throw new BadRequestException({ code: 'NOT_A_DRIVER', message: 'Only drivers can turn on driver notifications.' });
    }
    const data = { userId: user.id, p256dh: dto.keys.p256dh, auth: dto.keys.auth, app: dto.app, userAgent: userAgent?.slice(0, 300) };
    await this.prisma.db.pushSubscription.upsert({ where: { endpoint: dto.endpoint }, create: { endpoint: dto.endpoint, ...data }, update: data });
  }

  /** Only the caller's own subscription can be removed. */
  async unsubscribe(user: AuthUser, endpoint: string): Promise<void> {
    await this.prisma.db.pushSubscription.deleteMany({ where: { endpoint, userId: user.id } });
  }

  async test(user: AuthUser): Promise<void> {
    await this.queue.send(user.id, user.roles.includes('DRIVER') ? 'driver' : 'dashboard', 'test');
  }
}

@ApiTags('push')
@ApiBearerAuth()
@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Public()
  @Get('public-key')
  @ApiOkResponse({ type: PushPublicKeyDto })
  publicKey(): PushPublicKeyDto {
    return this.push.publicKey();
  }

  /** Saves this phone/browser for the signed-in user. Calling it again is fine (same endpoint = update). */
  @Post('subscriptions')
  @HttpCode(204)
  @ApiNoContentResponse()
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: PushSubscriptionDto, @Req() req: Request): Promise<void> {
    return this.push.subscribe(user, dto, req.get('user-agent'));
  }

  @Delete('subscriptions')
  @HttpCode(204)
  @ApiNoContentResponse()
  unsubscribe(@CurrentUser() user: AuthUser, @Body() dto: PushEndpointDto): Promise<void> {
    return this.push.unsubscribe(user, dto.endpoint);
  }

  /** Sends "Notifications are working" to the caller's own devices. */
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('test')
  @HttpCode(204)
  @ApiNoContentResponse()
  test(@CurrentUser() user: AuthUser): Promise<void> {
    return this.push.test(user);
  }
}

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_PUSH })],
  controllers: [PushController],
  providers: [PushQueue, PushService],
  exports: [PushQueue],
})
export class PushModule {}
