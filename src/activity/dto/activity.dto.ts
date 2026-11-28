export class ActivityDayDto {
  date!: string;
  count!: number;
  level!: 0 | 1 | 2 | 3 | 4;
}

export class ActivityDto {
  username!: string;
  totalContributions!: number;
  /** Exactly 112 days, oldest first, ending today (UTC). */
  days!: ActivityDayDto[];
  /** ISO 8601 time of the GitHub fetch that produced this snapshot. */
  fetchedAt!: string;
  stale!: boolean;
}
