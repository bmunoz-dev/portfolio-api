import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { GithubClient } from './github-client.port.js';

const ENDPOINT = 'https://api.github.com/graphql';
const TIMEOUT_MS = 8000;

const QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

type GraphqlResponse = {
  errors?: { message: string }[];
  data?: {
    user: {
      contributionsCollection: {
        contributionCalendar: {
          weeks: {
            contributionDays: { date: string; contributionCount: number }[];
          }[];
        };
      };
    } | null;
  };
};

@Injectable()
export class GithubGraphqlClient implements GithubClient {
  constructor(private readonly config: ConfigService) {}

  async fetchContributionDays(
    username: string,
    from: Date,
    to: Date,
  ): Promise<{ date: string; count: number }[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `bearer ${this.config.getOrThrow<string>('GITHUB_TOKEN')}`,
          'Content-Type': 'application/json',
          'User-Agent': 'portfolio-api',
        },
        body: JSON.stringify({
          query: QUERY,
          variables: {
            login: username,
            from: from.toISOString(),
            to: to.toISOString(),
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`GitHub GraphQL responded with HTTP ${res.status}`);
      }
      const body = (await res.json()) as GraphqlResponse;
      if (body.errors?.length) {
        throw new Error(
          `GitHub GraphQL errors: ${body.errors.map((e) => e.message).join('; ')}`,
        );
      }
      const weeks =
        body.data?.user?.contributionsCollection.contributionCalendar.weeks;
      if (!weeks) throw new Error('GitHub GraphQL returned no calendar');
      return weeks.flatMap((w) =>
        w.contributionDays.map((d) => ({
          date: d.date,
          count: d.contributionCount,
        })),
      );
    } catch (err) {
      if (controller.signal.aborted) {
        throw new Error(`GitHub GraphQL timed out after ${TIMEOUT_MS} ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
