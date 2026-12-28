import { PUBLIC_EMAIL_PATTERN } from './public-email-pattern';

describe('PUBLIC_EMAIL_PATTERN (audit D2: no mailto parameter smuggling)', () => {
  it.each(['anna@example.com', 'first.last+tag@sub.example.dk'])('accepts %s', (email) => {
    expect(PUBLIC_EMAIL_PATTERN.test(email)).toBe(true);
  });
  it.each(['x?bcc=attacker%40evil.com&body=hi@gmail.com', 'a&b@example.com', 'a=b@example.com', 'a#b@example.com', 'a b@example.com'])(
    'refuses %s',
    (email) => {
      expect(PUBLIC_EMAIL_PATTERN.test(email)).toBe(false);
    },
  );
});
