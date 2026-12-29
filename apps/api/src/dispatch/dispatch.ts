import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Body, ConflictException, Controller, Get, Global, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, Max, Min } from 'class-validator';
import type { Queue } from 'bullmq';
import { BookingStatus, DISPATCHING, OfferRound, OfferStatus, OfferStrategy, dispatchConfig, dispatchOpensAt, previewNextRound } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { PrismaService } from '../prisma/prisma.service';

/** Same name and payload as apps/worker/src/queues.ts — keep in sync. */
export const QUEUE_DISPATCH = 'dispatch';
export type DispatchJob =
  | { kind: 'open'; bookingId: string; force?: boolean }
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

  /** A dispatcher pressed "Start dispatch" on a NEW ride: offers go out now, whatever the settings say. */
  async startNow(bookingId: string): Promise<void> {
    await this.queue.add('open', { kind: 'open', bookingId, force: true }, { ...JOB, jobId: `start-${bookingId}-${Date.now()}` });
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

// ───────── Offers of one booking (dashboard) ─────────

export class BookingOfferDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) driverId!: string;
  @ApiProperty() driverName!: string;
  @ApiProperty({ enum: OfferRound, enumName: 'OfferRound' }) round!: OfferRound;
  @ApiPropertyOptional({ nullable: true, type: Number }) chunk!: number | null;
  @ApiProperty({ enum: OfferStatus, enumName: 'OfferStatus' }) status!: OfferStatus;
  @ApiProperty({ format: 'date-time' }) sentAt!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) viewedAt!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String }) respondedAt!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) responseReason!: string | null;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}

export class BookingDispatchDto {
  @ApiProperty({ type: [BookingOfferDto], description: 'Newest first' }) offers!: BookingOfferDto[];
  @ApiProperty({ description: 'Drivers who can take the ride right now' }) eligibleDrivers!: number;
  @ApiProperty({ description: 'Drivers the next round would ask (0 = everyone suitable was asked)' }) nextRoundDrivers!: number;
  @ApiProperty({ description: 'Automatic dispatch is switched on' }) autoDispatch!: boolean;
  @ApiProperty({ format: 'date-time', description: 'When automatic dispatch starts for this ride' }) opensAt!: string;
}

export class StartDispatchDto {
  @ApiProperty({ enum: ['open', 'advance'], description: 'open = first offers for a NEW ride; advance = next round' }) action!: 'open' | 'advance';
  @ApiProperty({ description: 'Drivers that will be asked' }) drivers!: number;
}

@Injectable()
export class BookingDispatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: DispatchQueue,
    private readonly audit: AuditService,
  ) {}

  async get(bookingId: string): Promise<BookingDispatchDto> {
    const booking = await this.prisma.db.booking.findUnique({ where: { id: bookingId }, select: { pickupAt: true } });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    const [offers, preview, cfg] = await Promise.all([
      this.prisma.db.bookingDriverNotification.findMany({
        where: { bookingId },
        include: { driver: { select: { user: { select: { name: true } } } } },
        orderBy: { sentAt: 'desc' },
        take: 200,
      }),
      previewNextRound(this.prisma.db, bookingId),
      dispatchConfig(this.prisma.db),
    ]);
    const iso = (d: Date | null) => (d ? d.toISOString() : null);
    return {
      offers: offers.map((o) => ({
        id: o.id,
        driverId: o.driverId,
        driverName: o.driver.user.name,
        round: o.round,
        chunk: o.chunk,
        status: o.status,
        sentAt: o.sentAt.toISOString(),
        viewedAt: iso(o.viewedAt),
        respondedAt: iso(o.respondedAt),
        responseReason: o.responseReason,
        expiresAt: o.expiresAt.toISOString(),
      })),
      eligibleDrivers: preview?.eligible ?? 0,
      nextRoundDrivers: preview?.nextRound ?? 0,
      autoDispatch: cfg.autoDispatch,
      opensAt: dispatchOpensAt(booking.pickupAt, cfg).toISOString(),
    };
  }

  /** "Start dispatch" (NEW) or "Ask the next drivers" (offers out or needs attention). 409 when nobody can be asked. */
  async start(actor: AuthUser, bookingId: string, requestId: string): Promise<StartDispatchDto> {
    const booking = await this.prisma.db.booking.findUnique({ where: { id: bookingId }, select: { status: true, pickupAt: true } });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    const isNew = booking.status === BookingStatus.NEW;
    if (!isNew && !DISPATCHING.includes(booking.status)) {
      throw new ConflictException({ code: 'DISPATCH_NOT_POSSIBLE', message: 'This ride already has a driver or is finished.' });
    }
    if (booking.pickupAt <= new Date()) {
      throw new ConflictException({ code: 'DISPATCH_NOT_POSSIBLE', message: 'The pickup time has passed. Assign a driver by hand.' });
    }
    const open = await this.prisma.db.bookingDriverNotification.count({ where: { bookingId, status: { in: [OfferStatus.SENT, OfferStatus.VIEWED] }, expiresAt: { gt: new Date() } } });
    if (open > 0) throw new ConflictException({ code: 'OFFERS_OPEN', message: 'Drivers are still deciding. The next round starts when they answer or their time runs out.' });
    const preview = await previewNextRound(this.prisma.db, bookingId);
    if (!preview?.nextRound) {
      throw new ConflictException({ code: 'NO_DRIVERS_LEFT', message: 'Every driver who can take this ride right now has been asked. Assign a driver by hand.' });
    }
    if (isNew) await this.queue.startNow(bookingId);
    else await this.queue.advance(bookingId);
    const action = isNew ? 'open' : 'advance';
    await this.audit.log({ actorId: actor.id, action: 'dispatch.start', entityType: 'booking', entityId: bookingId, after: { action, drivers: preview.nextRound }, requestId });
    return { action, drivers: preview.nextRound };
  }
}

@ApiTags('dispatch')
@ApiBearerAuth()
@Controller('dispatch/bookings')
export class BookingDispatchController {
  constructor(private readonly dispatch: BookingDispatchService) {}

  @Get(':id')
  @RequirePermission('bookings.read', 'drivers.read')
  @ApiOkResponse({ type: BookingDispatchDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<BookingDispatchDto> {
    return this.dispatch.get(id);
  }

  @Post(':id/start')
  @HttpCode(200)
  @RequirePermission('dispatch.assign')
  @ApiOkResponse({ type: StartDispatchDto })
  start(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @RequestId() requestId: string): Promise<StartDispatchDto> {
    return this.dispatch.start(user, id, requestId);
  }
}

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_DISPATCH })],
  controllers: [DispatchSettingsController, BookingDispatchController],
  providers: [DispatchQueue, DispatchSettingsService, BookingDispatchService],
  exports: [DispatchQueue],
})
export class DispatchModule {}
