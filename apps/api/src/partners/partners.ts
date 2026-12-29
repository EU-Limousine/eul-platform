import { Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { RequestId } from '../common/request-id.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePartnerDto, PartnerDto, PartnerPageDto, PartnerQueryDto, UpdatePartnerDto } from './partners.dto';

const withCounts = { _count: { select: { drivers: true, vehicles: true } } } as const satisfies Prisma.PartnerInclude;
type PartnerRow = Prisma.PartnerGetPayload<{ include: typeof withCounts }>;

function toDto(p: PartnerRow): PartnerDto {
  return {
    id: p.id,
    name: p.name,
    cvr: p.cvr,
    contactName: p.contactName,
    email: p.email,
    phone: p.phone,
    address: p.address,
    bankAccount: p.bankAccount,
    commissionBps: p.commissionBps,
    settlementPeriod: p.settlementPeriod,
    isActive: p.isActive,
    notes: p.notes,
    driverCount: p._count.drivers,
    vehicleCount: p._count.vehicles,
    createdAt: p.createdAt.toISOString(),
  };
}

/** What the audit log keeps of a partner (the bank account is recorded as changed, not its value). */
function auditView(p: { name: string; commissionBps: number; settlementPeriod: string; isActive: boolean; bankAccount: string | null }) {
  return { name: p.name, commissionBps: p.commissionBps, settlementPeriod: p.settlementPeriod, isActive: p.isActive, hasBankAccount: !!p.bankAccount };
}

/** Partner companies that supply drivers and cars (docs/partners-and-payouts.md). */
@Injectable()
export class PartnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(q: PartnerQueryDto): Promise<PartnerPageDto> {
    const where: Prisma.PartnerWhereInput = {
      isActive: q.isActive,
      ...(q.search
        ? {
            OR: [
              { name: { contains: q.search, mode: 'insensitive' } },
              { cvr: { contains: q.search } },
              { email: { contains: q.search, mode: 'insensitive' } },
              { contactName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.db.$transaction([
      this.prisma.db.partner.findMany({ where, include: withCounts, orderBy: [{ isActive: 'desc' }, { name: 'asc' }], skip: q.skip, take: q.pageSize }),
      this.prisma.db.partner.count({ where }),
    ]);
    return { items: rows.map(toDto), total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<PartnerDto> {
    const row = await this.prisma.db.partner.findUnique({ where: { id }, include: withCounts });
    if (!row) throw new NotFoundException({ code: 'PARTNER_NOT_FOUND', message: 'Partner company not found.' });
    return toDto(row);
  }

  async create(actor: AuthUser, dto: CreatePartnerDto, requestId: string): Promise<PartnerDto> {
    const row = await this.prisma.db.$transaction(async (tx) => {
      const created = await tx.partner.create({ data: { ...dto, email: dto.email.toLowerCase() }, include: withCounts });
      await this.audit.log(
        { actorId: actor.id, action: 'partner.create', entityType: 'partner', entityId: created.id, after: auditView(created), requestId },
        tx,
      );
      return created;
    });
    return toDto(row);
  }

  async update(actor: AuthUser, id: string, dto: UpdatePartnerDto, requestId: string): Promise<PartnerDto> {
    const before = await this.prisma.db.partner.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: 'PARTNER_NOT_FOUND', message: 'Partner company not found.' });
    const row = await this.prisma.db.$transaction(async (tx) => {
      const updated = await tx.partner.update({
        where: { id },
        data: { ...dto, ...(dto.email ? { email: dto.email.toLowerCase() } : {}) },
        include: withCounts,
      });
      await this.audit.log(
        {
          actorId: actor.id,
          action: 'partner.update',
          entityType: 'partner',
          entityId: id,
          before: auditView(before),
          after: { ...auditView(updated), bankAccountChanged: dto.bankAccount !== undefined && dto.bankAccount !== before.bankAccount },
          requestId,
        },
        tx,
      );
      return updated;
    });
    return toDto(row);
  }
}

@ApiTags('partners')
@ApiBearerAuth()
@Controller('partners')
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Get()
  @RequirePermission('partners.read')
  @ApiOkResponse({ type: PartnerPageDto })
  list(@Query() q: PartnerQueryDto): Promise<PartnerPageDto> {
    return this.partners.list(q);
  }

  @Get(':id')
  @RequirePermission('partners.read')
  @ApiOkResponse({ type: PartnerDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<PartnerDto> {
    return this.partners.get(id);
  }

  @Post()
  @RequirePermission('partners.write')
  @ApiCreatedResponse({ type: PartnerDto })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePartnerDto, @RequestId() requestId: string): Promise<PartnerDto> {
    return this.partners.create(user, dto, requestId);
  }

  @Patch(':id')
  @RequirePermission('partners.write')
  @ApiOkResponse({ type: PartnerDto })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerDto,
    @RequestId() requestId: string,
  ): Promise<PartnerDto> {
    return this.partners.update(user, id, dto, requestId);
  }
}
