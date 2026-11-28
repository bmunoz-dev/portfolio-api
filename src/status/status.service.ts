import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveAppVersion } from '../config/app-version.js';
import {
  HEALTH_INDICATORS,
  type DependencyHealth,
  type HealthIndicator,
} from '../common/health/health-indicator.js';
import type { SystemStatusDto } from './dto/system-status.dto.js';

const CHECK_TIMEOUT_MS = 1500;

@Injectable()
export class StatusService {
  private readonly logger = new Logger(StatusService.name);
  private readonly version: string;

  constructor(
    @Inject(HEALTH_INDICATORS) private readonly indicators: HealthIndicator[],
    config: ConfigService,
  ) {
    this.version = resolveAppVersion(config.get<string>('APP_VERSION'));
  }

  /** An indicator that throws or rejects is reported as down, never as a 500. */
  private async safeCheck(i: HealthIndicator): Promise<DependencyHealth> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        i.check(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`timed out after ${CHECK_TIMEOUT_MS} ms`)),
            CHECK_TIMEOUT_MS,
          );
        }),
      ]);
    } catch (err) {
      this.logger.warn(
        `Health check "${i.name}" failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return i.name === 'database'
        ? { status: 'down', latencyMs: null }
        : { status: 'down', lastSyncAt: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async getStatus(): Promise<SystemStatusDto> {
    const results = new Map(
      await Promise.all(
        this.indicators.map(
          async (i) => [i.name, await this.safeCheck(i)] as const,
        ),
      ),
    );
    const database = results.get('database');
    const github = results.get('github');
    const dependencies = {
      database: {
        status: database?.status === 'up' ? ('up' as const) : ('down' as const),
        latencyMs: database?.latencyMs ?? null,
      },
      github: {
        status: github?.status ?? ('unknown' as const),
        lastSyncAt: github?.lastSyncAt ?? null,
      },
    };
    const allUp =
      dependencies.database.status === 'up' &&
      dependencies.github.status === 'up';
    return {
      status: allUp ? 'ONLINE' : 'DEGRADED',
      version: this.version,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      dependencies,
    };
  }
}
