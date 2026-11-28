export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export function contributionLevel(count: number): ContributionLevel {
  if (count >= 10) return 4;
  if (count >= 6) return 3;
  if (count >= 3) return 2;
  if (count >= 1) return 1;
  return 0;
}
