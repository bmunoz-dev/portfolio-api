import { ApiProperty } from '@nestjs/swagger';

export class ActivityDayDto {
  @ApiProperty({ example: '2026-11-27', description: 'UTC calendar day.' })
  date!: string;

  @ApiProperty({ minimum: 0 })
  count!: number;

  @ApiProperty({
    enum: [0, 1, 2, 3, 4],
    description: '0 = none, 1 = 1-2, 2 = 3-5, 3 = 6-9, 4 = 10 or more.',
  })
  level!: 0 | 1 | 2 | 3 | 4;
}

export class ActivityDto {
  @ApiProperty()
  username!: string;

  @ApiProperty({ description: 'Sum of days[].count.' })
  totalContributions!: number;

  /** Exactly 112 days, oldest first, ending today (UTC). */
  @ApiProperty({
    type: [ActivityDayDto],
    description: 'Exactly 112 days, oldest first, ending today (UTC).',
  })
  days!: ActivityDayDto[];

  /** ISO 8601 time of the GitHub fetch that produced this snapshot. */
  @ApiProperty({
    format: 'date-time',
    description: 'Time of the GitHub fetch that produced this snapshot.',
  })
  fetchedAt!: string;

  @ApiProperty({
    description: 'True if older than 6 h and the refresh failed.',
  })
  stale!: boolean;
}
