import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { RawCommit } from './github-repo-client.port.js';
import { ProjectActivityService } from './project-activity.service.js';
import type { ProjectSnapshot } from './project-snapshot.entity.js';
import { PROJECTS } from './projects.js';

// 21:00 in Bogotá on Dec 7 is 02:00 UTC on Dec 8.
const NOW = new Date('2026-12-08T02:00:00.000Z');
const HOUR = 3_600_000;
const ME = 'me@example.com';

const raw = (
  sha: string,
  at: string,
  over: Partial<RawCommit> = {},
): RawCommit => ({
  sha,
  at,
  headline: 'feat(x): something private',
  additions: 10,
  deletions: 2,
  authorEmail: ME,
  authorLogin: null,
  ...over,
});

describe('ProjectActivityService', () => {
  let rows: Map<string, ProjectSnapshot>;
  let repo: Record<string, ReturnType<typeof vi.fn>>;
  let github: {
    fetchHistory: ReturnType<typeof vi.fn>;
    fetchCommitFiles: ReturnType<typeof vi.fn>;
  };
  let svc: ProjectActivityService;

  const clone = <T>(x: T): T => structuredClone(x);
  const seedAll = (
    ageHours: number,
    commits: ProjectSnapshot['payload']['commits'] = [],
  ) => {
    for (const p of PROJECTS) {
      rows.set(p.id, {
        id: p.id,
        payload: { commits: clone(commits) },
        fetchedAt: new Date(NOW.getTime() - ageHours * HOUR),
      });
    }
  };

  beforeEach(() => {
    rows = new Map();
    repo = {
      find: vi.fn(async () => [...rows.values()].map(clone)),
      findOneBy: vi.fn(async ({ id }: { id: string }) =>
        rows.has(id) ? clone(rows.get(id)!) : null,
      ),
      save: vi.fn(async (x: ProjectSnapshot) => {
        rows.set(x.id, clone(x));
        return clone(x);
      }),
    };
    github = {
      fetchHistory: vi.fn().mockResolvedValue([
        raw('a', '2026-12-07T23:30:00Z'), // 18:30 Dec 7 in Bogotá
        raw('b', '2026-12-08T01:00:00Z', { headline: 'fix: y' }), // 20:00 Dec 7 in Bogotá
        raw('z', '2026-12-06T12:00:00Z', { authorEmail: 'someone@else.com' }),
        raw('n', '2026-12-06T12:00:00Z', { authorEmail: null }),
      ]),
      fetchCommitFiles: vi.fn().mockResolvedValue([
        { path: 'src/a.ts', additions: 6, deletions: 1 },
        { path: 'src/a.spec.ts', additions: 3, deletions: 0 },
        { path: 'pnpm-lock.yaml', additions: 500, deletions: 500 },
      ]),
    };
    const env: Record<string, string> = {
      COMMIT_AUTHOR_EMAILS: ` ${ME.toUpperCase()} , other@me.dev`,
      GITHUB_USERNAME: 'me-dev',
      COMMIT_AUTHOR_LOGINS: ' Me-Work ',
    };
    const config = { get: vi.fn((key: string) => env[key]) };
    svc = new ProjectActivityService(repo as any, github as any, config as any);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('fetches every project when nothing is stored and keeps only my commits', async () => {
    const dto = await svc.getProjects(NOW);
    expect(github.fetchHistory).toHaveBeenCalledTimes(PROJECTS.length);
    expect(dto.stale).toBe(false);
    expect(dto.windowDays).toBe(112);
    expect(dto.projects.map((p) => p.id)).toEqual(PROJECTS.map((p) => p.id));
    const p = dto.projects[0];
    expect(p.commits).toBe(2);
    expect(p.types).toEqual({ feat: 1, fix: 1, docs: 0, test: 0, other: 0 });
    expect(p.lastCommitAt).toBe('2026-12-08T01:00:00Z');
  });

  it('also counts commits linked to my GitHub accounts, whatever the email', async () => {
    github.fetchHistory.mockResolvedValue([
      raw('a', '2026-12-07T23:30:00Z'),
      raw('s', '2026-12-07T23:30:00Z', {
        authorEmail: '1+me@users.noreply.github.com',
        authorLogin: 'ME-WORK',
      }),
      raw('u', '2026-12-07T23:30:00Z', {
        authorEmail: null,
        authorLogin: 'me-dev',
      }),
      raw('x', '2026-12-07T23:30:00Z', {
        authorEmail: 'x@else.com',
        authorLogin: 'someone',
      }),
    ]);
    const dto = await svc.getProjects(NOW);
    expect(dto.projects[0].commits).toBe(3);
  });

  it('matches by login alone when no author emails are set', async () => {
    const config = {
      get: vi.fn((key: string) =>
        key === 'GITHUB_USERNAME' ? 'me-dev' : undefined,
      ),
    };
    svc = new ProjectActivityService(repo as any, github as any, config as any);
    github.fetchHistory.mockResolvedValue([
      raw('a', '2026-12-07T23:30:00Z'),
      raw('u', '2026-12-07T23:30:00Z', { authorLogin: 'me-dev' }),
    ]);
    const dto = await svc.getProjects(NOW);
    expect(dto.projects[0].commits).toBe(1);
  });

  it('counts days in Bogotá and ends the window on its today', async () => {
    const p = (await svc.getProjects(NOW)).projects[0];
    expect(p.days).toHaveLength(112);
    expect(p.days.at(-1)).toEqual({ date: '2026-12-07', count: 2, level: 1 });
    expect(p.days[0].date).toBe('2026-08-18');
  });

  it('never stores or returns the message or the hash', async () => {
    const dto = await svc.getProjects(NOW);
    expect(JSON.stringify(dto)).not.toMatch(/something private|"a"|"b"/);
    const saved = JSON.stringify([...rows.values()]);
    expect(saved).not.toContain('something private');
    expect(saved).not.toContain('headline');
    expect(saved).not.toContain(ME);
  });

  it('serves a fresh copy without calling GitHub', async () => {
    seedAll(1);
    const dto = await svc.getProjects(NOW);
    expect(github.fetchHistory).not.toHaveBeenCalled();
    expect(dto.stale).toBe(false);
  });

  it('refreshes an old copy and fills the files of new commits in the background', async () => {
    seedAll(7);
    const dto = await svc.getProjects(NOW);
    expect(dto.stale).toBe(false);
    expect(dto.projects[0].detailedCommits).toBe(0);
    expect(dto.projects[0].additions).toBe(20);
    await svc.pendingBackfill();
    expect(github.fetchCommitFiles).toHaveBeenCalledWith(PROJECTS[0].repo, 'a');
    const after = await svc.getProjects(NOW);
    const p = after.projects[0];
    expect(p.detailedCommits).toBe(2);
    expect(p.areas).toEqual({
      code: 12,
      tests: 6,
      docs: 0,
      styles: 0,
      config: 0,
    });
    expect(p.additions).toBe(18);
    expect(p.deletions).toBe(2);
    expect(p.languages).toEqual([{ ext: 'ts', lines: 18 }]);
  });

  it('keeps the files it already has when it refreshes', async () => {
    const files = {
      areas: [1, 0, 0, 0, 0],
      langs: { ts: 1 },
      additions: 1,
      deletions: 0,
    };
    seedAll(7, [
      {
        sha: 'a',
        at: '2026-12-07T23:30:00Z',
        type: 'feat',
        additions: 10,
        deletions: 2,
        files,
      },
    ]);
    await svc.getProjects(NOW);
    await svc.pendingBackfill();
    const calls = github.fetchCommitFiles.mock.calls.filter(
      ([, sha]) => sha === 'a',
    );
    expect(calls).toHaveLength(0);
  });

  it('resumes an interrupted backfill when a fresh copy is read, once per cooldown', async () => {
    seedAll(1, [
      {
        sha: 'a',
        at: '2026-12-07T23:30:00Z',
        type: 'feat',
        additions: 10,
        deletions: 2,
      },
    ]);
    const first = await svc.getProjects(NOW);
    expect(github.fetchHistory).not.toHaveBeenCalled();
    expect(first.projects[0].detailedCommits).toBe(0);
    await svc.pendingBackfill();
    expect(github.fetchCommitFiles).toHaveBeenCalledTimes(PROJECTS.length);
    expect((await svc.getProjects(NOW)).projects[0].detailedCommits).toBe(1);
  });

  it('does not retry a failing backfill on every read', async () => {
    seedAll(1, [
      {
        sha: 'a',
        at: '2026-12-07T23:30:00Z',
        type: 'feat',
        additions: 10,
        deletions: 2,
      },
    ]);
    github.fetchCommitFiles.mockRejectedValue(new Error('404'));
    await svc.getProjects(NOW);
    await svc.pendingBackfill();
    await svc.getProjects(NOW);
    await svc.pendingBackfill();
    expect(github.fetchCommitFiles).toHaveBeenCalledTimes(PROJECTS.length);
  });

  it('does not start a backfill on read when every commit has its files', async () => {
    seedAll(1, [
      {
        sha: 'a',
        at: '2026-12-07T23:30:00Z',
        type: 'feat',
        additions: 10,
        deletions: 2,
        files: {
          areas: [1, 0, 0, 0, 0],
          langs: { ts: 1 },
          additions: 1,
          deletions: 0,
        },
      },
    ]);
    await svc.getProjects(NOW);
    await svc.pendingBackfill();
    expect(github.fetchCommitFiles).not.toHaveBeenCalled();
  });

  it('serves the old copy with stale:true when GitHub fails', async () => {
    seedAll(7);
    github.fetchHistory.mockRejectedValue(new Error('rate limited'));
    const dto = await svc.getProjects(NOW);
    expect(dto.stale).toBe(true);
    expect(dto.projects).toHaveLength(PROJECTS.length);
  });

  it('marks the answer stale when only one project fails', async () => {
    github.fetchHistory.mockImplementation(async (repo: string) => {
      if (repo === PROJECTS[1].repo) throw new Error('boom');
      return [raw('a', '2026-12-07T23:30:00Z')];
    });
    const dto = await svc.getProjects(NOW);
    expect(dto.stale).toBe(true);
    expect(dto.projects.map((p) => p.id)).not.toContain(PROJECTS[1].id);
  });

  it('503 when nothing is stored and GitHub fails', async () => {
    github.fetchHistory.mockRejectedValue(new Error('down'));
    await expect(svc.getProjects(NOW)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('503 when the database read fails', async () => {
    repo.find.mockRejectedValue(new Error('db down'));
    await expect(svc.getProjects(NOW)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('does not wait for a slow refresh beyond 1.5 s when a copy exists', async () => {
    vi.useFakeTimers();
    seedAll(7);
    github.fetchHistory.mockImplementation(() => new Promise(() => {}));
    const pending = svc.getProjects(NOW);
    await vi.advanceTimersByTimeAsync(1500);
    expect((await pending).stale).toBe(true);
  });

  it('shares one refresh between concurrent callers', async () => {
    await Promise.all([svc.getProjects(NOW), svc.getProjects(NOW)]);
    expect(github.fetchHistory).toHaveBeenCalledTimes(PROJECTS.length);
  });

  it('asks GitHub from one day before the window starts', async () => {
    await svc.getProjects(NOW);
    const since: Date = github.fetchHistory.mock.calls[0][1];
    expect(since.toISOString()).toBe('2026-08-17T00:00:00.000Z');
  });
});
