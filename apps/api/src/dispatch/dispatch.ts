import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Body, Controller, Get, Global, Injectable, Module, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, Max, Min } from 'class-validator';
import type { Queue } from 'bullmq';
import { OfferStrategy, dispatchConfig, dispatchOpensAt } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { PrismaService } from '../prisma/prisma.service';

/** Same name and payload as apps/worker/src/queues.ts — keep in sync. */
export const QUEUE_DISPATCH = 'dispatch';
export type DispatchJob =
  | { kind: 'open'; bookingId: string }
  | { kind: 'advance'; bookingId: string }
  | { kind: 'expire'; offerId: string }
  | { kind: 'escalate'; bookingId: string }
  | { kind: 'sweep' };

const JOB = { attempts: 3, backoff: { type: 'exponential', delay: 2_000 }, removeOnComplete: true, removeOnFail: 1000 } as const;

/**
 * The API's side of automatic dispatch (docs/dispatch.md): it only adds jobs; the worker runs the rounds.
 * Adding a job is never allowed to break a booking or a driver's answer, so failures are only logged by the caller.
 */
@Injectable()
export class DispatchQueue {
  constructor(@InjectQueue(QUEUE_DISPATCH) private readonly queue: Queue<DispatchJob>) {}

  /** New ride: dispatch starts when its window opens (the worker's minute sweep is the safety net). */
  async open(bookingId: string, pickupAt: Date, leadTimeMinutes: number): Promise<void> {
    const delay = Math.max(0, dispatchOpensAt(pickupAt, { leadTimeMinutes }).getTime() - Date.now());
    await this.queue.add('open', { kind: 'open', bookingId }, { ...JOB, jobId: `open-${bookingId}`, delay });
  }

  /** A driver declined: send the next round if nobody else is still deciding. */
  async advance(bookingId: string): Promise<void> {
    await this.queue.add('advance', { kind: 'advance', bookingId }, JOB);
  }

  /** The ride was taken: drop the expiry jobs of the offers that were closed (job id = offer id). */
  async dropExpiries(offerIds: string[]): Promise<void> {
    for (const id of offerIds) await this.queue.remove(id).catch(() => 0);
  }
}

export class DispatchSettingsDto {
  @ApiProperty({ description: 'Off = no automatic offers; dispatchers assign by hand' }) @IsBoolean() autoDispatch!: boolean;
  @ApiProperty({ enum: OfferStrategy, enumName: 'OfferStrategy', description: 'BROADCAST = all eligible drivers at once; SEQUENTIAL = one at a time' })
  @IsEnum(OfferStrategy)
  regularStrategy!: OfferStrategy;
  @ApiProperty({ description: 'Seconds a driver has to answer (rides booked ahead)' }) @IsInt() @Min(30) @Max(86400) offerTimeoutSeconds!: number;
  @ApiProperty({ description: 'Seconds a driver has to answer (same-day rides)' }) @IsInt() @Min(30) @Max(86400) sameDayOfferTimeoutSeconds!: number;
  @ApiProperty({ description: 'Minutes before pickup that dispatch starts' }) @IsInt() @Min(0) @Max(20160) leadTimeMinutes!: number;
  @ApiProperty({ description: 'A ride booked this many hours or less before pickup is same-day' }) @IsInt() @Min(1) @Max(48) sameDayThresholdHours!: number;
  @ApiProperty({ description: 'Same-day ride not accepted after this many minutes: needs attention' }) @IsInt() @Min(1) @Max(1440) sameDayEscalationMinutes!: number;
  @ApiProperty({ description: 'Spare drivers asked at a time' }) @IsInt() @Min(1) @Max(50) spareChunkSize!: number;
  @ApiProperty({ description: 'Minutes around another ride in which a driver is busy' }) @IsInt() @Min(0) @Max(1440) busyWindowMinutes!: number;
}

const FIELDS = [
  'autoDispatch',
  'regularStrategy',
  'offerTimeoutSeconds',
  'sameDayOfferTimeoutSeconds',
  'leadTimeMinutes',
  'sameDayThresholdHours',
  'sameDayEscalationMinutes',
  'spareChunkSize',
  'busyWindowMinutes',
] as const satisfies readonly (keyof DispatchSettingsDto)[];

function pick(row: Record<(typeof FIELDS)[number], unknown>): DispatchSettingsDto {
  return Object.fromEntries(FIELDS.map((f) => [f, row[f]])) as unknown as DispatchSettingsDto;
}

@Injectable()
export class DispatchSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<DispatchSettingsDto> {
    const row = await this.prisma.db.dispatchSettings.findUnique({ where: { id: 1 } });
    return pick(row ?? { ...(await dispatchConfig(this.prisma.db)), sameDayThresholdHours: 4 });
  }

  async set(actor: AuthUser, dto: DispatchSettingsDto, requestId: string): Promise<DispatchSettingsDto> {
    const data = pick(dto);
    await this.prisma.db.$transaction(async (tx) => {
      const before = await tx.dispatchSettings.findUnique({ where: { id: 1 } });
      await tx.dispatchSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
      await this.audit.log(
        { actorId: actor.id, action: 'dispatch.settings.update', entityType: 'dispatchSettings', entityId: '1', before: before ? { ...pick(before) } : undefined, after: { ...data }, requestId },
        tx,
      );
    });
    return this.get();
  }
}

@ApiTags('dispatch')
@ApiBearerAuth()
@Controller('dispatch/settings')
export class DispatchSettingsController {
  constructor(private readonly settings: DispatchSettingsService) {}

  @Get()
  @RequirePermission('bookings.read')
  @ApiOkResponse({ type: DispatchSettingsDto })
  get(): Promise<DispatchSettingsDto> {
    return this.settings.get();
  }

  @Put()
  @RequirePermission('dispatch.settings.write')
  @ApiOkResponse({ type: DispatchSettingsDto })
  set(@CurrentUser() user: AuthUser, @Body() dto: DispatchSettingsDto, @RequestId() requestId: string): Promise<DispatchSettingsDto> {
    return this.settings.set(user, dto, requestId);
  }
}

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_DISPATCH })],
  controllers: [DispatchSettingsController],
  providers: [DispatchQueue, DispatchSettingsService],
  exports: [DispatchQueue],
})
export class DispatchModule {}
