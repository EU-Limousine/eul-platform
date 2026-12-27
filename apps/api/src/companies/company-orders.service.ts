import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { BookingStatus, type Company, type Prisma } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/decorators';
import { bookingTypeFor, newBookingReference } from '../bookings/booking-rules';
import { EmailQueue } from '../notifications/email-queue';
import { renderOrderReceived } from '../notifications/templates/order-received';
import { calculatePrice } from '../pricing/price-calculator';
import { PrismaService } from '../prisma/prisma.service';
import { RouteService, type RouteResult } from '../quotes/route.service';
import { applyDiscount, newOrderReference } from './company-pricing';
import type { CompanyOrderCreatedDto, CompanyOrderRideDto, CreateCompanyOrderDto } from './dto/companies.dto';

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
  ) {}

  async create(actor: AuthUser, companyId: string, dto: CreateCompanyOrderDto, requestId: string): Promise<CompanyOrderCreatedDto> {
    const company = await this.prisma.db.company.findUnique({ where: { id: companyId } });
    if (!company) throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Business client not found.' });
    if (!company.isActive) {
      throw new UnprocessableEntityException({ code: 'COMPANY_INACTIVE', message: 'This business client is switched off. Switch it on to book.' });
    }

    const priced: PricedRide[] = [];
    for (const [i, ride] of dto.rides.entries()) priced.push(await this.price(company, ride, i));

    const created = await this.save(actor, company, dto, priced, requestId);

    if (dto.sendEmail !== false) {
      const mail = renderOrderReceived({
        language: dto.language ?? 'en',
        bookerName: dto.bookerName,
        companyName: company.name,
        orderReference: created.orderReference,
        costCentre: dto.costCentre ?? null,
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
        { to: dto.bookerEmail.toLowerCase(), ...mail, template: 'order-received', bookingId: created.bookings[0]!.id },
        `order-received-${created.orderReference}`,
      );
    }
    // TODO(phase 1C): queue the dispatch job per booking (same as online bookings).
    return created;
  }

  /** Checks one ride and works out its price. Nothing is written yet. */
  private async price(company: Company, ride: CompanyOrderRideDto, i: number): Promise<PricedRide> {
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
  private async save(
    actor: AuthUser,
    company: Company,
    dto: CreateCompanyOrderDto,
    priced: PricedRide[],
    requestId: string,
  ): Promise<CompanyOrderCreatedDto> {
    const settings = await this.prisma.db.dispatchSettings.findUnique({ where: { id: 1 } });
    const thresholdHours = settings?.sameDayThresholdHours ?? 4;
    const email = dto.bookerEmail.toLowerCase();
    const language = dto.language ?? 'en';

    for (let attempt = 0; attempt < 5; attempt++) {
      const orderReference = newOrderReference();
      if (await this.prisma.db.booking.findFirst({ where: { orderReference }, select: { id: true } })) continue;
      try {
        return await this.prisma.db.$transaction(async (tx) => {
          const existing = await tx.customer.findUnique({ where: { email } });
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
                data: { email, name: dto.bookerName, phone: dto.bookerPhone, preferredLanguage: language, companyId: company.id },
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
                contactName: dto.bookerName,
                contactPhone: dto.bookerPhone,
                language,
                priceMinor: p.priceMinor,
                currency: company.currency,
                priceBreakdown: p.breakdown,
                companyId: company.id,
                orderReference,
                onAccount: true,
                costCentre: dto.costCentre,
                bookedById: actor.id,
              },
            });
            await tx.bookingStatusHistory.create({
              data: { bookingId: booking.id, fromStatus: null, toStatus: BookingStatus.NEW, actorId: actor.id, reason: `On account: ${company.name}` },
            });
            await this.audit.log(
              {
                actorId: actor.id,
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
