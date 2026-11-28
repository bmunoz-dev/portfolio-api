import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { contributionLevel } from './contribution-level.js';
import type { ActivityDto } from './dto/activity.dto.js';
import { ActivitySnapshot } from './entities/activity-snapshot.entity.js';
import {
  GITHUB_CLIENT,
  type GithubClient,
} from './github/github-client.port.js';

export const SNAPSHOT_ID = 'github';
const WINDOW_DAYS = 112;
const FRESH_MS = 6 * 3_600_000;
const DAY_MS = 86_400_000;
const REFRESH_WAIT_MS = 1500;
const FAILURE_COOLDOWN_MS = 5 * 60_000;

@Injectable()
export class ActivityService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ActivityService.name);
  private inFlight: Promise<ActivitySnapshot> | null = null;

  private failedAt: number | null = null;

  /** In-memory result of the last GitHub sync attempt (read by GithubHealth). */
  lastSync: { ok: boolean; at: string } | null = null;

  constructor(
    @InjectRepository(ActivitySnapshot)
    private readonly repo: Repository<ActivitySnapshot>,
    @Inject(GITHUB_CLIENT) private readonly github: GithubClient,
    private readonly config: ConfigService,
  ) {}

  /**
   * Warms the cache so /status has a real GitHub state soon after boot.
   * Fire-and-forget: a failure is logged and never blocks or crashes boot.
   * Skipped when NODE_ENV === 'test' so E2E runs stay deterministic.
   */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.getActivity().catch((err: unknown) =>
      this.logger.warn(`Initial GitHub sync failed: ${errMsg(err)}`),
    );
  }

  /** The refresh currently running, if any; never rejects. */
  pendingRefresh(): Promise<void> | null {
    return (
      this.inFlight?.then(
        () => undefined,
        () => undefined,
      ) ?? null
    );
  }

  async getActivity(now: Date = new Date()): Promise<ActivityDto> {
    let stored: ActivitySnapshot | null;
    try {
      stored = await this.repo.findOneBy({ id: SNAPSHOT_ID });
    } catch (err) {
      this.logger.error(
        `Failed to read the activity snapshot: ${err instanceof Error ? err.name : 'UnknownError'}`,
      );
      throw new ServiceUnavailableException('Service temporarily unavailable');
    }
    if (stored && now.getTime() - stored.fetchedAt.getTime() < FRESH_MS) {
      return this.toDto(stored, false, now);
    }
    if (stored) {
      // Old snapshot: never make the caller wait for GitHub beyond the budget.
      if (this.inCooldown()) return this.toDto(stored, true, now);
      const done = await this.waitBriefly(this.startRefresh(now));
      return this.toDto(done ?? stored, done === null, now);
    }
    try {
      return this.toDto(await this.startRefresh(now), false, now);
    } catch (err) {
      this.logger.warn(`GitHub refresh failed: ${errMsg(err)}`);
      throw new ServiceUnavailableException('Activity is not available yet');
    }
  }

  private inCooldown(): boolean {
    return (
      this.failedAt !== null && Date.now() - this.failedAt < FAILURE_COOLDOWN_MS
    );
  }

  /** Deduped: concurrent callers share one GitHub call. */
  private startRefresh(now: Date): Promise<ActivitySnapshot> {
    this.inFlight ??= this.refresh(now).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  /**
   * Resolves with the snapshot, or null when the refresh failed or is still
   * running after REFRESH_WAIT_MS (it then finishes and saves in the
   * background).
   */
  private async waitBriefly(
    refresh: Promise<ActivitySnapshot>,
  ): Promise<ActivitySnapshot | null> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        refresh.catch((err: unknown) => {
          this.logger.warn(`GitHub refresh failed: ${errMsg(err)}`);
          return null;
        }),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), REFRESH_WAIT_MS);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async refresh(now: Date): Promise<ActivitySnapshot> {
    const { from, to } = this.window(now);
    try {
      const raw = await this.github.fetchContributionDays(
        this.config.getOrThrow<string>('GITHUB_USERNAME'),
        from,
        to,
      );
      const snapshot = await this.repo.save({
        id: SNAPSHOT_ID,
        payload: this.normalize(raw, now),
        fetchedAt: now,
      });
      this.lastSync = { ok: true, at: now.toISOString() };
      this.failedAt = null;
      return snapshot as ActivitySnapshot;
    } catch (err) {
      this.lastSync = { ok: false, at: now.toISOString() };
      this.failedAt = Date.now();
      throw err;
    }
  }

  private window(now: Date) {
    const to = now;
    const from = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
        (WINDOW_DAYS - 1) * DAY_MS,
    );
    return { from, to };
  }

  /** Exactly 112 days ending on now's UTC date; missing days count 0. */
  private normalize(raw: { date: string; count: number }[], now: Date) {
    const byDate = new Map(raw.map((d) => [d.date, d.count]));
    const { from } = this.window(now);
    return Array.from({ length: WINDOW_DAYS }, (_, i) => {
      const date = new Date(from.getTime() + i * DAY_MS)
        .toISOString()
        .slice(0, 10);
      return { date, count: byDate.get(date) ?? 0 };
    });
  }

  private toDto(s: ActivitySnapshot, stale: boolean, now: Date): ActivityDto {
    const days = this.normalize(s.payload, now).map((d) => ({
      ...d,
      level: contributionLevel(d.count),
    }));
    return {
      username: this.config.getOrThrow<string>('GITHUB_USERNAME'),
      totalContributions: days.reduce((sum, d) => sum + d.count, 0),
      days,
      fetchedAt: s.fetchedAt.toISOString(),
      stale,
    };
  }
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
