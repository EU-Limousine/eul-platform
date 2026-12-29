import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { BookingStatus, PayeeType, StatementStatus, type Currency, type Prisma, type SettlementPeriod } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators';
import { rethrowUnique } from '../common/prisma-errors';
import { RequestId } from '../common/request-id.decorator';
import { dateOnly, toIsoDate } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { copenhagenMidnight, newStatementReference, payeeFor, payeeKey, periodRange, splitRide, type Payee } from './payout-rules';
import {
  CreateStatementsDto,
  EarningsDto,
  EarningsQueryDto,
  MarkPaidDto,
  PayeePreviewDto,
  PayoutPreviewQueryDto,
  StatementDetailDto,
  StatementDto,
  StatementPageDto,
  StatementQueryDto,
  type EarningRideDto,
  type EarningTotalDto,
} from './payouts.dto';

const payeeSelect = { id: true, name: true, commissionBps: true, settlementPeriod: true } as const;

const rideInclude = {
  assignment: {
    include: {
      partner: { select: payeeSelect },
      driver: { include: { user: { select: { name: true } } } },
    },
  },
  payoutLine: { include: { statement: { select: { reference: true, status: true } } } },
} as const satisfies Prisma.BookingInclude;

type RideRow = Prisma.BookingGetPayload<{ include: typeof rideInclude }>;

interface PayeeInfo {
  payee: Payee;
  name: string;
  settlementPeriod: SettlementPeriod;
  commissionBps: number | null;
}

/** Who is paid for a ride and at which current rate (null = employee: no ride earnings). */
function payeeInfo(r: RideRow): PayeeInfo | null {
  const a = r.assignment;
  if (!a) return null;
  const payee = payeeFor({ partnerId: a.partnerId, driverId: a.driverId, driverType: a.driver.driverType });
  if (!payee) return null;
  if (payee.type === 'PARTNER') {
    return a.partner
      ? { payee, name: a.partner.name, settlementPeriod: a.partner.settlementPeriod, commissionBps: a.partner.commissionBps }
      : null;
  }
  return { payee, name: a.driver.user.name, settlementPeriod: a.driver.settlementPeriod, commissionBps: a.driver.commissionBps };
}

const statementInclude = {
  driver: { include: { user: { select: { name: true } } } },
  partner: { select: { name: true } },
} as const satisfies Prisma.PayoutStatementInclude;

type StatementRow = Prisma.PayoutStatementGetPayload<{ include: typeof statementInclude }>;

function toStatementDto(s: StatementRow): StatementDto {
  return {
    id: s.id,
    reference: s.reference,
    payeeType: s.payeeType,
    payeeId: (s.payeeType === PayeeType.PARTNER ? s.partnerId : s.driverId) ?? '',
    payeeName: s.payeeType === PayeeType.PARTNER ? (s.partner?.name ?? '') : (s.driver?.user.name ?? ''),
    periodStart: toIsoDate(s.periodStart),
    periodEnd: toIsoDate(s.periodEnd),
    currency: s.currency,
    commissionBps: s.commissionBps,
    rideCount: s.rideCount,
    grossMinor: s.grossMinor,
    commissionMinor: s.commissionMinor,
    payoutMinor: s.payoutMinor,
    status: s.status,
    paidAt: s.paidAt?.toISOString() ?? null,
    paymentReference: s.paymentReference,
    createdAt: s.createdAt.toISOString(),
  };
}

function badPeriod(): never {
  throw new UnprocessableEntityException({
    code: 'VALIDATION_FAILED',
    message: 'Some fields are invalid.',
    fieldErrors: { to: ['The period must start before it ends.'] },
  });
}

function range(from: string, to: string) {
  try {
    return periodRange(from, to);
  } catch {
    return badPeriod();
  }
}

/** Groups unsettled rides by payee and currency. */
function groupRides(rows: RideRow[], period?: SettlementPeriod) {
  const groups = new Map<string, { info: PayeeInfo; currency: Currency; rides: RideRow[] }>();
  for (const r of rows) {
    const info = payeeInfo(r);
    if (!info || (period && info.settlementPeriod !== period)) continue;
    const key = `${payeeKey(info.payee)}:${r.currency}`;
    const group = groups.get(key) ?? { info, currency: r.currency, rides: [] };
    group.rides.push(r);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.info.name.localeCompare(b.info.name) || a.currency.localeCompare(b.currency));
}

/**
 * Driver and partner earnings and payout statements (docs/partners-and-payouts.md).
 * Only COMPLETED rides count, by the day they were completed (Copenhagen). A statement freezes the
 * amounts; a ride can be on one statement only (unique line per booking).
 */
@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private completedRides(from: string, to: string, extra: Prisma.BookingWhereInput = {}) {
    const { gte, lt } = range(from, to);
    return this.prisma.db.booking.findMany({
      where: { status: BookingStatus.COMPLETED, completedAt: { gte, lt }, assignment: { isNot: null }, ...extra },
      include: rideInclude,
      orderBy: { completedAt: 'asc' },
    });
  }

  async preview(q: PayoutPreviewQueryDto): Promise<PayeePreviewDto[]> {
    const rows = await this.completedRides(q.from, q.to, { payoutLine: { is: null } });
    return groupRides(rows, q.settlementPeriod).map(({ info, currency, rides }) => {
      const gross = rides.reduce((sum, r) => sum + r.priceMinor, 0);
      let commission: number | null = null;
      if (info.commissionBps !== null) {
        const rate = info.commissionBps;
        commission = rides.reduce((sum, r) => sum + splitRide(r.priceMinor, rate).commissionMinor, 0);
      }
      return {
        payeeType: info.payee.type,
        payeeId: info.payee.id,
        name: info.name,
        settlementPeriod: info.settlementPeriod,
        commissionBps: info.commissionBps,
        currency,
        rideCount: rides.length,
        grossMinor: gross,
        commissionMinor: commission,
        payoutMinor: commission === null ? null : gross - commission,
      };
    });
  }

  /** Creates DRAFT statements for every payee (with a commission set) that has unsettled rides in the period. */
  async createStatements(actor: AuthUser, dto: CreateStatementsDto, requestId: string): Promise<StatementDto[]> {
    range(dto.from, dto.to);
    const wanted = dto.payees?.length ? new Set(dto.payees.map((p) => `${p.payeeType}:${p.payeeId}`)) : null;
    try {
      const created = await this.prisma.db.$transaction(async (tx) => {
        const { gte, lt } = range(dto.from, dto.to);
        const rows = await tx.booking.findMany({
          where: { status: BookingStatus.COMPLETED, completedAt: { gte, lt }, assignment: { isNot: null }, payoutLine: { is: null } },
          include: rideInclude,
          orderBy: { completedAt: 'asc' },
        });
        const ids: string[] = [];
        for (const { info, currency, rides } of groupRides(rows, dto.settlementPeriod)) {
          if (info.commissionBps === null) continue; // no commission set: shown in the preview, never guessed
          if (wanted && !wanted.has(payeeKey(info.payee))) continue;
          const rate = info.commissionBps;
          const lines = rides.map((r) => ({ bookingId: r.id, completedAt: r.completedAt ?? new Date(), rideAmountMinor: r.priceMinor, ...splitRide(r.priceMinor, rate) }));
          const statement = await tx.payoutStatement.create({
            data: {
              reference: newStatementReference(),
              payeeType: info.payee.type,
              driverId: info.payee.type === 'DRIVER' ? info.payee.id : null,
              partnerId: info.payee.type === 'PARTNER' ? info.payee.id : null,
              periodStart: dateOnly(dto.from),
              periodEnd: dateOnly(dto.to),
              currency,
              commissionBps: rate,
              rideCount: lines.length,
              grossMinor: lines.reduce((s, l) => s + l.rideAmountMinor, 0),
              commissionMinor: lines.reduce((s, l) => s + l.commissionMinor, 0),
              payoutMinor: lines.reduce((s, l) => s + l.payoutMinor, 0),
              createdById: actor.id,
              lines: { createMany: { data: lines } },
            },
          });
          await this.audit.log(
            {
              actorId: actor.id,
              action: 'payout.statement.create',
              entityType: 'payout_statement',
              entityId: statement.id,
              after: { reference: statement.reference, payeeType: statement.payeeType, payeeId: info.payee.id, rides: lines.length, payoutMinor: statement.payoutMinor, currency },
              requestId,
            },
            tx,
          );
          ids.push(statement.id);
        }
        return tx.payoutStatement.findMany({ where: { id: { in: ids } }, include: statementInclude, orderBy: { createdAt: 'asc' } });
      });
      return created.map(toStatementDto);
    } catch (error) {
      rethrowUnique(error, 'ALREADY_SETTLED', 'Some rides were just put on another statement. Refresh and try again.');
    }
  }

  async list(q: StatementQueryDto): Promise<StatementPageDto> {
    const where: Prisma.PayoutStatementWhereInput = { status: q.status, driverId: q.driverId, partnerId: q.partnerId };
    const [rows, total] = await this.prisma.db.$transaction([
      this.prisma.db.payoutStatement.findMany({ where, include: statementInclude, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.db.payoutStatement.count({ where }),
    ]);
    return { items: rows.map(toStatementDto), total, page: q.page, pageSize: q.pageSize };
  }

  async detail(id: string): Promise<StatementDetailDto> {
    const s = await this.prisma.db.payoutStatement.findUnique({
      where: { id },
      include: {
        driver: { include: { user: { select: { name: true } } } },
        partner: { select: { name: true, bankAccount: true } },
        lines: {
          orderBy: { completedAt: 'asc' },
          include: {
            booking: {
              select: {
                reference: true,
                pickupAt: true,
                pickupAddress: true,
                dropoffAddress: true,
                assignment: { select: { driver: { select: { user: { select: { name: true } } } } } },
              },
            },
          },
        },
      },
    });
    if (!s) throw new NotFoundException({ code: 'STATEMENT_NOT_FOUND', message: 'Statement not found.' });
    return {
      ...toStatementDto(s),
      bankAccount: s.payeeType === PayeeType.PARTNER ? (s.partner?.bankAccount ?? null) : (s.driver?.bankAccount ?? null),
      lines: s.lines.map((l) => ({
        bookingId: l.bookingId,
        reference: l.booking.reference,
        pickupAt: l.booking.pickupAt.toISOString(),
        completedAt: l.completedAt.toISOString(),
        pickupAddress: l.booking.pickupAddress,
        dropoffAddress: l.booking.dropoffAddress,
        driverName: l.booking.assignment?.driver.user.name ?? '',
        rideAmountMinor: l.rideAmountMinor,
        commissionMinor: l.commissionMinor,
        payoutMinor: l.payoutMinor,
      })),
    };
  }

  async markPaid(actor: AuthUser, id: string, dto: MarkPaidDto, requestId: string): Promise<StatementDetailDto> {
    await this.prisma.db.$transaction(async (tx) => {
      const s = await tx.payoutStatement.findUnique({ where: { id } });
      if (!s) throw new NotFoundException({ code: 'STATEMENT_NOT_FOUND', message: 'Statement not found.' });
      if (s.status !== StatementStatus.DRAFT) throw new ConflictException({ code: 'STATEMENT_NOT_DRAFT', message: 'This statement is already paid.' });
      const paidAt = dto.paidOn ? new Date(copenhagenMidnight(dto.paidOn).getTime() + 12 * 3_600_000) : new Date();
      await tx.payoutStatement.update({ where: { id }, data: { status: StatementStatus.PAID, paidAt, paymentReference: dto.paymentReference ?? null } });
      await this.audit.log(
        {
          actorId: actor.id,
          action: 'payout.statement.paid',
          entityType: 'payout_statement',
          entityId: id,
          before: { status: s.status },
          after: { status: StatementStatus.PAID, paidAt: paidAt.toISOString(), paymentReference: dto.paymentReference ?? null, payoutMinor: s.payoutMinor, currency: s.currency },
          requestId,
        },
        tx,
      );
    });
    return this.detail(id);
  }

  /** Removes a DRAFT statement; its rides become unsettled again. A paid statement is never deleted. */
  async deleteDraft(actor: AuthUser, id: string, requestId: string): Promise<void> {
    await this.prisma.db.$transaction(async (tx) => {
      const s = await tx.payoutStatement.findUnique({ where: { id } });
      if (!s) throw new NotFoundException({ code: 'STATEMENT_NOT_FOUND', message: 'Statement not found.' });
      if (s.status !== StatementStatus.DRAFT) throw new ConflictException({ code: 'STATEMENT_NOT_DRAFT', message: 'A paid statement cannot be deleted.' });
      await tx.payoutStatement.delete({ where: { id } });
      await this.audit.log(
        { actorId: actor.id, action: 'payout.statement.delete', entityType: 'payout_statement', entityId: id, before: { reference: s.reference, rideCount: s.rideCount, payoutMinor: s.payoutMinor }, requestId },
        tx,
      );
    });
  }

  /** Completed rides of one driver (whoever is paid) or one partner company in a period, with totals per currency. */
  async earnings(filter: { driverId: string } | { partnerId: string }, q: EarningsQueryDto): Promise<EarningsDto> {
    const where: Prisma.BookingWhereInput =
      'driverId' in filter ? { assignment: { is: { driverId: filter.driverId } } } : { assignment: { is: { partnerId: filter.partnerId } } };
    const rows = await this.completedRides(q.from, q.to, where);
    const totals = new Map<Currency, EarningTotalDto>();
    const rides: EarningRideDto[] = rows.map((r) => {
      const line = r.payoutLine;
      const info = payeeInfo(r);
      const rate = info ? info.commissionBps : null;
      const split = line
        ? { commissionMinor: line.commissionMinor, payoutMinor: line.payoutMinor }
        : rate !== null
          ? splitRide(r.priceMinor, rate)
          : null;
      const t = totals.get(r.currency) ?? { currency: r.currency, rideCount: 0, grossMinor: 0, commissionMinor: 0, payoutMinor: 0, paidMinor: 0 };
      t.rideCount += 1;
      t.grossMinor += r.priceMinor;
      if (split) {
        t.commissionMinor += split.commissionMinor;
        t.payoutMinor += split.payoutMinor;
        if (line?.statement.status === StatementStatus.PAID) t.paidMinor += split.payoutMinor;
      }
      totals.set(r.currency, t);
      return {
        bookingId: r.id,
        reference: r.reference,
        pickupAt: r.pickupAt.toISOString(),
        completedAt: (r.completedAt ?? r.updatedAt).toISOString(),
        pickupAddress: r.pickupAddress,
        dropoffAddress: r.dropoffAddress,
        driverName: r.assignment?.driver.user.name ?? '',
        currency: r.currency,
        rideAmountMinor: r.priceMinor,
        commissionMinor: split?.commissionMinor ?? null,
        payoutMinor: split?.payoutMinor ?? null,
        statementReference: line?.statement.reference ?? null,
        statementStatus: line?.statement.status ?? null,
      };
    });
    return { totals: [...totals.values()], rides };
  }
}

@ApiTags('payouts')
@ApiBearerAuth()
@Controller('payouts')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  /** Unsettled completed rides per driver/partner in a period, priced with the current commission. */
  @Get('preview')
  @RequirePermission('payouts.read')
  @ApiOkResponse({ type: [PayeePreviewDto] })
  preview(@Query() q: PayoutPreviewQueryDto): Promise<PayeePreviewDto[]> {
    return this.payouts.preview(q);
  }

  @Post('statements')
  @RequirePermission('payouts.write')
  @ApiCreatedResponse({ type: [StatementDto] })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStatementsDto, @RequestId() requestId: string): Promise<StatementDto[]> {
    return this.payouts.createStatements(user, dto, requestId);
  }

  @Get('statements')
  @RequirePermission('payouts.read')
  @ApiOkResponse({ type: StatementPageDto })
  list(@Query() q: StatementQueryDto): Promise<StatementPageDto> {
    return this.payouts.list(q);
  }

  @Get('statements/:id')
  @RequirePermission('payouts.read')
  @ApiOkResponse({ type: StatementDetailDto })
  detail(@Param('id', ParseUUIDPipe) id: string): Promise<StatementDetailDto> {
    return this.payouts.detail(id);
  }

  @Post('statements/:id/paid')
  @HttpCode(200)
  @RequirePermission('payouts.write')
  @ApiOkResponse({ type: StatementDetailDto })
  markPaid(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkPaidDto,
    @RequestId() requestId: string,
  ): Promise<StatementDetailDto> {
    return this.payouts.markPaid(user, id, dto, requestId);
  }

  @Delete('statements/:id')
  @HttpCode(204)
  @RequirePermission('payouts.write')
  @ApiNoContentResponse()
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @RequestId() requestId: string): Promise<void> {
    return this.payouts.deleteDraft(user, id, requestId);
  }

  @Get('drivers/:id/earnings')
  @RequirePermission('payouts.read')
  @ApiOkResponse({ type: EarningsDto })
  driverEarnings(@Param('id', ParseUUIDPipe) id: string, @Query() q: EarningsQueryDto): Promise<EarningsDto> {
    return this.payouts.earnings({ driverId: id }, q);
  }

  @Get('partners/:id/earnings')
  @RequirePermission('payouts.read')
  @ApiOkResponse({ type: EarningsDto })
  partnerEarnings(@Param('id', ParseUUIDPipe) id: string, @Query() q: EarningsQueryDto): Promise<EarningsDto> {
    return this.payouts.earnings({ partnerId: id }, q);
  }
}
