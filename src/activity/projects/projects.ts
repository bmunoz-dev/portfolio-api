/** The projects whose commits the portfolio's About section shows, in display order. */
export const PROJECTS = [
  { id: 'nexus-soft', repo: 'dbnexus69/nexus_soft' },
  { id: 'anderp', repo: 'bmunoz-dev/andERP' },
  { id: 'portfolio', repo: 'bmunoz-dev/portfolio' },
  { id: 'portfolio-api', repo: 'bmunoz-dev/portfolio-api' },
] as const;

export type Project = (typeof PROJECTS)[number];

/** Days are counted where the work happens. Bogotá has no daylight saving time. */
export const TIME_ZONE = 'America/Bogota';
export const WINDOW_DAYS = 112;
