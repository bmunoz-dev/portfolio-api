import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FileChange } from './classify.js';
import type { GithubRepoClient, RawCommit } from './github-repo-client.port.js';

const GRAPHQL = 'https://api.github.com/graphql';
const REST = 'https://api.github.com';
const TIMEOUT_MS = 8000;
/** 100 commits a page; enough for a very busy 16 weeks. */
const MAX_PAGES = 20;

const HISTORY_QUERY = `query($owner: String!, $name: String!, $since: GitTimestamp!, $after: String) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef {
      target {
        ... on Commit {
          history(first: 100, since: $since, after: $after) {
            pageInfo { hasNextPage endCursor }
            nodes { oid authoredDate messageHeadline additions deletions author { email user { login } } parents { totalCount } }
          }
        }
      }
    }
  }
}`;

type History = {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: {
    oid: string;
    authoredDate: string;
    messageHeadline: string;
    additions: number;
    deletions: number;
    author: { email: string | null; user: { login: string } | null } | null;
    parents: { totalCount: number };
  }[];
};

type HistoryPage = {
  errors?: { message: string }[];
  data?: {
    repository: {
      defaultBranchRef: { target: { history?: History } } | null;
    } | null;
  };
};

type CommitBody = {
  files?: { filename: string; additions: number; deletions: number }[];
};

@Injectable()
export class GithubRepoHttpClient implements GithubRepoClient {
  constructor(private readonly config: ConfigService) {}

  async fetchHistory(repo: string, since: Date): Promise<RawCommit[]> {
    const [owner, name] = repo.split('/');
    const out: RawCommit[] = [];
    let after: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const body: HistoryPage = await this.request<HistoryPage>(GRAPHQL, {
        method: 'POST',
        body: JSON.stringify({
          query: HISTORY_QUERY,
          variables: { owner, name, since: since.toISOString(), after },
        }),
      });
      if (body.errors?.length) {
        throw new Error(
          `GitHub GraphQL errors: ${body.errors.map((e) => e.message).join('; ')}`,
        );
      }
      const history: History | null =
        body.data?.repository?.defaultBranchRef?.target.history ?? null;
      if (!history) throw new Error(`GitHub returned no history for ${repo}`);
      for (const n of history.nodes) {
        // A merge repeats the lines of the commits it brings in.
        if (n.parents.totalCount > 1) continue;
        out.push({
          sha: n.oid,
          at: n.authoredDate,
          headline: n.messageHeadline,
          additions: n.additions,
          deletions: n.deletions,
          authorEmail: n.author?.email ?? null,
          authorLogin: n.author?.user?.login ?? null,
        });
      }
      if (!history.pageInfo.hasNextPage) break;
      after = history.pageInfo.endCursor;
    }
    return out;
  }

  async fetchCommitFiles(repo: string, sha: string): Promise<FileChange[]> {
    const body = await this.request<CommitBody>(
      `${REST}/repos/${repo}/commits/${sha}`,
      { method: 'GET' },
    );
    return (body.files ?? []).map((f) => ({
      path: f.filename,
      additions: f.additions,
      deletions: f.deletions,
    }));
  }

  private async request<T>(url: string, init: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          Authorization: `bearer ${this.config.getOrThrow<string>('GITHUB_TOKEN')}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'portfolio-api',
        },
      });
      if (!res.ok) throw new Error(`GitHub responded with HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      if (controller.signal.aborted) {
        throw new Error(`GitHub timed out after ${TIMEOUT_MS} ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
