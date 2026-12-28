import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EnquiryStatus, type Company, type Prisma } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/decorators';
import { rethrowNotFound } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import type { CompanyDto, CompanyPageDto, CompanyQueryDto, CreateCompanyDto, UpdateCompanyDto } from './dto/companies.dto';

const NOT_FOUND = { code: 'COMPANY_NOT_FOUND', message: 'Business client not found.' };

const withCounts = {
  _count: { select: { bookings: true, enquiries: { where: { status: EnquiryStatus.NEW } } } },
} as const satisfies Prisma.CompanyInclude;

type CompanyRow = Company & { _count: { bookings: number; enquiries: number } };

function toDto(c: CompanyRow): CompanyDto {
  return {
    id: c.id,
    name: c.name,
    vatNumber: c.vatNumber,
    billingEmail: c.billingEmail,
    billingAddress: c.billingAddress,
    contactName: c.contactName,
    contactPhone: c.contactPhone,
    billingMode: c.billingMode,
    paymentTermsDays: c.paymentTermsDays,
    discountBps: c.discountBps,
    currency: c.currency,
    notes: c.notes,
    isActive: c.isActive,
    bookingCount: c._count.bookings,
    openEnquiryCount: c._count.enquiries,
    createdAt: c.createdAt.toISOString(),
  };
}

/** The fields an audit row keeps: terms, not contact details. */
function terms(c: Company): Prisma.InputJsonValue {
  return {
    name: c.name,
    billingMode: c.billingMode,
    paymentTermsDays: c.paymentTermsDays,
    discountBps: c.discountBps,
    currency: c.currency,
    isActive: c.isActive,
  };
}

/** Business client accounts (docs/business-accounts.md). Bookings on account: CompanyOrdersService. */
@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(q: CompanyQueryDto): Promise<CompanyPageDto> {
    const s = q.search;
    const where: Prisma.CompanyWhereInput = {
      isActive: q.isActive,
      ...(s
        ? {
            OR: [
              { name: { contains: s, mode: 'insensitive' } },
              { vatNumber: { contains: s, mode: 'insensitive' } },
              { billingEmail: { contains: s, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.db.$transaction([
      this.prisma.db.company.findMany({ where, include: withCounts, orderBy: { name: 'asc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.db.company.count({ where }),
    ]);
    return { items: rows.map(toDto), total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<CompanyDto> {
    const row = await this.prisma.db.company.findUnique({ where: { id }, include: withCounts });
    if (!row) throw new NotFoundException(NOT_FOUND);
    return toDto(row);
  }

  async create(actor: AuthUser, dto: CreateCompanyDto, requestId: string): Promise<CompanyDto> {
    const name = dto.name.trim();
    const duplicate = await this.prisma.db.company.findFirst({ where: { name: { equals: name, mode: 'insensitive' } }, select: { id: true } });
    if (duplicate) throw new ConflictException({ code: 'COMPANY_EXISTS', message: 'A business client with this name already exists.' });

    return this.prisma.db.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name,
          vatNumber: dto.vatNumber ?? null,
          billingEmail: dto.billingEmail.toLowerCase(),
          billingAddress: dto.billingAddress ?? null,
          contactName: dto.contactName ?? null,
          contactPhone: dto.contactPhone ?? null,
          billingMode: dto.billingMode,
          paymentTermsDays: dto.paymentTermsDays,
          discountBps: dto.discountBps,
          currency: dto.currency,
          notes: dto.notes ?? null,
        },
        include: withCounts,
      });
      await this.audit.log(
        { actorId: actor.id, action: 'company.create', entityType: 'company', entityId: company.id, after: terms(company), requestId },
        tx,
      );
      return toDto(company);
    });
  }

  async update(actor: AuthUser, id: string, dto: UpdateCompanyDto, requestId: string): Promise<CompanyDto> {
    return this.prisma.db.$transaction(async (tx) => {
      const before = await tx.company.findUnique({ where: { id } });
      if (!before) throw new NotFoundException(NOT_FOUND);
      if (dto.name && dto.name.trim().toLowerCase() !== before.name.toLowerCase()) {
        const duplicate = await tx.company.findFirst({
          where: { id: { not: id }, name: { equals: dto.name.trim(), mode: 'insensitive' } },
          select: { id: true },
        });
        if (duplicate) throw new ConflictException({ code: 'COMPANY_EXISTS', message: 'A business client with this name already exists.' });
      }
      const after = await tx.company
        .update({
          where: { id },
          data: {
            name: dto.name?.trim(),
            vatNumber: dto.vatNumber,
            billingEmail: dto.billingEmail?.toLowerCase(),
            billingAddress: dto.billingAddress,
            contactName: dto.contactName,
            contactPhone: dto.contactPhone,
            billingMode: dto.billingMode,
            paymentTermsDays: dto.paymentTermsDays,
            discountBps: dto.discountBps,
            currency: dto.currency,
            notes: dto.notes,
            isActive: dto.isActive,
          },
          include: withCounts,
        })
        .catch((error: unknown) => rethrowNotFound(error, NOT_FOUND.code, NOT_FOUND.message));
      // A discount or payment-terms change is a price change (§4.7): always audited.
      await this.audit.log(
        { actorId: actor.id, action: 'company.update', entityType: 'company', entityId: id, before: terms(before), after: terms(after), requestId },
        tx,
      );
      return toDto(after);
    });
  }
}
