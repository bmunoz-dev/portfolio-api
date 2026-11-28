import { ApiProperty } from '@nestjs/swagger';

export class DatabaseStatusDto {
  @ApiProperty({ enum: ['up', 'down'] })
  status: 'up' | 'down';

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Round-trip latency of the health query; null when down.',
  })
  latencyMs: number | null;
}

export class GithubStatusDto {
  @ApiProperty({
    enum: ['up', 'down', 'unknown'],
    description: '`unknown` until the first sync attempt.',
  })
  status: 'up' | 'down' | 'unknown';

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Time of the last GitHub sync attempt (null if none).',
  })
  lastSyncAt: string | null;
}

export class DependenciesStatusDto {
  @ApiProperty({ type: DatabaseStatusDto })
  database: DatabaseStatusDto;

  @ApiProperty({ type: GithubStatusDto })
  github: GithubStatusDto;
}

export class SystemStatusDto {
  @ApiProperty({
    enum: ['ONLINE', 'DEGRADED'],
    description: '`DEGRADED` if any dependency is not `up`.',
  })
  status: 'ONLINE' | 'DEGRADED';

  @ApiProperty({ example: '1.0.0' })
  version: string;

  @ApiProperty({ type: Number, description: 'Integer seconds since start.' })
  uptimeSeconds: number;

  @ApiProperty({ format: 'date-time' })
  timestamp: string;

  @ApiProperty({ type: DependenciesStatusDto })
  dependencies: DependenciesStatusDto;
}
