import type { ProfileContent, ProfileLang } from '../profile.types.js';
import { en } from './en.js';
import { es } from './es.js';

export const PROFILE_CONTENT: Record<ProfileLang, ProfileContent> = { es, en };

/** ISO date; edit it together with the content. */
export const PROFILE_UPDATED_AT = '2026-12-01T00:00:00.000Z';
