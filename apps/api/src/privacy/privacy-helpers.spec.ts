import { ERASED, erasedEmail, scrubJson } from '@eul/db';

describe('GDPR helpers', () => {
  it('scrubs every string that contains the erased value, at any depth, case-insensitive', () => {
    const before = { email: 'Anna@Example.com', note: 'call anna@example.com', roles: ['DRIVER'], nested: { list: ['x', 'ANNA@EXAMPLE.COM'] }, n: 3 };
    expect(scrubJson(before, ['anna@example.com'])).toEqual({
      email: ERASED,
      note: ERASED,
      roles: ['DRIVER'],
      nested: { list: ['x', ERASED] },
      n: 3,
    });
  });

  it('leaves values without a match untouched', () => {
    expect(scrubJson({ status: 'ASSIGNED', driverIds: ['a'] }, ['anna@example.com'])).toEqual({ status: 'ASSIGNED', driverIds: ['a'] });
  });

  it('gives each erased customer a unique address that can never receive mail', () => {
    expect(erasedEmail('3f2c')).toBe('erased-3f2c@erased.invalid');
  });
});
