import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import { GithubHealth } from './github/github.health.js';

const NOW = new Date('2026-11-27T12:00:00.000Z');
const HOUR = 3_600_000;

const isoDay = (offset: number) =>
  new Date(NOW.getTime() - offset * 86_400_000).toISOString().slice(0, 10);

/** `n` consecutive days ending on NOW's UTC date, oldest first. */
const daysEnding = (n: number, count = 1) =>
  Array.from({ length: n }, (_, i) => ({
    date: isoDay(n - 1 - i),
    count,
  }));

const snapshot = ({ ageHours }: { ageHours: number }) => ({
  id: 'github',
  payload: daysEnding(112, 0),
  fetchedAt: new Date(NOW.getTime() - ageHours * HOUR),
});

describe('ActivityService', () => {
  let stored: ReturnType<typeof snapshot> | null;
  let repo: {
    findOneBy: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let github: { fetchContributionDays: ReturnType<typeof vi.fn> };
  let svc: ActivityService;

  const seed = (s: ReturnType<typeof snapshot>) => {
    stored = s;
  };

  beforeEach(() => {
    stored = null;
    repo = {
      findOneBy: vi.fn(async () => stored),
      save: vi.fn(async (x) => {
        stored = x;
        return x;
      }),
    };
    github = {
      fetchContributionDays: vi.fn().mockResolvedValue(daysEnding(112)),
    };
    const config = { getOrThrow: vi.fn().mockReturnValue('test-user') };
    svc = new ActivityService(repo as any, github as any, config as any);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serves a fresh snapshot without calling GitHub', async () => {
    seed(snapshot({ ageHours: 1 }));
    const a = await svc.getActivity(NOW);
    expect(github.fetchContributionDays).not.toHaveBeenCalled();
    expect(a.stale).toBe(false);
  });

  it('refreshes a stale snapshot and returns 112 days with levels', async () => {
    seed(snapshot({ ageHours: 7 }));
    github.fetchContributionDays.mockResolvedValue(daysEnding(112, 4));
    const a = await svc.getActivity(NOW);
    expect(a.days).toHaveLength(112);
    expect(a.days[0].date < a.days[111].date).toBe(true);
    expect(a.days[111].date).toBe('2026-11-27');
    expect(a.days[0].level).toBe(2);
    expect(a.stale).toBe(false);
    expect(a.username).toBe('test-user');
    expect(a.fetchedAt).toBe(NOW.toISOString());
    expect(a.totalContributions).toBe(a.days.reduce((s, d) => s + d.count, 0));
  });

  it('normalizes extra and missing days to exactly the 112-day window', async () => {
    const raw = [
      ...daysEnding(130, 1).slice(0, 10), // far older than the window
      { date: isoDay(0), count: 12 },
      { date: isoDay(5), count: 3 },
    ];
    github.fetchContributionDays.mockResolvedValue(raw);
    const a = await svc.getActivity(NOW);
    expect(a.days).toHaveLength(112);
    expect(a.days[111]).toEqual({ date: isoDay(0), count: 12, level: 4 });
    expect(a.days[106]).toEqual({ date: isoDay(5), count: 3, level: 2 });
    expect(a.days[0]).toEqual({ date: isoDay(111), count: 0, level: 0 });
    expect(a.totalContributions).toBe(15);
  });

  it('returns the old snapshot with stale:true when GitHub fails', async () => {
    seed(snapshot({ ageHours: 7 }));
    github.fetchContributionDays.mockRejectedValue(new Error('rate limited'));
    await expect(svc.getActivity(NOW)).resolves.toMatchObject({ stale: true });
    expect(svc.lastSync).toEqual({ ok: false, at: NOW.toISOString() });
  });

  it('throws ServiceUnavailable when there is no snapshot and GitHub fails', async () => {
    github.fetchContributionDays.mockRejectedValue(new Error('down'));
    await expect(svc.getActivity(NOW)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('shares one in-flight refresh between concurrent calls', async () => {
    await Promise.all([svc.getActivity(NOW), svc.getActivity(NOW)]);
    expect(github.fetchContributionDays).toHaveBeenCalledTimes(1);
  });

  it('records a successful sync in lastSync', async () => {
    expect(svc.lastSync).toBeNull();
    await svc.getActivity(NOW);
    expect(svc.lastSync).toEqual({ ok: true, at: NOW.toISOString() });
  });

  describe('onApplicationBootstrap', () => {
    const original = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = original;
    });

    it('skips the warm-up when NODE_ENV is test', () => {
      process.env.NODE_ENV = 'test';
      svc.onApplicationBootstrap();
      expect(github.fetchContributionDays).not.toHaveBeenCalled();
    });

    it('logs and swallows a failing warm-up sync outside test', async () => {
      process.env.NODE_ENV = 'production';
      github.fetchContributionDays.mockRejectedValue(new Error('down'));
      const warn = vi.spyOn(Logger.prototype, 'warn');
      const unhandled = vi.fn();
      process.on('unhandledRejection', unhandled);
      try {
        expect(svc.onApplicationBootstrap()).toBeUndefined();
        await vi.waitFor(() => expect(warn).toHaveBeenCalled());
        await new Promise((r) => setImmediate(r));
      } finally {
        process.off('unhandledRejection', unhandled);
      }
      expect(github.fetchContributionDays).toHaveBeenCalledTimes(1);
      expect(unhandled).not.toHaveBeenCalled();
    });
  });
});

describe('GithubHealth', () => {
  const make = (
    lastSync: { ok: boolean; at: string } | null,
    stored: { fetchedAt: Date } | null,
  ) =>
    new GithubHealth(
      { lastSync } as any,
      { findOneBy: vi.fn(async () => stored) } as any,
    );

  it('uses the in-memory lastSync when present', async () => {
    const at = '2026-11-27T10:00:00.000Z';
    await expect(make({ ok: true, at }, null).check()).resolves.toEqual({
      status: 'up',
      lastSyncAt: at,
    });
    await expect(make({ ok: false, at }, null).check()).resolves.toEqual({
      status: 'down',
      lastSyncAt: at,
    });
  });

  it('falls back to a stored snapshot younger than 24 h as up', async () => {
    const fetchedAt = new Date(Date.now() - 2 * HOUR);
    await expect(make(null, { fetchedAt }).check()).resolves.toEqual({
      status: 'up',
      lastSyncAt: fetchedAt.toISOString(),
    });
  });

  it('falls back to a stored snapshot older than 24 h as down', async () => {
    const fetchedAt = new Date(Date.now() - 30 * HOUR);
    await expect(make(null, { fetchedAt }).check()).resolves.toEqual({
      status: 'down',
      lastSyncAt: fetchedAt.toISOString(),
    });
  });

  it('is unknown with no lastSync and no snapshot', async () => {
    await expect(make(null, null).check()).resolves.toEqual({
      status: 'unknown',
      lastSyncAt: null,
    });
  });
});
