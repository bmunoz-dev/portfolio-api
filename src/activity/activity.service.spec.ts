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
    vi.useRealTimers();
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

  it('maps a database read failure to 503', async () => {
    repo.findOneBy.mockRejectedValue(new Error('db down'));
    await expect(svc.getActivity(NOW)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(github.fetchContributionDays).not.toHaveBeenCalled();
  });

  describe('bounded refresh with an old snapshot', () => {
    it('returns stale within 1500 ms and still saves the background refresh', async () => {
      vi.useFakeTimers();
      seed(snapshot({ ageHours: 7 }));
      let release!: (d: { date: string; count: number }[]) => void;
      github.fetchContributionDays.mockReturnValue(
        new Promise((r) => {
          release = r;
        }),
      );
      let result: Awaited<ReturnType<typeof svc.getActivity>> | undefined;
      const p = svc.getActivity(NOW).then((r) => {
        result = r;
      });
      await vi.advanceTimersByTimeAsync(1499);
      expect(result).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await p;
      expect(result?.stale).toBe(true);
      expect(repo.save).not.toHaveBeenCalled();

      release(daysEnding(112, 2));
      await vi.advanceTimersByTimeAsync(0);
      expect(repo.save).toHaveBeenCalledTimes(1);
      expect(svc.lastSync).toEqual({ ok: true, at: NOW.toISOString() });
    });

    it('keeps deduping while the slow refresh is pending', async () => {
      vi.useFakeTimers();
      seed(snapshot({ ageHours: 7 }));
      github.fetchContributionDays.mockReturnValue(new Promise(() => {}));
      const a = svc.getActivity(NOW);
      await vi.advanceTimersByTimeAsync(1500);
      await a;
      const b = svc.getActivity(NOW);
      await vi.advanceTimersByTimeAsync(1500);
      await b;
      expect(github.fetchContributionDays).toHaveBeenCalledTimes(1);
    });
  });

  describe('failure cooldown', () => {
    it('does not call GitHub for 5 minutes after a failed refresh', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      seed(snapshot({ ageHours: 7 }));
      github.fetchContributionDays.mockRejectedValue(new Error('rate limited'));
      await expect(svc.getActivity(NOW)).resolves.toMatchObject({
        stale: true,
      });
      expect(github.fetchContributionDays).toHaveBeenCalledTimes(1);

      vi.setSystemTime(NOW.getTime() + 4 * 60_000);
      await expect(svc.getActivity(NOW)).resolves.toMatchObject({
        stale: true,
      });
      expect(github.fetchContributionDays).toHaveBeenCalledTimes(1);

      vi.setSystemTime(NOW.getTime() + 5 * 60_000 + 1);
      github.fetchContributionDays.mockResolvedValue(daysEnding(112, 1));
      await expect(svc.getActivity(NOW)).resolves.toMatchObject({
        stale: false,
      });
      expect(github.fetchContributionDays).toHaveBeenCalledTimes(2);
    });

    it('does not apply without a stored snapshot', async () => {
      github.fetchContributionDays.mockRejectedValueOnce(new Error('down'));
      await expect(svc.getActivity(NOW)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      await expect(svc.getActivity(NOW)).resolves.toMatchObject({
        stale: false,
      });
    });
  });

  it('exposes the in-flight refresh through pendingRefresh()', async () => {
    let release!: (d: { date: string; count: number }[]) => void;
    github.fetchContributionDays.mockReturnValue(
      new Promise((r) => {
        release = r;
      }),
    );
    expect(svc.pendingRefresh()).toBeNull();
    const p = svc.getActivity(NOW);
    await vi.waitFor(() => expect(svc.pendingRefresh()).not.toBeNull());
    const pending = svc.pendingRefresh();
    release(daysEnding(112));
    await p;
    await pending;
    expect(svc.pendingRefresh()).toBeNull();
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
    pendingRefresh: () => Promise<void> | null = () => null,
  ) =>
    new GithubHealth(
      { lastSync, pendingRefresh } as any,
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

  describe('cold start with a warm-up refresh in flight', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('awaits the pending refresh and reports its result', async () => {
      const activity = { lastSync: null as any, pendingRefresh: vi.fn() };
      activity.pendingRefresh.mockReturnValue(
        new Promise<void>((r) =>
          setTimeout(() => {
            activity.lastSync = { ok: true, at: '2026-11-27T10:00:00.000Z' };
            r();
          }, 300),
        ),
      );
      vi.useFakeTimers();
      const health = new GithubHealth(
        activity as any,
        {
          findOneBy: vi.fn(async () => null),
        } as any,
      );
      const p = health.check();
      await vi.advanceTimersByTimeAsync(300);
      await expect(p).resolves.toEqual({
        status: 'up',
        lastSyncAt: '2026-11-27T10:00:00.000Z',
      });
    });

    it('waits at most 1000 ms, then falls back to the snapshot logic', async () => {
      vi.useFakeTimers();
      const fetchedAt = new Date(Date.now() - 2 * HOUR);
      const health = make(
        null,
        { fetchedAt },
        () => new Promise<void>(() => {}),
      );
      let result: unknown;
      const p = health.check().then((r) => {
        result = r;
      });
      await vi.advanceTimersByTimeAsync(999);
      expect(result).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await p;
      expect(result).toEqual({
        status: 'up',
        lastSyncAt: fetchedAt.toISOString(),
      });
    });
  });
});
