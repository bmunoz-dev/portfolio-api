import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { CommitType, FileSummary } from './classify.js';

/** What is kept of one commit: no message, no scope, no author. */
export type StoredCommit = {
  /** Only used to fetch a commit's files once. Never returned. */
  sha: string;
  /** Authored date, ISO 8601. */
  at: string;
  type: CommitType;
  /** Totals as GitHub reports them, used until `files` arrives. */
  additions: number;
  deletions: number;
  files?: FileSummary;
};

@Entity({ name: 'project_snapshots' })
export class ProjectSnapshot {
  /** Project id from PROJECTS. */
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Column({ type: 'jsonb' })
  payload!: { commits: StoredCommit[] };

  @Column({ name: 'fetched_at', type: 'timestamptz' })
  fetchedAt!: Date;
}
