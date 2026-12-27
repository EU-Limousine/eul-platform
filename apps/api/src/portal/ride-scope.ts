import type { Prisma } from '@eul/db';
import type { PortalUser } from './portal-auth.guard';

/**
 * Rides the signed-in person may see in the portal: company admins all of the company's, bookers
 * only their own. Plain function with type-only imports, so the unit test runs without Nest.
 */
export function rideScope(user: PortalUser): Prisma.BookingWhereInput {
  return user.role === 'CORPORATE_ADMIN' ? { companyId: user.companyId } : { companyId: user.companyId, customerId: user.id };
}
