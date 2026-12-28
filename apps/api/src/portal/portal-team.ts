import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { EnquiryType, type Customer } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { Public } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import type { Env } from '../config/env';
import { renderEnquiryEmail } from '../enquiries/enquiry-email';
import { EmailQueue } from '../notifications/email-queue';
import { PrismaService } from '../prisma/prisma.service';
import { PlaceDto } from '../quotes/dto/quotes.dto';
import { InvitePortalUserDto, PortalUserDto, UpdatePortalUserDto } from './dto/portal.dto';
import { CurrentPortalUser, PortalAuthGuard, type PortalUser } from './portal-auth.guard';
import { PortalUsersService, type AccessActor } from './portal-users';
import { quoteRequestText } from './quote-request-text';

const emptyToUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

// ───────── DTOs ─────────

export class PortalQuoteRequestDto {
  @ApiProperty({ format: 'uuid', description: 'Vehicle class (Group Coach, Luxury Bus)' }) @IsUUID() categoryId!: string;
  @ApiProperty({ type: PlaceDto }) @ValidateNested() @Type(() => PlaceDto) pickup!: PlaceDto;
  @ApiProperty({ type: PlaceDto }) @ValidateNested() @Type(() => PlaceDto) dropoff!: PlaceDto;
  @ApiProperty({ example: '2027-01-15T07:00:00Z' }) @IsISO8601({ strict: true }) pickupAt!: string;
  @ApiProperty({ example: 14 }) @Type(() => Number) @IsInt() @Min(1) @Max(60) passengers!: number;
  @ApiPropertyOptional() @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(120) passengerName?: string;
  @ApiPropertyOptional() @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class PortalQuoteRequestCreatedDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
}

// ───────── Service ─────────

/**
 * What a company's own people do in the portal besides booking: company admins manage their colleagues'
 * access, and anyone asks for a quote for a class without an online price (docs/business-accounts.md, 5b).
 */
@Injectable()
export class PortalTeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: PortalUsersService,
    private readonly audit: AuditService,
    private readonly emails: EmailQueue,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** The signed-in person as stored now (access or role may have changed since the token was issued). */
  async current(user: PortalUser): Promise<Customer> {
    const me = await this.prisma.db.customer.findFirst({
      where: { id: user.id, companyId: user.companyId, portalDisabledAt: null, anonymisedAt: null },
    });
    if (!me) throw new ForbiddenException({ code: 'PORTAL_NO_ACCESS', message: 'Your portal access has ended.' });
    return me;
  }

  /** Only company admins manage colleagues. Returns the actor for the audit log and invite email. */
  async admin(user: PortalUser): Promise<AccessActor> {
    const me = await this.current(user);
    if (me.role !== 'CORPORATE_ADMIN') {
      throw new ForbiddenException({ code: 'PORTAL_ADMIN_ONLY', message: 'Only company admins can manage portal users.' });
    }
    return { userId: null, label: `portal:${me.id}`, invitedBy: me.name };
  }

  async listUsers(user: PortalUser): Promise<PortalUserDto[]> {
    await this.admin(user);
    return this.users.list(user.companyId);
  }

  async invite(user: PortalUser, dto: InvitePortalUserDto, requestId: string): Promise<PortalUserDto> {
    return this.users.invite(await this.admin(user), user.companyId, dto, requestId);
  }

  async resend(user: PortalUser, customerId: string, requestId: string): Promise<void> {
    return this.users.resend(await this.admin(user), user.companyId, customerId, requestId);
  }

  /** Company admins can't change themselves: no locking yourself out, no leaving the company without an admin by accident. */
  async update(user: PortalUser, customerId: string, dto: UpdatePortalUserDto, requestId: string): Promise<PortalUserDto> {
    const actor = await this.admin(user);
    if (customerId === user.id) {
      throw new UnprocessableEntityException({ code: 'PORTAL_SELF', message: 'You can’t change your own access. Ask another company admin or EU Limousine.' });
    }
    return this.users.update(actor, user.companyId, customerId, dto, requestId);
  }

  /** A quote request: stored in Enquiries on the client's account, the team is emailed. */
  async requestQuote(user: PortalUser, dto: PortalQuoteRequestDto, requestId: string): Promise<PortalQuoteRequestCreatedDto> {
    const me = await this.current(user);
    const company = await this.prisma.db.company.findUnique({ where: { id: user.companyId } });
    if (!company?.isActive) throw new UnprocessableEntityException({ code: 'COMPANY_INACTIVE', message: 'This business account is switched off.' });
    const category = await this.prisma.db.vehicleCategory.findFirst({ where: { id: dto.categoryId, isActive: true } });
    if (!category) throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'Vehicle class not found.' });
    const pickupAt = new Date(dto.pickupAt);
    if (pickupAt.getTime() <= Date.now()) {
      throw new UnprocessableEntityException({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fieldErrors: { pickupAt: ['Pickup time must be in the future.'] } });
    }

    const enquiry = await this.prisma.db.enquiry.create({
      data: {
        companyId: company.id,
        type: EnquiryType.BUSINESS,
        name: me.name,
        email: me.email,
        phone: me.phone,
        company: company.name,
        topic: 'portal-quote',
        message: quoteRequestText({
          className: category.name,
          pickupAddress: dto.pickup.address,
          dropoffAddress: dto.dropoff.address,
          pickupAt,
          passengers: dto.passengers,
          passengerName: dto.passengerName,
          notes: dto.notes,
          bookedBy: me.name,
          companyName: company.name,
        }),
        language: me.preferredLanguage,
      },
    });
    await this.audit.log({
      actorId: null,
      actorLabel: `portal:${me.id}`,
      action: 'portal.quote.request',
      entityType: 'enquiry',
      entityId: enquiry.id,
      after: { companyId: company.id, categoryId: category.id, passengers: dto.passengers },
      requestId,
    });
    const to = this.config.get('ENQUIRY_EMAIL', { infer: true });
    if (to) await this.emails.add({ to, ...renderEnquiryEmail(enquiry), template: 'enquiry-staff' }, `enquiry-${enquiry.id}`);
    return { id: enquiry.id };
  }
}

// ───────── Controller ─────────

@ApiTags('portal')
@ApiBearerAuth()
@Public()
@UseGuards(PortalAuthGuard)
@Controller('portal')
export class PortalTeamController {
  constructor(private readonly team: PortalTeamService) {}

  @Get('users')
  @ApiOkResponse({ type: [PortalUserDto] })
  listUsers(@CurrentPortalUser() user: PortalUser): Promise<PortalUserDto[]> {
    return this.team.listUsers(user);
  }

  @Post('users')
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) // each invite sends an email
  @ApiCreatedResponse({ type: PortalUserDto })
  invite(@CurrentPortalUser() user: PortalUser, @Body() dto: InvitePortalUserDto, @RequestId() requestId: string): Promise<PortalUserDto> {
    return this.team.invite(user, dto, requestId);
  }

  @Post('users/:customerId/resend')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiNoContentResponse()
  resend(@CurrentPortalUser() user: PortalUser, @Param('customerId', ParseUUIDPipe) customerId: string, @RequestId() requestId: string): Promise<void> {
    return this.team.resend(user, customerId, requestId);
  }

  @Patch('users/:customerId')
  @ApiOkResponse({ type: PortalUserDto })
  update(
    @CurrentPortalUser() user: PortalUser,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: UpdatePortalUserDto,
    @RequestId() requestId: string,
  ): Promise<PortalUserDto> {
    return this.team.update(user, customerId, dto, requestId);
  }

  @Post('quote-requests')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiCreatedResponse({ type: PortalQuoteRequestCreatedDto })
  requestQuote(@CurrentPortalUser() user: PortalUser, @Body() dto: PortalQuoteRequestDto, @RequestId() requestId: string): Promise<PortalQuoteRequestCreatedDto> {
    return this.team.requestQuote(user, dto, requestId);
  }
}
