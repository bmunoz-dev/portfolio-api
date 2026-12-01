import { Injectable, NotFoundException } from '@nestjs/common';
import { PROFILE_CONTENT, PROFILE_UPDATED_AT } from './content/index.js';
import {
  validateProfileContent,
  validateProfileParity,
} from './content/validate-profile-content.js';
import { ProfileSectionDto } from './dto/profile-section.dto.js';
import {
  PROFILE_LANGS,
  PROFILE_SECTIONS,
  type ProfileLang,
  type ProfileSection,
} from './profile.types.js';

const isProfileSection = (value: string): value is ProfileSection =>
  (PROFILE_SECTIONS as readonly string[]).includes(value);

@Injectable()
export class ProfileService {
  constructor() {
    // Invalid content must stop the app from booting.
    for (const lang of PROFILE_LANGS) {
      validateProfileContent(
        PROFILE_CONTENT[lang],
        `profile content (${lang})`,
      );
    }
    validateProfileParity(PROFILE_CONTENT.es, PROFILE_CONTENT.en, ['es', 'en']);
  }

  getSection(section: string, lang: ProfileLang): ProfileSectionDto {
    if (!isProfileSection(section)) {
      throw new NotFoundException(`Unknown profile section: ${section}`);
    }
    const { headline, data } = PROFILE_CONTENT[lang][section];
    return { section, lang, headline, data, updatedAt: PROFILE_UPDATED_AT };
  }
}
