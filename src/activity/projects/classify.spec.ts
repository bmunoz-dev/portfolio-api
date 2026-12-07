import {
  AREAS,
  commitType,
  fileArea,
  fileLanguage,
  summarizeFiles,
} from './classify.js';

describe('commitType', () => {
  it.each([
    ['feat(hero): point cloud', 'feat'],
    ['feat!: drop v1', 'feat'],
    ['fix: rounding', 'fix'],
    ['fixes(sales): totals', 'fix'],
    ['docs(specs): migration applied', 'docs'],
    ['test(contact): 503', 'test'],
    ['chore: bump', 'other'],
    ['refactor(api): split', 'other'],
    ['Merge branch main', 'other'],
    ['actualiza la skill', 'other'],
  ])('%s → %s', (subject, type) => {
    expect(commitType(subject)).toBe(type);
  });
});

describe('fileArea', () => {
  it.each([
    ['backend/src/sales/sales.service.ts', 'code'],
    ['frontend/src/App.tsx', 'code'],
    ['backend/prisma/migrations/1/migration.sql', 'code'],
    ['apps/api/src/x.spec.ts', 'tests'],
    ['src/lib/api.test.ts', 'tests'],
    ['e2e/hero.spec.ts', 'tests'],
    ['apps/api/test/orgs.ts', 'tests'],
    ['docs/specs/069.md', 'docs'],
    ['README.md', 'docs'],
    ['content/drops/es/anderp.mdx', 'docs'],
    ['src/styles/tokens.css', 'styles'],
    ['package.json', 'config'],
    ['.github/workflows/ci.yml', 'config'],
  ])('%s → %s', (path, area) => {
    expect(fileArea(path)).toBe(area);
  });

  it.each([
    '.agents/skills/x/SKILL.md',
    '.claude/skills/y/run.py',
    '.specify/memory/c.md',
    'apps/api/drizzle/meta/0001_snapshot.json',
    'pnpm-lock.yaml',
    'web/package-lock.json',
    'dist/main.js',
    'frontend/build/app.js',
    '.next/server/page.js',
  ])('ignores %s', (path) => {
    expect(fileArea(path)).toBeNull();
  });
});

describe('fileLanguage', () => {
  it.each([
    ['a/b.tsx', 'tsx'],
    ['a/b.mjs', 'js'],
    ['a/b.jsx', 'js'],
    ['a/b.mdx', 'md'],
    ['a/b.yaml', 'yml'],
    ['Dockerfile', null],
    ['a/b.lock', null],
  ])('%s → %s', (path, lang) => {
    expect(fileLanguage(path)).toBe(lang);
  });
});

describe('summarizeFiles', () => {
  it('sums lines by area and language, skipping ignored paths', () => {
    const s = summarizeFiles([
      { path: 'src/a.ts', additions: 10, deletions: 2 },
      { path: 'src/a.spec.ts', additions: 5, deletions: 1 },
      { path: 'docs/x.md', additions: 3, deletions: 0 },
      { path: 'pnpm-lock.yaml', additions: 900, deletions: 900 },
      { path: 'Dockerfile', additions: 1, deletions: 1 },
    ]);
    expect(AREAS).toEqual(['code', 'tests', 'docs', 'styles', 'config']);
    expect(s).toEqual({
      areas: [10, 5, 3, 0, 1],
      langs: { ts: 15, md: 3 },
      additions: 19,
      deletions: 4,
    });
  });
});
