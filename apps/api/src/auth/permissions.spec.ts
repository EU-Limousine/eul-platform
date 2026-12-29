import { StaffRole } from '@eul/db';
import { canUseApp, permissionsFor, ROLE_PERMISSIONS } from './permissions';

describe('permissionsFor', () => {
  it('merges permissions of several roles (union)', () => {
    const perms = permissionsFor([StaffRole.DRIVER, StaffRole.DISPATCHER]);
    expect(perms).toContain('offers.respond');
    expect(perms).toContain('dispatch.assign');
  });

  it('gives DEVELOPER no money, people or live-operation permissions', () => {
    const dev = ROLE_PERMISSIONS.DEVELOPER;
    for (const p of [
      'bookings.write',
      'bookings.cancel',
      'dispatch.assign',
      'dispatch.spares.write',
      'pricing.write',
      'payments.refund',
      'users.write',
      'roles.assign',
      'data.export',
      'enquiries.read',
      'enquiries.write',
      'companies.read',
      'companies.write',
    ] as const) {
      expect(dev).not.toContain(p);
    }
    expect(dev).toContain('system.write');
  });

  it('keeps driver-only permissions away from SUPER_ADMIN', () => {
    expect(ROLE_PERMISSIONS.SUPER_ADMIN).not.toContain('offers.respond');
    expect(ROLE_PERMISSIONS.SUPER_ADMIN).toContain('roles.assign');
  });

  it('does not let DISPATCHER refund or change pricing', () => {
    const perms = permissionsFor([StaffRole.DISPATCHER]);
    expect(perms).not.toContain('payments.refund');
    expect(perms).not.toContain('pricing.write');
  });
});

describe('enquiries (website messages: personal data)', () => {
  it('lets ADMIN and DISPATCHER read and handle them', () => {
    for (const role of [StaffRole.ADMIN, StaffRole.DISPATCHER, StaffRole.SUPER_ADMIN]) {
      expect(ROLE_PERMISSIONS[role]).toEqual(expect.arrayContaining(['enquiries.read', 'enquiries.write']));
    }
  });

  it('keeps them away from DRIVER', () => {
    expect(ROLE_PERMISSIONS.DRIVER).not.toContain('enquiries.read');
  });
});

describe('business clients (discounts and payment terms)', () => {
  it('lets DISPATCHER see accounts and book on them, but not change their terms', () => {
    const perms = permissionsFor([StaffRole.DISPATCHER]);
    expect(perms).toContain('companies.read');
    expect(perms).not.toContain('companies.write');
  });

  it('lets ADMIN and SUPER_ADMIN edit accounts', () => {
    for (const role of [StaffRole.ADMIN, StaffRole.SUPER_ADMIN]) {
      expect(ROLE_PERMISSIONS[role]).toEqual(expect.arrayContaining(['companies.read', 'companies.write']));
    }
  });
});

describe('canUseApp', () => {
  it('driver app needs DRIVER', () => {
    expect(canUseApp([StaffRole.DRIVER], 'driver')).toBe(true);
    expect(canUseApp([StaffRole.DISPATCHER], 'driver')).toBe(false);
  });

  it('dashboard needs a staff role other than DRIVER', () => {
    expect(canUseApp([StaffRole.DRIVER], 'dashboard')).toBe(false);
    expect(canUseApp([StaffRole.DRIVER, StaffRole.DISPATCHER], 'dashboard')).toBe(true);
  });

  it('keeps partner money and payouts with ADMIN and SUPER_ADMIN, not DISPATCHER or DEVELOPER', () => {
    for (const role of [StaffRole.ADMIN, StaffRole.SUPER_ADMIN]) {
      expect(ROLE_PERMISSIONS[role]).toEqual(expect.arrayContaining(['partners.read', 'partners.write', 'payouts.read', 'payouts.write']));
    }
    for (const role of [StaffRole.DISPATCHER, StaffRole.DEVELOPER]) {
      expect(ROLE_PERMISSIONS[role]).not.toContain('payouts.write');
      expect(ROLE_PERMISSIONS[role]).not.toContain('partners.write');
    }
  });
});
