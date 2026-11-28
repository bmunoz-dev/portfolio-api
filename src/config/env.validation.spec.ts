import { validateEnv } from './env.validation.js';

const base = {
  DATABASE_URL: 'postgres://x',
  CORS_ORIGIN: 'http://localhost:3000',
  RESEND_API_KEY: 'k',
  CONTACT_TO_EMAIL: 'to@example.com',
  CONTACT_FROM_EMAIL: 'from@example.com',
  GITHUB_USERNAME: 'u',
  GITHUB_TOKEN: 't',
};

describe('validateEnv', () => {
  it('applies PORT default 3001', () => {
    expect(validateEnv(base).PORT).toBe(3001);
  });

  it('coerces PORT from a string', () => {
    expect(validateEnv({ ...base, PORT: '4000' }).PORT).toBe(4000);
  });

  it('throws when DATABASE_URL is missing', () => {
    const { DATABASE_URL: _omitted, ...rest } = base;
    expect(() => validateEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-email CONTACT_TO_EMAIL', () => {
    expect(() => validateEnv({ ...base, CONTACT_TO_EMAIL: 'nope' })).toThrow(
      /CONTACT_TO_EMAIL/,
    );
  });
});
