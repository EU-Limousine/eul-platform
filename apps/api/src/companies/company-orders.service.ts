import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { BookingStatus, type Company, type Prisma } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/decorators';
import { bookingTypeFor, newBookingReference } from '../bookings/booking-rules';
import { DispatchQueue } from '../dispatch/dispatch';
import { EmailQueue } from '../notifications/email-queue';
import { renderOrderReceived } from '../notifications/templates/order-received';
import { calculatePrice } from '../pricing/price-calculator';
import { PrismaService } from '../prisma/prisma.service';
import { RouteService, type RouteResult } from '../quotes/route.service';
import { applyDiscount, newOrderReference } from './company-pricing';
import type { PortalUser } from '../portal/portal-auth.guard';
import type {
  CompanyOrderCreatedDto,
  CompanyOrderRideDto,
  CreateCompanyOrderDto,
  PortalClassPriceDto,
  PortalOrderDto,
  PortalPriceRequestDto,
} from './dto/companies.dto';

/** One problem with the form → 422 with the field, e.g. "rides.1.manualPriceMinor" (the dashboard shows it there). */
function invalid(field: string, message: string): never {
  throw new UnprocessableEntityException({
    code: 'VALIDATION_FAILED',
    message: 'Some fields are invalid.',
    fieldErrors: { [field]: [message] },
  });
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

// Staff may book at short notice (the website's minimum notice does not apply), but never in the past.
const MIN_NOTICE_MS = 5 * 60_000;

/** Who places the order: a staff member in the dashboard, or a company's own person in the portal. */
interface OrderInput {
  company: Company;
  booker: { name: string; email: string; phone?: string; language: string; customerId?: string };
  costCentre?: string;
  sendEmail: boolean;
  rides: CompanyOrderRideDto[];
  /** Staff user id (dashboard) or null (portal; the label says who). */
  actor: { userId: string | null; label?: string };
  /** Portal bookings never take a typed price, and quote-only classes go through a quote request. */
  fromPortal: boolean;
}

interface PricedRide {
  ride: CompanyOrderRideDto;
  pickupAt: Date;
  category: { id: string; name: string };
  route: RouteResult;
  priceMinor: number;
  /** "manual" (agreed by phone) or "company-discount" (website price minus discount) */
  source: 'manual' | 'company-discount';
  breakdown: Prisma.InputJsonValue;
}

/**
 * Bookings on a business client's account, made by our team in the dashboard
 * ("1 Business / First Class + 2 Group Coach"). Each vehicle is its own booking for dispatch;
 * they share one order reference. Prices are calculated here only (§4.3):
 * website price minus the company discount, or the price agreed by phone for quote-only classes.
 */
@Injectable()
export class CompanyOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routes: RouteService,
    private readonly audit: AuditService,
    private readonly emails: EmailQueue,
    private readonly dispatch: DispatchQueue,
  ) {}

  /** Staff book for a business client (phone or email booking). */
  async create(actor: AuthUser, companyId: string, dto: CreateCompanyOrderDto, requestId: string): Promise<CompanyOrderCreatedDto> {
    const company = await this.activeCompany(companyId);
    return this.place(
      {
        company,
        booker: { name: dto.bookerName, email: dto.bookerEmail.toLowerCase(), phone: dto.bookerPhone, language: dto.language ?? 'en' },
        costCentre: dto.costCentre,
        sendEmail: dto.sendEmail !== false,
        rides: dto.rides,
        actor: { userId: actor.id },
        fromPortal: false,
      },
      requestId,
    );
  }

  /** A company's own person books in the portal: on account, website price minus the company discount. */
  async createFromPortal(user: PortalUser, dto: PortalOrderDto, requestId: string): Promise<CompanyOrderCreatedDto> {
    const company = await this.activeCompany(user.companyId);
    const customer = await this.prisma.db.customer.findFirst({ where: { id: user.id, companyId: company.id, portalDisabledAt: null, anonymisedAt: null } });
    if (!customer) throw new ForbiddenException({ code: 'PORTAL_NO_ACCESS', message: 'Your portal access has ended.' });
    return this.place(
      {
        company,
        booker: { name: customer.name, email: customer.email, phone: customer.phone ?? undefined, language: customer.preferredLanguage, customerId: customer.id },
        costCentre: dto.costCentre,
        sendEmail: true,
        rides: dto.rides,
        actor: { userId: null, label: `portal:${customer.id}` },
        fromPortal: true,
      },
      requestId,
    );
  }

  /** Prices of every class for one trip, as the company pays them (portal: "see prices"). Nothing is saved. */
  async prices(companyId: string, trip: PortalPriceRequestDto): Promise<PortalClassPriceDto[]> {
    const company = await this.activeCompany(companyId);
    const pickupAt = new Date(trip.pickupAt);
    if (pickupAt.getTime() < Date.now() + MIN_NOTICE_MS) invalid('pickupAt', 'Pickup time must be in the future.');
    if (trip.pickup.lat === trip.dropoff.lat && trip.pickup.lng === trip.dropoff.lng) invalid('dropoff', 'Pickup and drop-off are the same place.');
    const route = await this.routes.route(trip.pickup, trip.dropoff);
    const categories = await this.prisma.db.vehicleCategory.findMany({
      where: { isActive: true },
      include: { pricingRules: { where: { currency: company.currency, isActive: true }, take: 1 } },
      orderBy: { sortOrder: 'asc' },
    });
    return categories.map((c) => {
      const rule = c.pricingRules[0];
      const fits = trip.passengers <= c.maxPassengers;
      if (c.quoteOnly || !rule) {
        return { categoryId: c.id, name: c.name, maxPassengers: c.maxPassengers, fits, quoteOnly: true, priceMinor: null, listPriceMinor: null, currency: company.currency };
      }
      const list = calculatePrice(rule, route.distanceMeters, route.durationSeconds).totalMinor;
      return {
        categoryId: c.id,
        name: c.name,
        maxPassengers: c.maxPassengers,
        fits,
        quoteOnly: false,
        priceMinor: applyDiscount(list, company.discountBps).priceMinor,
        listPriceMinor: list,
        currency: company.currency,
      };
    });
  }

  private async activeCompany(companyId: string): Promise<Company> {
    const company = await this.prisma.db.company.findUnique({ where: { id: companyId } });
    if (!company) throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Business client not found.' });
    if (!company.isActive) {
      throw new UnprocessableEntityException({ code: 'COMPANY_INACTIVE', message: 'This business client is switched off. Switch it on to book.' });
    }
    return company;
  }

  private async place(input: OrderInput, requestId: string): Promise<CompanyOrderCreatedDto> {
    const { company } = input;
    const priced: PricedRide[] = [];
    for (const [i, ride] of input.rides.entries()) priced.push(await this.price(company, ride, i, input.fromPortal));

    const created = await this.save(input, priced, requestId);

    if (input.sendEmail) {
      const mail = renderOrderReceived({
        language: input.booker.language,
        bookerName: input.booker.name,
        companyName: company.name,
        orderReference: created.orderReference,
        costCentre: input.costCentre ?? null,
        currency: company.currency,
        rides: priced.map((p, i) => ({
          reference: created.bookings[i]!.reference,
          pickupAt: p.pickupAt,
          pickupAddress: p.ride.pickup.address,
          dropoffAddress: p.ride.dropoff.address,
          categoryName: p.category.name,
          passengers: p.ride.passengers,
          passengerName: p.ride.passengerName ?? null,
          amountMinor: p.priceMinor,
        })),
      });
      await this.emails.add(
        { to: input.booker.email, ...mail, template: 'order-received', bookingId: created.bookings[0]!.id },
        `order-received-${created.orderReference}`,
      );
    }
    // TODO(phase 1C): queue the dispatch job per booking (same as online bookings).
    return created;
  }

  /** Checks one ride and works out its price. Nothing is written yet. */
  private async price(company: Company, ride: CompanyOrderRideDto, i: number, fromPortal: boolean): Promise<PricedRide> {
    const field = (name: string) => `rides.${i}.${name}`;
    const pickupAt = new Date(ride.pickupAt);
    if (pickupAt.getTime() < Date.now() + MIN_NOTICE_MS) invalid(field('pickupAt'), 'Pickup time must be in the future.');
    if (ride.pickup.lat === ride.dropoff.lat && ride.pickup.lng === ride.dropoff.lng) {
      invalid(field('dropoff'), 'Pickup and drop-off are the same place.');
    }

    const category = await this.prisma.db.vehicleCategory.findUnique({
      where: { id: ride.categoryId },
      include: { pricingRules: { where: { currency: company.currency, isActive: true }, take: 1 } },
    });
    if (!category || !category.isActive) invalid(field('categoryId'), 'Choose an active vehicle class.');
    if (ride.passengers > category.maxPassengers) {
      invalid(field('passengers'), `${category.name} seats up to ${category.maxPassengers} passengers.`);
    }

    const route = await this.routes.route(ride.pickup, ride.dropoff);
    const base = { distanceMeters: route.distanceMeters, durationSeconds: route.durationSeconds, distanceSource: route.source };

    if (fromPortal && category.quoteOnly) invalid(field('categoryId'), `${category.name} is priced on request: send a quote request instead.`);
    if (fromPortal && ride.manualPriceMinor !== undefined) invalid(field('manualPriceMinor'), 'Prices are set by EU Limousine.');

    if (category.quoteOnly) {
      if (ride.manualPriceMinor === undefined) invalid(field('manualPriceMinor'), `Enter the price agreed for this ${category.name}.`);
      const breakdown = { ...base, source: 'manual', currency: company.currency, totalMinor: ride.manualPriceMinor };
      return { ride, pickupAt, category, route, priceMinor: ride.manualPriceMinor, source: 'manual', breakdown };
    }

    const rule = category.pricingRules[0];
    if (!rule) invalid(field('categoryId'), `${category.name} has no active price in ${company.currency}.`);
    const list = calculatePrice(rule, route.distanceMeters, route.durationSeconds);

    if (ride.manualPriceMinor !== undefined) {
      // Price agreed by phone replaces the calculated one (kept for reference, and audited).
      const breakdown = { ...list, ...base, source: 'manual', pricingRuleId: rule.id, listPriceMinor: list.totalMinor, totalMinor: ride.manualPriceMinor };
      return { ride, pickupAt, category, route, priceMinor: ride.manualPriceMinor, source: 'manual', breakdown };
    }

    const { priceMinor, discountMinor } = applyDiscount(list.totalMinor, company.discountBps);
    const breakdown = {
      ...list,
      ...base,
      source: 'company-discount',
      pricingRuleId: rule.id,
      listPriceMinor: list.totalMinor,
      discountBps: company.discountBps,
      discountMinor,
      totalMinor: priceMinor,
    };
    return { ride, pickupAt, category, route, priceMinor, source: 'company-discount', breakdown };
  }

  /** Booker, quotes, bookings, history and audit in ONE transaction: all vehicles or none. */
  private async save(input: OrderInput, priced: PricedRide[], requestId: string): Promise<CompanyOrderCreatedDto> {
    const { company, booker, actor } = input;
    const settings = await this.prisma.db.dispatchSettings.findUnique({ where: { id: 1 } });
    const thresholdHours = settings?.sameDayThresholdHours ?? 4;
    const { email, language } = booker;

    for (let attempt = 0; attempt < 5; attempt++) {
      const orderReference = newOrderReference();
      if (await this.prisma.db.booking.findFirst({ where: { orderReference }, select: { id: true } })) continue;
      try {
        const created = await this.prisma.db.$transaction(async (tx) => {
          const existing = booker.customerId
            ? await tx.customer.findUnique({ where: { id: booker.customerId } })
            : await tx.customer.findUnique({ where: { email } });
          if (existing?.companyId && existing.companyId !== company.id) {
            throw new ConflictException({
              code: 'BOOKER_OTHER_COMPANY',
              message: 'This email already books for another business client. Use a different email for the booker.',
            });
          }
          // Name and phone of an existing customer are never overwritten (audit M4); this order's are on the bookings.
          const customer = existing
            ? existing.companyId
              ? existing
              : await tx.customer.update({ where: { id: existing.id }, data: { companyId: company.id } })
            : await tx.customer.create({
                data: { email, name: booker.name, phone: booker.phone, preferredLanguage: language, companyId: company.id },
              });

          const now = new Date();
          const bookings: CompanyOrderCreatedDto['bookings'] = [];
          for (const p of priced) {
            const { ride } = p;
            const quote = await tx.quote.create({
              data: {
                categoryId: p.category.id,
                pickupAddress: ride.pickup.address,
                pickupLat: ride.pickup.lat,
                pickupLng: ride.pickup.lng,
                dropoffAddress: ride.dropoff.address,
                dropoffLat: ride.dropoff.lat,
                dropoffLng: ride.dropoff.lng,
                pickupAt: p.pickupAt,
                passengers: ride.passengers,
                distanceMeters: p.route.distanceMeters,
                durationSeconds: p.route.durationSeconds,
                amountMinor: p.priceMinor,
                currency: company.currency,
                breakdown: p.breakdown,
                expiresAt: now, // used at once: booked by staff
              },
            });
            const reference = newBookingReference();
            const booking = await tx.booking.create({
              data: {
                reference,
                status: BookingStatus.NEW,
                type: bookingTypeFor(p.pickupAt, now, thresholdHours),
                customerId: customer.id,
                quoteId: quote.id,
                categoryId: p.category.id,
                pickupAddress: ride.pickup.address,
                pickupLat: ride.pickup.lat,
                pickupLng: ride.pickup.lng,
                dropoffAddress: ride.dropoff.address,
                dropoffLat: ride.dropoff.lat,
                dropoffLng: ride.dropoff.lng,
                pickupAt: p.pickupAt,
                passengers: ride.passengers,
                passengerName: ride.passengerName,
                passengerPhone: ride.passengerPhone,
                flightNumber: ride.flightNumber,
                notes: ride.notes,
                contactName: booker.name,
                contactPhone: booker.phone,
                language,
                priceMinor: p.priceMinor,
                currency: company.currency,
                priceBreakdown: p.breakdown,
                companyId: company.id,
                orderReference,
                onAccount: true,
                costCentre: input.costCentre,
                bookedById: actor.userId,
              },
            });
            await tx.bookingStatusHistory.create({
              data: { bookingId: booking.id, fromStatus: null, toStatus: BookingStatus.NEW, actorId: actor.userId, reason: `On account: ${company.name}${input.fromPortal ? ' (booked in the portal)' : ''}` },
            });
            await this.audit.log(
              {
                actorId: actor.userId,
                actorLabel: actor.label,
                action: 'booking.create',
                entityType: 'booking',
                entityId: booking.id,
                after: {
                  reference,
                  orderReference,
                  companyId: company.id,
                  onAccount: true,
                  status: booking.status,
                  type: booking.type,
                  priceMinor: booking.priceMinor,
                  currency: booking.currency,
                  priceSource: p.source,
                },
                requestId,
              },
              tx,
            );
            bookings.push({
              id: booking.id,
              reference,
              categoryName: p.category.name,
              pickupAt: p.pickupAt.toISOString(),
              priceMinor: p.priceMinor,
              currency: company.currency,
            });
          }
          return {
            orderReference,
            bookings,
            totalMinor: bookings.reduce((sum, b) => sum + b.priceMinor, 0),
            currency: company.currency,
          };
        });
        // After commit: automatic dispatch starts when each ride's window opens (docs/dispatch.md).
        for (const b of created.bookings) {
          await this.dispatch.open(b.id, new Date(b.pickupAt), settings?.leadTimeMinutes ?? 1440).catch(() => undefined);
        }
        return created;
      } catch (error) {
        // Only a booking-reference clash is retried (new references); anything else goes to the caller.
        const meta = JSON.stringify((error as { meta?: unknown }).meta ?? {});
        if (isUniqueViolation(error) && meta.includes('reference')) continue;
        throw error;
      }
    }
    throw new Error('Could not generate unique booking references');
  }
}
