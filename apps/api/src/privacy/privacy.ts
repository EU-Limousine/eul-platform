import { Body, ConflictException, Controller, HttpCode, Injectable, Module, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { BookingStatus, eraseEmail } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { PrismaService } from '../prisma/prisma.service';

/**
 * GDPR requests from customers, handled by an admin in the dashboard (Privacy screen):
 * - export: everything we hold about one email address (Art. 15 access / Art. 20 portability),
 * - erase: anonymise it (Art. 17). Bookings and payments keep reference, date and amount
 *   (Bookkeeping Act); name, contact details, addresses, flight and notes are removed.
 * The email goes in the request body, never in a URL (URLs end up in logs).
 */

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PrivacyEmailDto {
  @ApiProperty({ description: 'The customer\'s email address, exactly as they booked or wrote with' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class PrivacyEraseDto extends PrivacyEmailDto {
  @ApiProperty({ description: 'Why: e.g. "Customer request by email 2026-12-02, ticket 123". Stored in the audit log.' })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class ErasureCountsDto {
  @ApiProperty() bookings!: number;
  @ApiProperty() quotes!: number;
  @ApiProperty() checkouts!: number;
  @ApiProperty() enquiries!: number;
  @ApiProperty() notifications!: number;
  @ApiProperty() auditEntries!: number;
}

export class PrivacyEraseResultDto {
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) customerId!: string | null;
  @ApiProperty({ type: ErasureCountsDto }) counts!: ErasureCountsDto;
}

export class PrivacyExportDto {
  @ApiProperty({ format: 'date-time' }) exportedAt!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ description: 'False when nothing is stored for this address' }) found!: boolean;
  @ApiProperty({ type: Object, nullable: true }) customer!: Record<string, unknown> | null;
  @ApiProperty({ type: [Object] }) bookings!: Record<string, unknown>[];
  @ApiProperty({ type: [Object], description: 'Payments that did not (yet) become a booking' }) checkouts!: Record<string, unknown>[];
  @ApiProperty({ type: [Object] }) enquiries!: Record<string, unknown>[];
  @ApiProperty({ type: [Object] }) notifications!: Record<string, unknown>[];
}

const OPEN_STATUSES = Object.values(BookingStatus).filter((s) => s !== BookingStatus.COMPLETED && s !== BookingStatus.CANCELLED);

@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async export(email: string, actor: AuthUser, requestId?: string): Promise<PrivacyExportDto> {
    const db = this.prisma.db;
    const byEmail = { equals: email, mode: 'insensitive' as const };
    const customer = await db.customer.findFirst({ where: { email: byEmail } });
    const [bookings, checkouts, enquiries, notifications] = await Promise.all([
      customer
        ? db.booking.findMany({
            where: { customerId: customer.id },
            orderBy: { pickupAt: 'desc' },
            include: {
              category: { select: { name: true } },
              payment: { select: { amountMinor: true, currency: true, status: true, createdAt: true, refunds: { select: { amountMinor: true, currency: true, status: true, createdAt: true } } } },
              statusHistory: { select: { fromStatus: true, toStatus: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
              assignment: { select: { createdAt: true, driver: { select: { user: { select: { name: true } } } } } },
            },
          })
        : [],
      db.checkoutSession.findMany({
        where: { customerEmail: byEmail, bookingId: null },
        include: { quote: { select: { pickupAddress: true, dropoffAddress: true, pickupAt: true, amountMinor: true, currency: true } } },
      }),
      db.enquiry.findMany({ where: { email: byEmail }, orderBy: { createdAt: 'desc' } }),
      db.notificationLog.findMany({
        where: { recipient: byEmail },
        orderBy: { createdAt: 'desc' },
        select: { channel: true, template: true, status: true, createdAt: true, sentAt: true },
      }),
    ]);

    const result: PrivacyExportDto = {
      exportedAt: new Date().toISOString(),
      email,
      found: !!customer || checkouts.length + enquiries.length + notifications.length > 0,
      customer: customer
        ? { name: customer.name, email: customer.email, phone: customer.phone, preferredLanguage: customer.preferredLanguage, createdAt: customer.createdAt }
        : null,
      bookings: bookings.map((b) => ({
        reference: b.reference,
        status: b.status,
        pickupAt: b.pickupAt,
        pickupAddress: b.pickupAddress,
        dropoffAddress: b.dropoffAddress,
        passengers: b.passengers,
        vehicleClass: b.category.name,
        bookedAs: { name: b.contactName, phone: b.contactPhone },
        passenger: { name: b.passengerName, phone: b.passengerPhone },
        flightNumber: b.flightNumber,
        notes: b.notes,
        language: b.language,
        price: { amountMinor: b.priceMinor, currency: b.currency },
        payment: b.payment,
        statusHistory: b.statusHistory,
        chauffeur: b.assignment ? { name: b.assignment.driver.user.name, assignedAt: b.assignment.createdAt } : null,
        createdAt: b.createdAt,
      })),
      checkouts: checkouts.map((c) => ({
        status: c.status,
        name: c.customerName,
        email: c.customerEmail,
        phone: c.customerPhone,
        passenger: { name: c.passengerName, phone: c.passengerPhone },
        flightNumber: c.flightNumber,
        notes: c.notes,
        journey: c.quote,
        createdAt: c.createdAt,
      })),
      enquiries: enquiries.map((e) => ({
        type: e.type,
        name: e.name,
        email: e.email,
        phone: e.phone,
        company: e.company,
        bookingReference: e.bookingReference,
        message: e.message,
        createdAt: e.createdAt,
      })),
      notifications,
    };

    await this.audit.log({
      actorId: actor.id,
      action: 'privacy.export',
      entityType: 'customer',
      entityId: customer?.id,
      after: { found: result.found, bookings: bookings.length, checkouts: checkouts.length, enquiries: enquiries.length },
      requestId,
    });
    return result;
  }

  async erase(dto: PrivacyEraseDto, actor: AuthUser, requestId?: string): Promise<PrivacyEraseResultDto> {
    return this.prisma.db.$transaction(
      async (tx) => {
        const customer = await tx.customer.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' } } });
        if (customer) {
          const open = await tx.booking.count({ where: { customerId: customer.id, status: { in: OPEN_STATUSES } } });
          if (open > 0) {
            throw new ConflictException({
              code: 'BOOKINGS_OPEN',
              message: `This customer has ${open} booking(s) that are not completed or cancelled. Finish or cancel them first.`,
            });
          }
        }
        const result = await eraseEmail(tx, dto.email);
        // No personal data in the audit entry: only who, why and how much.
        await this.audit.log(
          {
            actorId: actor.id,
            action: 'privacy.erase',
            entityType: 'customer',
            entityId: result.customerId ?? undefined,
            after: { reason: dto.reason, ...result.counts },
            requestId,
          },
          tx,
        );
        return result;
      },
      { timeout: 60_000 },
    );
  }
}

@ApiTags('privacy')
@ApiBearerAuth()
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Post('export')
  @HttpCode(200)
  @RequirePermission('data.export')
  @ApiOkResponse({ type: PrivacyExportDto })
  export(@Body() dto: PrivacyEmailDto, @CurrentUser() user: AuthUser, @RequestId() requestId: string): Promise<PrivacyExportDto> {
    return this.privacy.export(dto.email, user, requestId);
  }

  @Post('erase')
  @HttpCode(200)
  @RequirePermission('customers.erase')
  @ApiOkResponse({ type: PrivacyEraseResultDto })
  erase(@Body() dto: PrivacyEraseDto, @CurrentUser() user: AuthUser, @RequestId() requestId: string): Promise<PrivacyEraseResultDto> {
    return this.privacy.erase(dto, user, requestId);
  }
}

@Module({ controllers: [PrivacyController], providers: [PrivacyService] })
export class PrivacyModule {}
