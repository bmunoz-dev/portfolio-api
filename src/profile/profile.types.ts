export const PROFILE_SECTIONS = [
  'whoami',
  'stack',
  'availability',
  'drops',
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export const PROFILE_LANGS = ['es', 'en'] as const;
export type ProfileLang = (typeof PROFILE_LANGS)[number];

export type SectionContent = {
  headline: [string, string];
  data: Record<string, unknown>;
};

export type ProfileContent = Record<ProfileSection, SectionContent>;
