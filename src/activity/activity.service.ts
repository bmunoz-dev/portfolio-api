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

@Injectable()
export class ActivityService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ActivityService.name);
  private inFlight: Promise<ActivitySnapshot> | null = null;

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
      this.logger.warn(
        `Initial GitHub sync failed: ${err instanceof Error ? err.message : String(err)}`,
      ),
    );
  }

  async getActivity(now: Date = new Date()): Promise<ActivityDto> {
    const stored = await this.repo.findOneBy({ id: SNAPSHOT_ID });
    if (stored && now.getTime() - stored.fetchedAt.getTime() < FRESH_MS) {
      return this.toDto(stored, false, now);
    }
    try {
      this.inFlight ??= this.refresh(now).finally(() => {
        this.inFlight = null;
      });
      return this.toDto(await this.inFlight, false, now);
    } catch (err) {
      this.logger.warn(
        `GitHub refresh failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      if (stored) return this.toDto(stored, true, now);
      throw new ServiceUnavailableException('Activity is not available yet');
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
      return snapshot as ActivitySnapshot;
    } catch (err) {
      this.lastSync = { ok: false, at: now.toISOString() };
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
