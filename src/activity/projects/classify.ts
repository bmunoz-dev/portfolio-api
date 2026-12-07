/**
 * Turns commit metadata into the categories the portfolio shows. The commit
 * message is read here only to find its conventional-commit type; it is never
 * stored or returned.
 */

export const COMMIT_TYPES = ['feat', 'fix', 'docs', 'test', 'other'] as const;
export type CommitType = (typeof COMMIT_TYPES)[number];

export const AREAS = ['code', 'tests', 'docs', 'styles', 'config'] as const;
export type Area = (typeof AREAS)[number];

export function commitType(subject: string): CommitType {
  const prefix = /^(\w+)(?:\([^)]*\))?!?:/.exec(subject)?.[1]?.toLowerCase();
  if (prefix === 'fixes') return 'fix';
  return prefix === 'feat' ||
    prefix === 'fix' ||
    prefix === 'docs' ||
    prefix === 'test'
    ? prefix
    : 'other';
}

/** Agent tooling, generated snapshots, lockfiles and build output say nothing about the work. */
const IGNORED = [
  /^\.(agents|claude|specify|cursor)\//,
  /(^|\/)drizzle\/meta\//,
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/,
  /(^|\/)(dist|build|\.next|out)\//,
];

export function fileArea(path: string): Area | null {
  if (IGNORED.some((re) => re.test(path))) return null;
  if (
    /\.(spec|test|e2e)\.[cm]?[jt]sx?$/.test(path) ||
    /(^|\/)(tests?|e2e|__tests__)\//.test(path)
  ) {
    return 'tests';
  }
  if (/\.(mdx?|txt)$/i.test(path) || /(^|\/)docs\//.test(path)) return 'docs';
  if (/\.(css|scss)$/.test(path)) return 'styles';
  if (/\.([cm]?[jt]sx?|sql|py|prisma)$/.test(path)) return 'code';
  return 'config';
}

const LANG_ALIASES: Record<string, string> = {
  mjs: 'js',
  cjs: 'js',
  jsx: 'js',
  mts: 'ts',
  cts: 'ts',
  mdx: 'md',
  yaml: 'yml',
  scss: 'css',
};
const LANGS = new Set([
  'ts',
  'tsx',
  'js',
  'sql',
  'py',
  'prisma',
  'css',
  'md',
  'json',
  'yml',
  'html',
]);

export function fileLanguage(path: string): string | null {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  if (!ext) return null;
  const lang = LANG_ALIASES[ext] ?? ext;
  return LANGS.has(lang) ? lang : null;
}

export type FileChange = { path: string; additions: number; deletions: number };

/** Lines of one commit, by area (`AREAS` order) and language; ignored paths left out. */
export type FileSummary = {
  areas: number[];
  langs: Record<string, number>;
  additions: number;
  deletions: number;
};

export function summarizeFiles(files: FileChange[]): FileSummary {
  const areas = AREAS.map(() => 0);
  const langs: Record<string, number> = {};
  let additions = 0;
  let deletions = 0;
  for (const f of files) {
    const area = fileArea(f.path);
    if (!area) continue;
    areas[AREAS.indexOf(area)] += f.additions;
    additions += f.additions;
    deletions += f.deletions;
    const lang = fileLanguage(f.path);
    if (lang) langs[lang] = (langs[lang] ?? 0) + f.additions;
  }
  return { areas, langs, additions, deletions };
}
