import { rideScope } from './ride-scope';

describe('rideScope (who sees which rides in the portal)', () => {
  it('company admins see every ride of their company', () => {
    expect(rideScope({ id: 'u1', companyId: 'c1', role: 'CORPORATE_ADMIN' })).toEqual({ companyId: 'c1' });
  });

  it('bookers see only the rides they booked, and never another company’s', () => {
    expect(rideScope({ id: 'u2', companyId: 'c1', role: 'CORPORATE_USER' })).toEqual({ companyId: 'c1', customerId: 'u2' });
  });
});
