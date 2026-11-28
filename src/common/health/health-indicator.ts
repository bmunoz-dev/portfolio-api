export const HEALTH_INDICATORS = Symbol('HEALTH_INDICATORS');

export type DependencyHealth = {
  status: 'up' | 'down' | 'unknown';
  latencyMs?: number | null;
  lastSyncAt?: string | null;
};

export interface HealthIndicator {
  name: 'database' | 'github';
  check(): Promise<DependencyHealth>;
}
