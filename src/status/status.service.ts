import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import {
  HEALTH_INDICATORS,
  type HealthIndicator,
} from '../common/health/health-indicator.js';
import type { SystemStatusDto } from './dto/system-status.dto.js';

// Resolves to the project root from both src/status and dist/status.
const packageVersion: string = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
).version;

@Injectable()
export class StatusService {
  private readonly version: string;

  constructor(
    @Inject(HEALTH_INDICATORS) private readonly indicators: HealthIndicator[],
    config: ConfigService,
  ) {
    this.version = config.get<string>('APP_VERSION') || packageVersion;
  }

  async getStatus(): Promise<SystemStatusDto> {
    const results = new Map(
      await Promise.all(
        this.indicators.map(async (i) => [i.name, await i.check()] as const),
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
