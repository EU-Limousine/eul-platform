import { TURNSTILE_TEST_SECRET, validateEnv } from './env';

const base = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://x',
  REDIS_URL: 'redis://x',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  CORS_ORIGINS: 'https://eulimousine.com',
  GOOGLE_MAPS_SERVER_KEY: 'key',
  FAKE_PAYMENT_SECRET: 'a-real-generated-secret',
};

describe('validateEnv: production refuses test-only settings (audit H1/I2)', () => {
  it('staging may run pre-launch with the fake provider and the test bot check', () => {
    const env = validateEnv({
      ...base,
      DEPLOY_ENV: 'staging',
      PRELAUNCH_MODE: 'true',
      PAYMENT_PROVIDER: 'fake',
      TURNSTILE_SECRET: TURNSTILE_TEST_SECRET,
    });
    expect(env.DEPLOY_ENV).toBe('staging');
  });

  it('production refuses PRELAUNCH_MODE', () => {
    expect(() =>
      validateEnv({ ...base, DEPLOY_ENV: 'production', PRELAUNCH_MODE: 'true', PAYMENT_PROVIDER: 'stripe', TURNSTILE_SECRET: 'real' }),
    ).toThrow(/PRELAUNCH_MODE/);
  });

  it('production refuses the fake payment provider', () => {
    expect(() => validateEnv({ ...base, DEPLOY_ENV: 'production', PAYMENT_PROVIDER: 'fake', TURNSTILE_SECRET: 'real' })).toThrow(/Fake/);
  });

  it("production refuses Turnstile's test secret", () => {
    expect(() =>
      validateEnv({ ...base, DEPLOY_ENV: 'production', PAYMENT_PROVIDER: 'stripe', TURNSTILE_SECRET: TURNSTILE_TEST_SECRET }),
    ).toThrow(/TURNSTILE_SECRET/);
  });

  it('rejects an unknown DEPLOY_ENV', () => {
    expect(() => validateEnv({ ...base, DEPLOY_ENV: 'prod', TURNSTILE_SECRET: 'real' })).toThrow(/DEPLOY_ENV/);
  });
});
