import { validateEnv } from './env.validation.js';

const base = {
  DATABASE_URL: 'postgres://x',
  CORS_ORIGIN: 'http://localhost:3000',
  RESEND_API_KEY: 'k',
  CONTACT_TO_EMAIL: 'to@example.com',
  CONTACT_FROM_EMAIL: 'from@example.com',
  GITHUB_USERNAME: 'u',
  GITHUB_TOKEN: 't',
  COMMIT_AUTHOR_EMAILS: 'me@example.com',
};

describe('validateEnv', () => {
  it('accepts a missing COMMIT_AUTHOR_EMAILS (authors then match by login)', () => {
    const { COMMIT_AUTHOR_EMAILS: _omitted, ...rest } = base;
    expect(validateEnv(rest).COMMIT_AUTHOR_EMAILS).toBeUndefined();
  });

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

  describe('TRUST_PROXY', () => {
    it('is undefined when unset', () => {
      expect(validateEnv(base).TRUST_PROXY).toBeUndefined();
    });

    it('coerces a string to a hop count', () => {
      expect(validateEnv({ ...base, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
      expect(validateEnv({ ...base, TRUST_PROXY: '0' }).TRUST_PROXY).toBe(0);
    });

    it.each(['-1', '1.5', 'abc', 'true'])('rejects %s', (value) => {
      expect(() => validateEnv({ ...base, TRUST_PROXY: value })).toThrow(
        /TRUST_PROXY/,
      );
    });
  });

  describe('REPO_URL', () => {
    it('is optional', () => {
      expect(validateEnv(base).REPO_URL).toBeUndefined();
    });

    it('accepts a URL and rejects garbage', () => {
      const url = 'https://github.com/someone/portfolio-api';
      expect(validateEnv({ ...base, REPO_URL: url }).REPO_URL).toBe(url);
      expect(() => validateEnv({ ...base, REPO_URL: 'nope' })).toThrow(
        /REPO_URL/,
      );
    });
  });
});
