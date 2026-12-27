import { Body, Controller, Get, HttpCode, Injectable, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional } from 'class-validator';
import { BookingStatus, Currency, type Prisma } from '@eul/db';
import { Public } from '../auth/decorators';
import { PageQueryDto } from '../common/page-query.dto';
import { RequestId } from '../common/request-id.decorator';
import { CompanyOrdersService } from '../companies/company-orders.service';
import { CompanyOrderCreatedDto, PortalClassPriceDto, PortalOrderDto, PortalPriceRequestDto } from '../companies/dto/companies.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentPortalUser, PortalAuthGuard, type PortalUser } from './portal-auth.guard';
import { rideScope } from './ride-scope';

// ───────── DTOs ─────────

export class PortalRidesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['upcoming', 'past'], default: 'upcoming' })
  @IsOptional()
  @IsIn(['upcoming', 'past'])
  when?: 'upcoming' | 'past';
}

export class PortalRideDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() reference!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) orderReference!: string | null;
  @ApiProperty({ enum: BookingStatus, enumName: 'BookingStatus' }) status!: BookingStatus;
  @ApiProperty({ format: 'date-time' }) pickupAt!: string;
  @ApiProperty() pickupAddress!: string;
  @ApiProperty() dropoffAddress!: string;
  @ApiProperty() categoryName!: string;
  @ApiProperty() passengers!: number;
  @ApiPropertyOptional({ nullable: true, type: String }) passengerName!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) flightNumber!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) costCentre!: string | null;
  @ApiProperty() priceMinor!: number;
  @ApiProperty({ enum: Currency, enumName: 'Currency' }) currency!: Currency;
  @ApiProperty({ description: 'Who in the company booked it' }) bookedByName!: string;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'Chauffeur, once assigned' }) chauffeurName!: string | null;
}

export class PortalRidePageDto {
  @ApiProperty({ type: [PortalRideDto] }) items!: PortalRideDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

// ───────── Service ─────────

const rideInclude = {
  category: { select: { name: true } },
  customer: { select: { name: true } },
  assignment: { include: { driver: { include: { user: { select: { name: true } } } } } },
} as const satisfies Prisma.BookingInclude;

@Injectable()
export class PortalRidesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: PortalUser, q: PortalRidesQueryDto): Promise<PortalRidePageDto> {
    const now = new Date();
    const past = q.when === 'past';
    const where: Prisma.BookingWhereInput = {
      ...rideScope(user),
      anonymisedAt: null,
      ...(past
        ? { OR: [{ pickupAt: { lt: now } }, { status: { in: [BookingStatus.COMPLETED, BookingStatus.CANCELLED] } }] }
        : { pickupAt: { gte: now }, status: { notIn: [BookingStatus.COMPLETED, BookingStatus.CANCELLED] } }),
    };
    const [rows, total] = await this.prisma.db.$transaction([
      this.prisma.db.booking.findMany({
        where,
        include: rideInclude,
        orderBy: { pickupAt: past ? 'desc' : 'asc' },
        skip: q.skip,
        take: q.pageSize,
      }),
      this.prisma.db.booking.count({ where }),
    ]);
    return {
      items: rows.map((b) => ({
        id: b.id,
        reference: b.reference,
        orderReference: b.orderReference,
        status: b.status,
        pickupAt: b.pickupAt.toISOString(),
        pickupAddress: b.pickupAddress,
        dropoffAddress: b.dropoffAddress,
        categoryName: b.category.name,
        passengers: b.passengers,
        passengerName: b.passengerName,
        flightNumber: b.flightNumber,
        costCentre: b.costCentre,
        priceMinor: b.priceMinor,
        currency: b.currency,
        bookedByName: b.contactName ?? b.customer.name,
        chauffeurName: b.assignment?.driver.user.name ?? null,
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }
}

// ───────── Controller ─────────

/** Company portal: prices, booking on account, and rides. Portal token only (not staff). */
@ApiTags('portal')
@ApiBearerAuth()
@Public()
@UseGuards(PortalAuthGuard)
@Controller('portal')
export class PortalBookingsController {
  constructor(
    private readonly orders: CompanyOrdersService,
    private readonly rides: PortalRidesService,
  ) {}

  /** What each class costs the company for one trip (discount applied; coaches: quote on request). */
  @Post('prices')
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) // each call asks Google for a route
  @HttpCode(200)
  @ApiOkResponse({ type: [PortalClassPriceDto] })
  prices(@CurrentPortalUser() user: PortalUser, @Body() dto: PortalPriceRequestDto): Promise<PortalClassPriceDto[]> {
    return this.orders.prices(user.companyId, dto);
  }

  /** Book one or more vehicles on the company's account. */
  @Post('orders')
  @ApiCreatedResponse({ type: CompanyOrderCreatedDto })
  order(@CurrentPortalUser() user: PortalUser, @Body() dto: PortalOrderDto, @RequestId() requestId: string): Promise<CompanyOrderCreatedDto> {
    return this.orders.createFromPortal(user, dto, requestId);
  }

  @Get('rides')
  @ApiOkResponse({ type: PortalRidePageDto })
  list(@CurrentPortalUser() user: PortalUser, @Query() q: PortalRidesQueryDto): Promise<PortalRidePageDto> {
    return this.rides.list(user, q);
  }
}
