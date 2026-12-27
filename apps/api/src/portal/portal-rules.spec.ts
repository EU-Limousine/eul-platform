import { hashToken, newLinkToken, passwordProblem, portalLink, portalStatus } from './portal-rules';

describe('passwordProblem', () => {
  const email = 'front.desk@hotel.example';

  it('accepts a long, varied password', () => {
    expect(passwordProblem('Copenhagen-Harbour-2027', email)).toBeNull();
  });

  it('refuses short, padded, repetitive or email-based passwords', () => {
    expect(passwordProblem('short-pass', email)).toMatch(/at least 12/);
    expect(passwordProblem(' padded-password ', email)).toMatch(/space/);
    expect(passwordProblem('aaaaaaaaaaaaaaa', email)).toMatch(/repetitive/);
    expect(passwordProblem('my-front.desk-2027', email)).toMatch(/email/);
    expect(passwordProblem('x'.repeat(201), email)).toMatch(/at most 200/);
  });
});

describe('link tokens', () => {
  it('stores only a hash, and each token is different', () => {
    const a = newLinkToken();
    const b = newLinkToken();
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashToken(a.token));
    expect(a.hash).not.toContain(a.token);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('puts the token in the #fragment of a link in the right language', () => {
    expect(portalLink('https://eulimousine.com/', 'da', 'invite', 'abc')).toBe('https://eulimousine.com/da/portal/set-password#invite=abc');
    expect(portalLink('http://localhost:3000', 'xx', 'reset', 'abc')).toBe('http://localhost:3000/en/portal/set-password#reset=abc');
  });
});

describe('portalStatus', () => {
  const none = { portalInvitedAt: null, portalActivatedAt: null, portalDisabledAt: null };
  const d = new Date();
  it('follows invite → active → disabled', () => {
    expect(portalStatus(none)).toBe('NOT_INVITED');
    expect(portalStatus({ ...none, portalInvitedAt: d })).toBe('INVITED');
    expect(portalStatus({ ...none, portalInvitedAt: d, portalActivatedAt: d })).toBe('ACTIVE');
    expect(portalStatus({ portalInvitedAt: d, portalActivatedAt: d, portalDisabledAt: d })).toBe('DISABLED');
  });
});
