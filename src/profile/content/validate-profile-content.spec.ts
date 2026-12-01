import { PROFILE_CONTENT } from './index.js';
import {
  validateProfileContent,
  validateProfileParity,
} from './validate-profile-content.js';

const valid = () => structuredClone(PROFILE_CONTENT.es);

describe('validateProfileContent', () => {
  it('accepts the shipped content in both languages', () => {
    expect(() =>
      validateProfileContent(PROFILE_CONTENT.es, 'es'),
    ).not.toThrow();
    expect(() =>
      validateProfileContent(PROFILE_CONTENT.en, 'en'),
    ).not.toThrow();
  });

  it('rejects a missing section', () => {
    const c = valid() as Record<string, unknown>;
    delete c.stack;
    expect(() => validateProfileContent(c, 'es')).toThrow(
      /es: stack is missing/,
    );
  });

  it('rejects a headline that is not exactly two non-empty lines', () => {
    const c = valid();
    (c.whoami as { headline: string[] }).headline = ['Solo una'];
    expect(() => validateProfileContent(c, 'es')).toThrow(/whoami\.headline/);
  });

  it('rejects a headline line longer than 14 characters', () => {
    const c = valid();
    c.stack.headline = ['NestJS + TypeScript', 'PostgreSQL.'];
    expect(() => validateProfileContent(c, 'es')).toThrow(
      /stack\.headline\[0\].*14/,
    );
  });

  it('rejects drops without items', () => {
    const c = valid();
    c.drops.data = { items: [] };
    expect(() => validateProfileContent(c, 'es')).toThrow(/drops\.data\.items/);
  });
});

describe('validateProfileParity', () => {
  it('passes on the shipped content', () => {
    expect(() =>
      validateProfileParity(PROFILE_CONTENT.es, PROFILE_CONTENT.en, [
        'es',
        'en',
      ]),
    ).not.toThrow();
  });

  it('throws on a missing data key', () => {
    const en = structuredClone(PROFILE_CONTENT.en);
    delete en.whoami.data.city;
    expect(() =>
      validateProfileParity(PROFILE_CONTENT.es, en, ['es', 'en']),
    ).toThrow(/whoami\.data keys differ/);
  });

  it('throws on a different drops count', () => {
    const en = structuredClone(PROFILE_CONTENT.en);
    (en.drops.data.items as unknown[]).pop();
    expect(() =>
      validateProfileParity(PROFILE_CONTENT.es, en, ['es', 'en']),
    ).toThrow(/drops\.data\.items length differs/);
  });
});
