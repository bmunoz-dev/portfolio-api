export const GITHUB_CLIENT = Symbol('GITHUB_CLIENT');

export interface GithubClient {
  fetchContributionDays(
    username: string,
    from: Date,
    to: Date,
  ): Promise<{ date: string; count: number }[]>;
}
