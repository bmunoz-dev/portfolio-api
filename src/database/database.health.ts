import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  DependencyHealth,
  HealthIndicator,
} from '../common/health/health-indicator.js';

const CHECK_TIMEOUT_MS = 1500;

@Injectable()
export class DatabaseHealth implements HealthIndicator {
  readonly name = 'database' as const;

  constructor(private readonly dataSource: DataSource) {}

  async check(): Promise<DependencyHealth> {
    const startedAt = performance.now();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('database health check timed out')),
        CHECK_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([this.dataSource.query('SELECT 1'), timeout]);
      return {
        status: 'up',
        latencyMs: Math.round(performance.now() - startedAt),
      };
    } catch {
      return { status: 'down', latencyMs: null };
    } finally {
      clearTimeout(timer);
    }
  }
}
