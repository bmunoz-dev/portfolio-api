import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DependencyHealth,
  HealthIndicator,
} from '../common/health/health-indicator.js';
import { StatusService } from './status.service.js';

const fake = (
  name: HealthIndicator['name'],
  result: DependencyHealth,
): HealthIndicator => ({ name, check: async () => result });

const makeService = (indicators: HealthIndicator[], version?: string) =>
  new StatusService(
    indicators,
    new ConfigService(version ? { APP_VERSION: version } : {}),
  );

describe('StatusService', () => {
  it('is ONLINE when all dependencies are up', async () => {
    const svc = makeService([
      fake('database', { status: 'up', latencyMs: 3 }),
      fake('github', { status: 'up', lastSyncAt: '2026-11-27T00:00:00.000Z' }),
    ]);
    expect((await svc.getStatus()).status).toBe('ONLINE');
  });

  it('is DEGRADED when any dependency is down or unknown', async () => {
    const svc = makeService([
      fake('database', { status: 'up', latencyMs: 3 }),
      fake('github', { status: 'unknown', lastSyncAt: null }),
    ]);
    expect((await svc.getStatus()).status).toBe('DEGRADED');
  });

  it('fills github as unknown when no github indicator is registered', async () => {
    const s = await makeService([
      fake('database', { status: 'up', latencyMs: 3 }),
    ]).getStatus();
    expect(s.dependencies.github).toEqual({
      status: 'unknown',
      lastSyncAt: null,
    });
  });

  it('fills database as down when no database indicator is registered', async () => {
    const s = await makeService([]).getStatus();
    expect(s.dependencies.database).toEqual({
      status: 'down',
      latencyMs: null,
    });
  });

  it('reports APP_VERSION when set, otherwise the package.json version', async () => {
    expect((await makeService([], '9.9.9').getStatus()).version).toBe('9.9.9');
    expect((await makeService([]).getStatus()).version).toMatch(
      /^\d+\.\d+\.\d+/,
    );
  });

  it('reports an integer uptime and an ISO timestamp', async () => {
    const s = await makeService([]).getStatus();
    expect(Number.isInteger(s.uptimeSeconds)).toBe(true);
    expect(new Date(s.timestamp).toISOString()).toBe(s.timestamp);
  });

  it('never throws when an indicator throws or rejects: DEGRADED', async () => {
    const boom = (name: HealthIndicator['name']): HealthIndicator => ({
      name,
      check: () => {
        throw new Error('boom');
      },
    });
    const rejects: HealthIndicator = {
      name: 'github',
      check: () => Promise.reject(new Error('nope')),
    };
    const s = await makeService([boom('database'), rejects]).getStatus();
    expect(s.status).toBe('DEGRADED');
    expect(s.dependencies.database).toEqual({
      status: 'down',
      latencyMs: null,
    });
    expect(s.dependencies.github).toEqual({ status: 'down', lastSyncAt: null });
  });

  describe('per-indicator timeout', () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('reports a never-resolving indicator as down within 1500 ms: DEGRADED', async () => {
      vi.useFakeTimers();
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      const hang = (name: HealthIndicator['name']): HealthIndicator => ({
        name,
        check: () => new Promise(() => {}),
      });
      let result: Awaited<ReturnType<StatusService['getStatus']>> | undefined;
      const p = makeService([hang('database'), hang('github')])
        .getStatus()
        .then((r) => {
          result = r;
        });
      await vi.advanceTimersByTimeAsync(1499);
      expect(result).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await p;
      expect(result?.status).toBe('DEGRADED');
      expect(result?.dependencies.database).toEqual({
        status: 'down',
        latencyMs: null,
      });
      expect(result?.dependencies.github).toEqual({
        status: 'down',
        lastSyncAt: null,
      });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('database'));
    });
  });
});
