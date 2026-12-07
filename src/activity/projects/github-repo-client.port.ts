import type { FileChange } from './classify.js';

export const GITHUB_REPO_CLIENT = Symbol('GITHUB_REPO_CLIENT');

/** One commit of a repository's default branch, as GitHub returns it. */
export type RawCommit = {
  sha: string;
  /** Authored date, ISO 8601. */
  at: string;
  /** First line of the message: read for its type, then dropped. */
  headline: string;
  additions: number;
  deletions: number;
  authorEmail: string | null;
  /** The GitHub account the author email belongs to, when GitHub can tell. */
  authorLogin: string | null;
};

export interface GithubRepoClient {
  /** Default-branch commits authored since `since`, newest first, merges left out. */
  fetchHistory(repo: string, since: Date): Promise<RawCommit[]>;
  /** The files one commit changed. */
  fetchCommitFiles(repo: string, sha: string): Promise<FileChange[]>;
}
