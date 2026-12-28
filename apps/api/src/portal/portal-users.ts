import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { PortalTokenPurpose, type Customer } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { renderPortalInvite } from '../notifications/templates/portal-emails';
import { PrismaService } from '../prisma/prisma.service';
import { InvitePortalUserDto, PortalUserDto, UpdatePortalUserDto } from './dto/portal.dto';
import { PortalAuthService } from './portal-auth.service';
import { portalStatus } from './portal-rules';

const NOT_FOUND = { code: 'PORTAL_USER_NOT_FOUND', message: 'This person is not a booker for this business client.' };

function toDto(c: Customer & { _count: { bookings: number } }): PortalUserDto {
  return {
    id: c.id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    role: c.role,
    status: portalStatus(c),
    invitedAt: c.portalInvitedAt?.toISOString() ?? null,
    activatedAt: c.portalActivatedAt?.toISOString() ?? null,
    lastLoginAt: c.lastLoginAt?.toISOString() ?? null,
    bookingCount: c._count.bookings,
  };
}

const withCount = { _count: { select: { bookings: true } } } as const;

/** Who changes portal access: a staff member, or a company admin in the portal. */
export interface AccessActor {
  /** Staff user id; null for a company admin (no staff account). */
  userId: string | null;
  /** Audit label for portal people, e.g. "portal:<customer id>". */
  label?: string;
  /** Shown in the invite email: "EU Limousine" or the colleague's name. */
  invitedBy: string;
}

export const staffActor = (user: AuthUser): AccessActor => ({ userId: user.id, invitedBy: 'EU Limousine' });

/**
 * Who of a business client may use the company portal (docs/business-accounts.md, slice 4).
 * Everyone who books for the client is listed; staff invite them, change their role or remove access.
 */
@Injectable()
export class PortalUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly portal: PortalAuthService,
  ) {}

  async list(companyId: string): Promise<PortalUserDto[]> {
    await this.company(companyId);
    const rows = await this.prisma.db.customer.findMany({
      where: { companyId, anonymisedAt: null },
      include: withCount,
      orderBy: [{ portalActivatedAt: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
    });
    return rows.map(toDto);
  }

  /** Gives a person portal access and emails them a link to choose a password (7 days). */
  async invite(actor: AccessActor, companyId: string, dto: InvitePortalUserDto, requestId: string): Promise<PortalUserDto> {
    const company = await this.company(companyId);
    if (!company.isActive) {
      throw new UnprocessableEntityException({ code: 'COMPANY_INACTIVE', message: 'This business client is switched off. Switch it on to invite people.' });
    }
    const email = dto.email.toLowerCase();
    const language = dto.language ?? 'en';
    const existing = await this.prisma.db.customer.findUnique({ where: { email } });
    if (existing?.companyId && existing.companyId !== companyId) {
      throw new ConflictException({ code: 'BOOKER_OTHER_COMPANY', message: 'This email already belongs to another business client.' });
    }
    if (existing && portalStatus(existing) === 'ACTIVE') {
      throw new ConflictException({ code: 'PORTAL_ALREADY_ACTIVE', message: 'This person already has portal access.' });
    }

    const now = new Date();
    // An existing customer's name is kept (audit M4); role, company and invite date are set.
    // Someone whose access was removed starts again: old password gone, a new one is chosen from the link.
    const customer = existing
      ? await this.prisma.db.customer.update({
          where: { id: existing.id },
          data: {
            companyId,
            role: dto.role,
            portalInvitedAt: now,
            portalDisabledAt: null,
            portalActivatedAt: null,
            passwordHash: null,
            preferredLanguage: language,
          },
          include: withCount,
        })
      : await this.prisma.db.customer.create({
          data: { email, name: dto.name, companyId, role: dto.role, portalInvitedAt: now, preferredLanguage: language },
          include: withCount,
        });

    await this.sendInvite(customer, company.name, language, actor.invitedBy);
    await this.audit.log({
      actorId: actor.userId,
      actorLabel: actor.label,
      action: 'portal.invite',
      entityType: 'customer',
      entityId: customer.id,
      after: { companyId, role: dto.role },
      requestId,
    });
    return toDto(customer);
  }

  /** A new invite link for someone who has not chosen a password yet (the old link stops working). */
  async resend(actor: AccessActor, companyId: string, customerId: string, requestId: string): Promise<void> {
    const company = await this.company(companyId);
    const customer = await this.booker(companyId, customerId);
    if (portalStatus(customer) !== 'INVITED') {
      throw new ConflictException({ code: 'PORTAL_NOT_INVITED', message: 'Only people who have not chosen a password yet can get a new invite.' });
    }
    await this.prisma.db.customer.update({ where: { id: customer.id }, data: { portalInvitedAt: new Date() } });
    await this.sendInvite(customer, company.name, customer.preferredLanguage, actor.invitedBy);
    await this.audit.log({ actorId: actor.userId,
      actorLabel: actor.label, action: 'portal.invite.resend', entityType: 'customer', entityId: customer.id, requestId });
  }

  /** Change role, or remove / restore access. Removing access signs the person out everywhere at once. */
  async update(actor: AccessActor, companyId: string, customerId: string, dto: UpdatePortalUserDto, requestId: string): Promise<PortalUserDto> {
    const before = await this.booker(companyId, customerId);
    const now = new Date();
    const updated = await this.prisma.db.$transaction(async (tx) => {
      if (dto.active === false) {
        await tx.portalRefreshToken.updateMany({ where: { customerId, revokedAt: null }, data: { revokedAt: now } });
        await tx.portalToken.updateMany({ where: { customerId, usedAt: null }, data: { usedAt: now } });
      }
      const result = await tx.customer.update({
        where: { id: customerId },
        data: {
          role: dto.role,
          portalDisabledAt: dto.active === false ? now : dto.active === true ? null : undefined,
        },
        include: withCount,
      });
      await this.audit.log(
        {
          actorId: actor.userId,
      actorLabel: actor.label,
          action: 'portal.user.update',
          entityType: 'customer',
          entityId: customerId,
          before: { role: before.role, status: portalStatus(before) },
          after: { role: result.role, status: portalStatus(result) },
          requestId,
        },
        tx,
      );
      return result;
    });
    return toDto(updated);
  }

  private async sendInvite(customer: Customer, companyName: string, language: string, invitedBy: string): Promise<void> {
    const link = await this.portal.createLink(customer.id, PortalTokenPurpose.INVITE, language);
    await this.portal.send(customer.email, renderPortalInvite({ name: customer.name, companyName, invitedBy, link }), 'portal-invite');
  }

  private async company(id: string) {
    const company = await this.prisma.db.company.findUnique({ where: { id } });
    if (!company) throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Business client not found.' });
    return company;
  }

  private async booker(companyId: string, customerId: string) {
    const customer = await this.prisma.db.customer.findFirst({ where: { id: customerId, companyId, anonymisedAt: null } });
    if (!customer) throw new NotFoundException(NOT_FOUND);
    return customer;
  }
}

@ApiTags('companies')
@ApiBearerAuth()
@Controller('companies/:companyId/portal-users')
export class PortalUsersController {
  constructor(private readonly users: PortalUsersService) {}

  @Get()
  @RequirePermission('companies.read')
  @ApiOkResponse({ type: [PortalUserDto] })
  list(@Param('companyId', ParseUUIDPipe) companyId: string): Promise<PortalUserDto[]> {
    return this.users.list(companyId);
  }

  @Post()
  @RequirePermission('companies.write')
  @ApiOkResponse({ type: PortalUserDto })
  invite(
    @CurrentUser() user: AuthUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: InvitePortalUserDto,
    @RequestId() requestId: string,
  ): Promise<PortalUserDto> {
    return this.users.invite(staffActor(user), companyId, dto, requestId);
  }

  @Post(':customerId/resend')
  @HttpCode(204)
  @RequirePermission('companies.write')
  @ApiNoContentResponse()
  resend(
    @CurrentUser() user: AuthUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @RequestId() requestId: string,
  ): Promise<void> {
    return this.users.resend(staffActor(user), companyId, customerId, requestId);
  }

  @Patch(':customerId')
  @RequirePermission('companies.write')
  @ApiOkResponse({ type: PortalUserDto })
  update(
    @CurrentUser() user: AuthUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: UpdatePortalUserDto,
    @RequestId() requestId: string,
  ): Promise<PortalUserDto> {
    return this.users.update(staffActor(user), companyId, customerId, dto, requestId);
  }
}
