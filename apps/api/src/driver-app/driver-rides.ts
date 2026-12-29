import { Body, Controller, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { BookingStatus, BookingType, DISPATCHING, OfferRound, OfferStatus } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { AssignmentService } from '../bookings/assignment.service';
import { TRIP_STEPS } from '../bookings/booking-rules';
import { UpdateTripStatusDto } from '../bookings/dto/bookings.dto';
import { TripStatusService } from '../bookings/trip-status';
import { RequestId } from '../common/request-id.decorator';
import { DispatchQueue } from '../dispatch/dispatch';
import { PrismaService } from '../prisma/prisma.service';

const OPEN: OfferStatus[] = [OfferStatus.SENT, OfferStatus.VIEWED];
const ACTIVE_TRIP: BookingStatus[] = [BookingStatus.ASSIGNED, BookingStatus.DRIVER_EN_ROUTE, BookingStatus.ARRIVED, BookingStatus.IN_JOURNEY];

// ───────── DTOs ─────────

/** What a driver sees before accepting: where, when, what. No passenger name or phone yet. */
export class OfferRideDto {
  @ApiProperty({ format: 'date-time' }) pickupAt!: string;
  @ApiProperty() pickupAddress!: string;
  @ApiProperty() dropoffAddress!: string;
  @ApiProperty() categoryName!: string;
  @ApiProperty() passengers!: number;
  @ApiProperty({ enum: BookingType, enumName: 'BookingType' }) type!: BookingType;
}

export class DriverOfferDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: OfferStatus, enumName: 'OfferStatus' }) status!: OfferStatus;
  @ApiProperty({ enum: OfferRound, enumName: 'OfferRound' }) round!: OfferRound;
  @ApiProperty({ format: 'date-time' }) sentAt!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
  @ApiProperty({ description: 'False when the ride was taken, cancelled or the time ran out' }) canAccept!: boolean;
  @ApiProperty({ type: OfferRideDto }) ride!: OfferRideDto;
}

export class DriverOffersDto {
  @ApiProperty({ format: 'date-time', description: 'Server clock, so countdowns do not trust the phone clock' }) serverTime!: string;
  @ApiProperty({ type: [DriverOfferDto] }) offers!: DriverOfferDto[];
}

export class DriverOfferOneDto {
  @ApiProperty({ format: 'date-time' }) serverTime!: string;
  @ApiProperty({ type: DriverOfferDto }) offer!: DriverOfferDto;
}

export class DeclineOfferDto {
  @ApiPropertyOptional({ maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

export class AcceptedOfferDto {
  @ApiProperty({ format: 'uuid' }) bookingId!: string;
}

/** A ride assigned to the driver: everything needed to do the job. */
export class DriverRideDto {
  @ApiProperty({ format: 'uuid' }) bookingId!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ enum: BookingStatus, enumName: 'BookingStatus' }) status!: BookingStatus;
  @ApiProperty({ format: 'date-time' }) pickupAt!: string;
  @ApiProperty() pickupAddress!: string;
  @ApiProperty() pickupLat!: number;
  @ApiProperty() pickupLng!: number;
  @ApiProperty() dropoffAddress!: string;
  @ApiProperty() dropoffLat!: number;
  @ApiProperty() dropoffLng!: number;
  @ApiProperty() passengers!: number;
  @ApiPropertyOptional({ nullable: true, type: String }) passengerName!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) passengerPhone!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) flightNumber!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) notes!: string | null;
  @ApiProperty() categoryName!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) vehiclePlate!: string | null;
  @ApiPropertyOptional({ nullable: true, enum: TRIP_STEPS, enumName: 'TripStep', description: 'The step the driver can record next' })
  nextStep!: (typeof TRIP_STEPS)[number] | null;
}

export class DriverRidesQueryDto {
  @ApiPropertyOptional({ enum: ['upcoming', 'past'], default: 'upcoming' }) @IsOptional() @IsIn(['upcoming', 'past']) scope?: 'upcoming' | 'past';
}

const NEXT_STEP: Partial<Record<BookingStatus, (typeof TRIP_STEPS)[number]>> = {
  ASSIGNED: 'DRIVER_EN_ROUTE',
  DRIVER_EN_ROUTE: 'ARRIVED',
  ARRIVED: 'IN_JOURNEY',
  IN_JOURNEY: 'COMPLETED',
};

// ───────── Service ─────────

/**
 * Offers and rides of the signed-in driver (docs/driver-app.md, phase 3). The driver always comes from the token;
 * another driver's offer or ride answers 404, as if it did not exist.
 */
@Injectable()
export class DriverRidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly assignment: AssignmentService,
    private readonly trips: TripStatusService,
    private readonly dispatch: DispatchQueue,
  ) {}

  private async driverId(user: AuthUser): Promise<string> {
    const d = await this.prisma.db.driver.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!d) throw new NotFoundException({ code: 'DRIVER_NOT_FOUND', message: 'No driver profile.' });
    return d.id;
  }

  private toOffer(
    o: { id: string; status: OfferStatus; round: OfferRound; sentAt: Date; expiresAt: Date; booking: { status: BookingStatus; pickupAt: Date; pickupAddress: string; dropoffAddress: string; passengers: number; type: BookingType; category: { name: string } } },
    now: Date,
  ): DriverOfferDto {
    return {
      id: o.id,
      status: o.status,
      round: o.round,
      sentAt: o.sentAt.toISOString(),
      expiresAt: o.expiresAt.toISOString(),
      canAccept: OPEN.includes(o.status) && o.expiresAt > now && DISPATCHING.includes(o.booking.status),
      ride: {
        pickupAt: o.booking.pickupAt.toISOString(),
        pickupAddress: o.booking.pickupAddress,
        dropoffAddress: o.booking.dropoffAddress,
        categoryName: o.booking.category.name,
        passengers: o.booking.passengers,
        type: o.booking.type,
      },
    };
  }

  private readonly offerInclude = {
    booking: { select: { status: true, pickupAt: true, pickupAddress: true, dropoffAddress: true, passengers: true, type: true, category: { select: { name: true } } } },
  } as const;

  async offers(user: AuthUser): Promise<DriverOffersDto> {
    const driverId = await this.driverId(user);
    const now = new Date();
    const rows = await this.prisma.db.bookingDriverNotification.findMany({
      where: { driverId, status: { in: OPEN }, expiresAt: { gt: now }, booking: { status: { in: [...DISPATCHING] } } },
      include: this.offerInclude,
      orderBy: { expiresAt: 'asc' },
      take: 20,
    });
    return { serverTime: now.toISOString(), offers: rows.map((r) => this.toOffer(r, now)) };
  }

  /** One offer (opened from a notification), also when it is no longer open, so the app can say so. */
  async offer(user: AuthUser, offerId: string): Promise<DriverOfferOneDto> {
    const driverId = await this.driverId(user);
    const row = await this.prisma.db.bookingDriverNotification.findFirst({ where: { id: offerId, driverId }, include: this.offerInclude });
    if (!row) throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Offer not found.' });
    const now = new Date();
    if (row.status === OfferStatus.SENT) {
      await this.prisma.db.bookingDriverNotification.updateMany({ where: { id: row.id, status: OfferStatus.SENT }, data: { status: OfferStatus.VIEWED, viewedAt: now } });
      row.status = OfferStatus.VIEWED;
    }
    return { serverTime: now.toISOString(), offer: this.toOffer(row, now) };
  }

  accept(user: AuthUser, offerId: string, requestId: string): Promise<AcceptedOfferDto> {
    return this.assignment.acceptOffer(user, offerId, requestId);
  }

  async decline(user: AuthUser, offerId: string, reason: string | undefined, requestId: string): Promise<void> {
    const driverId = await this.driverId(user);
    const offer = await this.prisma.db.bookingDriverNotification.findFirst({ where: { id: offerId, driverId }, select: { id: true, bookingId: true } });
    if (!offer) throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Offer not found.' });
    const declined = await this.prisma.db.$transaction(async (tx) => {
      const r = await tx.bookingDriverNotification.updateMany({
        where: { id: offer.id, status: { in: OPEN } },
        data: { status: OfferStatus.DECLINED, respondedAt: new Date(), responseReason: reason?.trim() || null },
      });
      if (r.count > 0) {
        await this.audit.log({ actorId: user.id, action: 'dispatch.offer.declined', entityType: 'offer', entityId: offer.id, after: { bookingId: offer.bookingId, reason: reason?.trim() || null }, requestId }, tx);
      }
      return r.count > 0;
    });
    if (!declined) return; // already answered, expired or closed: nothing to do
    await this.dispatch.dropExpiries([offer.id]).catch(() => undefined);
    await this.dispatch.advance(offer.bookingId).catch(() => undefined);
  }

  async rides(user: AuthUser, scope: 'upcoming' | 'past'): Promise<DriverRideDto[]> {
    const driverId = await this.driverId(user);
    const since = new Date(Date.now() - 30 * 86_400_000);
    const rows = await this.prisma.db.bookingAssignment.findMany({
      where: {
        driverId,
        booking:
          scope === 'upcoming'
            ? { status: { in: ACTIVE_TRIP }, anonymisedAt: null }
            : { status: BookingStatus.COMPLETED, completedAt: { gte: since }, anonymisedAt: null },
      },
      include: { vehicle: { select: { plate: true } }, booking: { include: { category: { select: { name: true } } } } },
      orderBy: { booking: { pickupAt: scope === 'upcoming' ? 'asc' : 'desc' } },
      take: 50,
    });
    return rows.map(({ booking: b, vehicle }) => ({
      bookingId: b.id,
      reference: b.reference,
      status: b.status,
      pickupAt: b.pickupAt.toISOString(),
      pickupAddress: b.pickupAddress,
      pickupLat: b.pickupLat,
      pickupLng: b.pickupLng,
      dropoffAddress: b.dropoffAddress,
      dropoffLat: b.dropoffLat,
      dropoffLng: b.dropoffLng,
      passengers: b.passengers,
      passengerName: b.passengerName ?? b.contactName,
      passengerPhone: b.passengerPhone ?? b.contactPhone,
      flightNumber: b.flightNumber,
      notes: b.notes,
      categoryName: b.category.name,
      vehiclePlate: vehicle?.plate ?? null,
      nextStep: NEXT_STEP[b.status] ?? null,
    }));
  }

  async step(user: AuthUser, bookingId: string, dto: UpdateTripStatusDto, requestId: string): Promise<DriverRideDto> {
    const driverId = await this.driverId(user);
    await this.trips.update(user, bookingId, dto.status, requestId, driverId);
    const all = [...(await this.rides(user, 'upcoming')), ...(await this.rides(user, 'past'))];
    const ride = all.find((r) => r.bookingId === bookingId);
    if (!ride) throw new NotFoundException({ code: 'RIDE_NOT_FOUND', message: 'Ride not found.' });
    return ride;
  }
}

// ───────── Controller ─────────

@ApiTags('driver')
@ApiBearerAuth()
@Controller('driver')
export class DriverRidesController {
  constructor(private readonly rides: DriverRidesService) {}

  @Get('offers')
  @RequirePermission('offers.respond')
  @ApiOkResponse({ type: DriverOffersDto })
  offers(@CurrentUser() user: AuthUser): Promise<DriverOffersDto> {
    return this.rides.offers(user);
  }

  @Get('offers/:id')
  @RequirePermission('offers.respond')
  @ApiOkResponse({ type: DriverOfferOneDto })
  offer(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<DriverOfferOneDto> {
    return this.rides.offer(user, id);
  }

  /** First acceptance wins. 409 RIDE_NOT_AVAILABLE ("This ride is no longer available") otherwise. */
  @Post('offers/:id/accept')
  @HttpCode(200)
  @RequirePermission('offers.respond')
  @ApiOkResponse({ type: AcceptedOfferDto })
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @RequestId() requestId: string): Promise<AcceptedOfferDto> {
    return this.rides.accept(user, id, requestId);
  }

  @Post('offers/:id/decline')
  @HttpCode(204)
  @RequirePermission('offers.respond')
  @ApiNoContentResponse()
  decline(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclineOfferDto, @RequestId() requestId: string): Promise<void> {
    return this.rides.decline(user, id, dto.reason, requestId);
  }

  @Get('rides')
  @RequirePermission('trips.read')
  @ApiOkResponse({ type: [DriverRideDto] })
  list(@CurrentUser() user: AuthUser, @Query() query: DriverRidesQueryDto): Promise<DriverRideDto[]> {
    return this.rides.rides(user, query.scope ?? 'upcoming');
  }

  /** On the way → arrived → passenger on board → completed, one step at a time. */
  @Post('rides/:bookingId/status')
  @HttpCode(200)
  @RequirePermission('trips.update')
  @ApiOkResponse({ type: DriverRideDto })
  step(@CurrentUser() user: AuthUser, @Param('bookingId', ParseUUIDPipe) bookingId: string, @Body() dto: UpdateTripStatusDto, @RequestId() requestId: string): Promise<DriverRideDto> {
    return this.rides.step(user, bookingId, dto, requestId);
  }
}
