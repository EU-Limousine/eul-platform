import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { AssignmentMethod, BookingStatus, OfferStatus, type Booking, type Prisma } from '@eul/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/decorators';
import { copenhagenDate, dateOnly } from '../common/time';
import { DispatchQueue } from '../dispatch/dispatch';
import { EmailQueue } from '../notifications/email-queue';
import { renderBookingConfirmed } from '../notifications/templates/booking-confirmed';
import { PrismaService } from '../prisma/prisma.service';
import { ASSIGNABLE_STATUSES, assertTransition } from './booking-rules';
import type { AssignDriverDto, DriverCandidateDto } from './dto/bookings.dto';

const NOT_AVAILABLE = { code: 'RIDE_NOT_AVAILABLE', message: 'This ride is no longer available.' };
const FINISHED: BookingStatus[] = [BookingStatus.CANCELLED, BookingStatus.COMPLETED];

function fieldError(field: string, message: string): never {
  throw new UnprocessableEntityException({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fieldErrors: { [field]: [message] } });
}

/**
 * The ONLY way a driver gets a booking (§4.2): one locked transaction.
 * Manual assignment and a driver's acceptance both go through assignLocked(). Never assign anywhere else.
 */
@Injectable()
export class AssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly emails: EmailQueue,
    private readonly dispatch: DispatchQueue,
  ) {}

  async assignManually(actor: AuthUser, bookingId: string, dto: AssignDriverDto, requestId: string): Promise<void> {
    const driver = await this.prisma.db.driver.findUnique({
      where: { id: dto.driverId },
      include: { user: true },
    });
    if (!driver || !driver.isActive || !driver.user.isActive) fieldError('driverId', 'Driver is not active.');

    const vehicleId = dto.vehicleId ?? driver.vehicleId;
    if (!vehicleId) fieldError('vehicleId', 'This driver has no vehicle. Choose a vehicle.');
    const vehicle = await this.prisma.db.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle?.isActive) fieldError('vehicleId', 'Vehicle does not exist or is not active.');

    const result = await this.prisma.db.$transaction((tx) =>
      this.assignLocked(tx, { bookingId, driver, vehicleId, method: AssignmentMethod.MANUAL, actorId: actor.id, reason: 'Assigned manually', requestId }),
    );
    await this.afterAssign(result.booking, driver, vehicle, result.closedOfferIds);
  }

  /**
   * A driver accepts an offer in the driver app (§4.2 step 5): first acceptance wins.
   * 404 if the offer is not this driver's; 409 RIDE_NOT_AVAILABLE if the ride was taken, cancelled or the offer ran out.
   */
  async acceptOffer(actor: AuthUser, offerId: string, requestId: string): Promise<{ bookingId: string }> {
    const driver = await this.prisma.db.driver.findUnique({ where: { userId: actor.id }, include: { user: true, vehicle: true } });
    const offer = driver ? await this.prisma.db.bookingDriverNotification.findFirst({ where: { id: offerId, driverId: driver.id } }) : null;
    if (!driver || !offer) throw new NotFoundException({ code: 'OFFER_NOT_FOUND', message: 'Offer not found.' });
    const vehicle = driver.vehicle;
    if (!driver.isActive || !vehicle?.isActive) {
      throw new ConflictException({ code: 'NO_ACTIVE_VEHICLE', message: 'You have no active vehicle. Contact the dispatcher.' });
    }

    const result = await this.prisma.db.$transaction(async (tx) => {
      const r = await this.assignLocked(tx, {
        bookingId: offer.bookingId,
        driver,
        vehicleId: vehicle.id,
        method: AssignmentMethod.ACCEPTED,
        actorId: actor.id,
        reason: 'Accepted by driver',
        requestId,
        acceptedOfferId: offer.id,
      });
      await this.audit.log(
        { actorId: actor.id, action: 'dispatch.offer.accepted', entityType: 'offer', entityId: offer.id, after: { bookingId: offer.bookingId }, requestId },
        tx,
      );
      return r;
    });
    await this.afterAssign(result.booking, driver, vehicle, [...result.closedOfferIds, offer.id]);
    return { bookingId: offer.bookingId };
  }

  /** The one locked assignment (§4.2): lock the booking row, check, assign, close the other offers. */
  private async assignLocked(
    tx: Prisma.TransactionClient,
    a: {
      bookingId: string;
      driver: { id: string; partnerId: string | null };
      vehicleId: string;
      method: AssignmentMethod;
      actorId: string;
      reason: string;
      requestId: string;
      acceptedOfferId?: string;
    },
  ) {
    // Lock the booking row: a second assignment (or a driver accepting) waits here, then sees ASSIGNED.
    const locked = await tx.$queryRaw<{ status: BookingStatus }[]>`
      SELECT status::text AS status FROM bookings WHERE id = ${a.bookingId}::uuid FOR UPDATE`;
    const current = locked[0];
    if (!current) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    if (!ASSIGNABLE_STATUSES.includes(current.status)) throw new ConflictException(NOT_AVAILABLE);
    assertTransition(current.status, BookingStatus.ASSIGNED);

    if (a.acceptedOfferId) {
      // The offer must still be open and in time; the booking lock makes this check race-free.
      const taken = await tx.bookingDriverNotification.updateMany({
        where: { id: a.acceptedOfferId, status: { in: [OfferStatus.SENT, OfferStatus.VIEWED] }, expiresAt: { gt: new Date() } },
        data: { status: OfferStatus.ACCEPTED, respondedAt: new Date() },
      });
      if (taken.count === 0) throw new ConflictException(NOT_AVAILABLE);
    }

    await tx.bookingAssignment.create({
      data: {
        bookingId: a.bookingId,
        driverId: a.driver.id,
        vehicleId: a.vehicleId,
        // Snapshot: who is paid for this ride does not change if the driver later moves partner (partners-and-payouts.md)
        partnerId: a.driver.partnerId,
        method: a.method,
        assignedById: a.actorId,
      },
    });
    const booking = await tx.booking.update({
      where: { id: a.bookingId },
      data: { status: BookingStatus.ASSIGNED },
      include: { customer: true },
    });
    await tx.bookingStatusHistory.create({
      data: { bookingId: a.bookingId, fromStatus: current.status, toStatus: BookingStatus.ASSIGNED, actorId: a.actorId, reason: a.reason },
    });
    // Any other open offers (regular or spare round) close automatically.
    const open = await tx.bookingDriverNotification.findMany({
      where: { bookingId: a.bookingId, status: { in: [OfferStatus.SENT, OfferStatus.VIEWED] } },
      select: { id: true },
    });
    await tx.bookingDriverNotification.updateMany({ where: { id: { in: open.map((o) => o.id) } }, data: { status: OfferStatus.CLOSED } });
    await this.audit.log(
      {
        actorId: a.actorId,
        action: 'booking.assign',
        entityType: 'booking',
        entityId: a.bookingId,
        before: { status: current.status },
        after: { status: BookingStatus.ASSIGNED, driverId: a.driver.id, vehicleId: a.vehicleId, method: a.method, offersClosed: open.length },
        requestId: a.requestId,
      },
      tx,
    );
    return { booking, closedOfferIds: open.map((o) => o.id) };
  }

  /** After commit: customer confirmation with chauffeur details (§4.2 step 10); drop expiry jobs. */
  private async afterAssign(
    booking: Booking & { customer: { email: string; name: string } },
    driver: { user: { name: string }; workPhone: string },
    vehicle: { make: string; model: string; plate: string },
    offerIds: string[],
  ): Promise<void> {
    const mail = renderBookingConfirmed({
      language: booking.language,
      customerName: booking.contactName ?? booking.customer.name,
      reference: booking.reference,
      pickupAt: booking.pickupAt,
      pickupAddress: booking.pickupAddress,
      dropoffAddress: booking.dropoffAddress,
      driver: { name: driver.user.name, phone: driver.workPhone },
      vehicle: { make: vehicle.make, model: vehicle.model, plate: vehicle.plate },
    });
    await this.emails.add(
      { to: booking.customer.email, ...mail, template: 'booking-confirmed', bookingId: booking.id },
      `booking-confirmed-${booking.id}`,
    );
    await this.dispatch.dropExpiries(offerIds).catch(() => undefined);
  }

  /** Drivers a dispatcher can pick, spare drivers for the booking's date first (§4.9). */
  async candidates(bookingId: string): Promise<DriverCandidateDto[]> {
    const booking = await this.prisma.db.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });

    const localDate = copenhagenDate(booking.pickupAt);
    const drivers = await this.prisma.db.driver.findMany({
      where: { isActive: true, user: { isActive: true } },
      include: {
        user: { select: { name: true } },
        vehicle: { include: { category: true } },
        spareDays: { where: { date: dateOnly(localDate) } },
      },
    });

    // Other active trips per driver on the same Copenhagen date (window wide enough for any time zone offset).
    const dayTrips = await this.prisma.db.bookingAssignment.findMany({
      where: {
        driverId: { in: drivers.map((d) => d.id) },
        bookingId: { not: bookingId },
        booking: {
          status: { notIn: FINISHED },
          pickupAt: {
            gte: new Date(booking.pickupAt.getTime() - 26 * 3_600_000),
            lte: new Date(booking.pickupAt.getTime() + 26 * 3_600_000),
          },
        },
      },
      select: { driverId: true, booking: { select: { pickupAt: true } } },
    });
    const tripsSameDay = (driverId: string) =>
      dayTrips.filter((t) => t.driverId === driverId && copenhagenDate(t.booking.pickupAt) === localDate).length;

    const rows = drivers.map((d) => {
      const spare = d.spareDays[0];
      const vehicle = d.vehicle?.isActive ? d.vehicle : null;
      return {
        spareOrder: spare?.sortOrder ?? Number.MAX_SAFE_INTEGER,
        dto: {
          driverId: d.id,
          name: d.user.name,
          workPhone: d.workPhone,
          isAvailable: d.isAvailable,
          isSpare: !!spare,
          vehicle: vehicle ? { id: vehicle.id, make: vehicle.make, model: vehicle.model, plate: vehicle.plate } : null,
          vehicleCategoryName: vehicle?.category.name ?? null,
          categoryMatches: vehicle?.categoryId === booking.categoryId,
          fitsPassengers: (vehicle?.category.maxPassengers ?? 0) >= booking.passengers,
          tripsSameDay: tripsSameDay(d.id),
        } satisfies DriverCandidateDto,
      };
    });

    const rank = (b: boolean) => (b ? 0 : 1);
    rows.sort(
      (a, b) =>
        rank(a.dto.isSpare) - rank(b.dto.isSpare) ||
        a.spareOrder - b.spareOrder ||
        rank(a.dto.categoryMatches) - rank(b.dto.categoryMatches) ||
        rank(a.dto.fitsPassengers) - rank(b.dto.fitsPassengers) ||
        a.dto.tripsSameDay - b.dto.tripsSameDay ||
        a.dto.name.localeCompare(b.dto.name),
    );
    return rows.map((r) => r.dto);
  }
}
