import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  DependencyHealth,
  HealthIndicator,
} from '../../common/health/health-indicator.js';
import { ActivityService, SNAPSHOT_ID } from '../activity.service.js';
import { ActivitySnapshot } from '../entities/activity-snapshot.entity.js';

const SNAPSHOT_MAX_AGE_MS = 24 * 3_600_000;
const WARMUP_WAIT_MS = 1000;

@Injectable()
export class GithubHealth implements HealthIndicator {
  readonly name = 'github' as const;

  constructor(
    private readonly activity: ActivityService,
    @InjectRepository(ActivitySnapshot)
    private readonly repo: Repository<ActivitySnapshot>,
  ) {}

  async check(): Promise<DependencyHealth> {
    // Cold start: let a warm-up refresh that is already running settle first.
    const pending = this.activity.lastSync
      ? null
      : this.activity.pendingRefresh();
    if (pending) {
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([
        pending,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, WARMUP_WAIT_MS);
        }),
      ]).finally(() => clearTimeout(timer));
    }
    const last = this.activity.lastSync;
    if (last) {
      return { status: last.ok ? 'up' : 'down', lastSyncAt: last.at };
    }
    const stored = await this.repo.findOneBy({ id: SNAPSHOT_ID });
    if (!stored) return { status: 'unknown', lastSyncAt: null };
    const fresh = Date.now() - stored.fetchedAt.getTime() < SNAPSHOT_MAX_AGE_MS;
    return {
      status: fresh ? 'up' : 'down',
      lastSyncAt: stored.fetchedAt.toISOString(),
    };
  }
}
