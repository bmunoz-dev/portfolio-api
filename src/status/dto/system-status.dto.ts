export class DatabaseStatusDto {
  status: 'up' | 'down';
  latencyMs: number | null;
}

export class GithubStatusDto {
  status: 'up' | 'down' | 'unknown';
  lastSyncAt: string | null;
}

export class DependenciesStatusDto {
  database: DatabaseStatusDto;
  github: GithubStatusDto;
}

export class SystemStatusDto {
  status: 'ONLINE' | 'DEGRADED';
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  dependencies: DependenciesStatusDto;
}
