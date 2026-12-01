import { NotFoundException } from '@nestjs/common';
import { PROFILE_UPDATED_AT } from './content/index.js';
import { ProfileService } from './profile.service.js';

describe('ProfileService', () => {
  const svc = new ProfileService();

  it('returns the section in the requested language', () => {
    expect(svc.getSection('availability', 'en')).toEqual({
      section: 'availability',
      lang: 'en',
      headline: ['Medellín', 'Hybrid.'],
      data: expect.objectContaining({ available: true }),
      updatedAt: PROFILE_UPDATED_AT,
    });
  });

  it('serves the full name in whoami', () => {
    expect(svc.getSection('whoami', 'es').headline).toEqual([
      'Bayrol Muñoz',
      'Backend.',
    ]);
  });

  it('throws NotFound for an unknown or differently cased section', () => {
    expect(() => svc.getSection('secrets', 'es')).toThrow(NotFoundException);
    expect(() => svc.getSection('WHOAMI', 'es')).toThrow(NotFoundException);
  });
});
