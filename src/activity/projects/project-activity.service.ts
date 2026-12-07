import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { contributionLevel } from '../contribution-level.js';
import {
  AREAS,
  COMMIT_TYPES,
  commitType,
  type CommitType,
  summarizeFiles,
} from './classify.js';
import type {
  ProjectActivityDto,
  ProjectActivityItemDto,
} from './dto/project-activity.dto.js';
import {
  GITHUB_REPO_CLIENT,
  type GithubRepoClient,
} from './github-repo-client.port.js';
import {
  ProjectSnapshot,
  type StoredCommit,
} from './project-snapshot.entity.js';
import { PROJECTS, type Project, TIME_ZONE, WINDOW_DAYS } from './projects.js';

const FRESH_MS = 6 * 3_600_000;
const DAY_MS = 86_400_000;
const REFRESH_WAIT_MS = 1500;
const FAILURE_COOLDOWN_MS = 5 * 60_000;
/** Commit-file requests after one refresh (enough for every commit in the window), and how many run at once. */
const BACKFILL_BUDGET = 1000;
const BACKFILL_CONCURRENCY = 4;
const TOP_LANGUAGES = 6;

type Rows = Map<string, ProjectSnapshot>;
type Refreshed = { rows: Rows; partial: boolean };

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
/** `YYYY-MM-DD` of an instant in TIME_ZONE. */
const dayKey = (d: Date) => dayKeyFormat.format(d);

/**
 * Commits per project for the About section, cached like /activity: 6 h fresh,
 * an old copy served with `stale: true` when GitHub fails, 503 only when there
 * is nothing stored. A commit's files are fetched once, in the background.
 */
@Injectable()
export class ProjectActivityService {
  private readonly logger = new Logger(ProjectActivityService.name);
  private inFlight: Promise<Refreshed> | null = null;
  private backfilling: Promise<void> | null = null;
  /** When the last background file fetch ended; a read waits FAILURE_COOLDOWN_MS after it to start another. */
  private backfillEndedAt: number | null = null;
  private failedAt: number | null = null;

  constructor(
    @InjectRepository(ProjectSnapshot)
    private readonly repo: Repository<ProjectSnapshot>,
    @Inject(GITHUB_REPO_CLIENT) private readonly github: GithubRepoClient,
    private readonly config: ConfigService,
  ) {}

  /** The background file fetch currently running, if any; never rejects. */
  pendingBackfill(): Promise<void> {
    return this.backfilling ?? Promise.resolve();
  }

  async getProjects(now: Date = new Date()): Promise<ProjectActivityDto> {
    let rows: Rows;
    try {
      rows = await this.readRows();
    } catch (err) {
      this.logger.error(
        `Failed to read the project snapshots: ${err instanceof Error ? err.name : 'UnknownError'}`,
      );
      throw new ServiceUnavailableException('Service temporarily unavailable');
    }
    const fresh = PROJECTS.every((p) => {
      const row = rows.get(p.id);
      return row && now.getTime() - row.fetchedAt.getTime() < FRESH_MS;
    });
    if (fresh) {
      this.resumeBackfill(rows);
      return this.toDto(rows, false, now);
    }
    if (rows.size > 0) {
      // Old or partial copy: never make the caller wait for GitHub beyond the budget.
      if (this.inCooldown()) {
        this.resumeBackfill(rows);
        return this.toDto(rows, true, now);
      }
      const done = await this.waitBriefly(this.startRefresh(now));
      return done
        ? this.toDto(done.rows, done.partial, now)
        : this.toDto(rows, true, now);
    }
    try {
      const done = await this.startRefresh(now);
      return this.toDto(done.rows, done.partial, now);
    } catch (err) {
      this.logger.warn(`Project refresh failed: ${errMsg(err)}`);
      throw new ServiceUnavailableException(
        'Project activity is not available yet',
      );
    }
  }

  private async readRows(): Promise<Rows> {
    return new Map((await this.repo.find()).map((r) => [r.id, r]));
  }

  private inCooldown(): boolean {
    return (
      this.failedAt !== null && Date.now() - this.failedAt < FAILURE_COOLDOWN_MS
    );
  }

  /** Deduped: concurrent callers share one refresh. */
  private startRefresh(now: Date): Promise<Refreshed> {
    this.inFlight ??= this.refresh(now).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async waitBriefly(
    refresh: Promise<Refreshed>,
  ): Promise<Refreshed | null> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        refresh.catch((err: unknown) => {
          this.logger.warn(`Project refresh failed: ${errMsg(err)}`);
          return null;
        }),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), REFRESH_WAIT_MS);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async refresh(now: Date): Promise<Refreshed> {
    const prev = await this.readRows();
    const results = await Promise.allSettled(
      PROJECTS.map((p) => this.refreshProject(p, prev.get(p.id), now)),
    );
    const rows: Rows = new Map(prev);
    const failures: unknown[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') rows.set(PROJECTS[i].id, r.value);
      else failures.push(r.reason);
    });
    if (failures.length) {
      this.failedAt = Date.now();
      for (const f of failures)
        this.logger.warn(`Project refresh failed: ${errMsg(f)}`);
    } else {
      this.failedAt = null;
    }
    if (failures.length === PROJECTS.length) throw failures[0];
    this.startBackfill();
    return { rows, partial: failures.length > 0 };
  }

  private async refreshProject(
    project: Project,
    prev: ProjectSnapshot | undefined,
    now: Date,
  ): Promise<ProjectSnapshot> {
    const [start] = this.windowKeys(now);
    const since = new Date(Date.parse(`${start}T00:00:00Z`) - DAY_MS);
    const raw = await this.github.fetchHistory(project.repo, since);
    const mine = this.authors();
    const known = new Map(
      (prev?.payload.commits ?? []).flatMap((c) =>
        c.files ? [[c.sha, c.files] as const] : [],
      ),
    );
    const commits: StoredCommit[] = raw
      .filter(
        (c) =>
          (c.authorEmail !== null &&
            mine.emails.has(c.authorEmail.toLowerCase())) ||
          (c.authorLogin !== null &&
            mine.logins.has(c.authorLogin.toLowerCase())),
      )
      .map((c) => {
        const files = known.get(c.sha);
        return {
          sha: c.sha,
          at: c.at,
          type: commitType(c.headline),
          additions: c.additions,
          deletions: c.deletions,
          ...(files ? { files } : {}),
        };
      });
    return this.repo.save({
      id: project.id,
      payload: { commits },
      fetchedAt: now,
    });
  }

  /**
   * Who counts as me: an author email in COMMIT_AUTHOR_EMAILS, or a GitHub account in GITHUB_USERNAME or
   * COMMIT_AUTHOR_LOGINS (which also catches noreply and squash-merge commits GitHub links to the account).
   */
  private authors(): { emails: Set<string>; logins: Set<string> } {
    const list = (key: string) =>
      (this.config.get<string>(key) ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    return {
      emails: new Set(list('COMMIT_AUTHOR_EMAILS')),
      logins: new Set([
        ...list('GITHUB_USERNAME'),
        ...list('COMMIT_AUTHOR_LOGINS'),
      ]),
    };
  }

  /**
   * A backfill cut short (a restart, a deploy) would otherwise wait for the next refresh, up to 6 h: a read that
   * finds commits without files starts it again, at most once per cooldown so a commit GitHub never answers for
   * does not cost a request on every visit.
   */
  private resumeBackfill(rows: Rows): void {
    if (this.backfilling) return;
    if (
      this.backfillEndedAt !== null &&
      Date.now() - this.backfillEndedAt < FAILURE_COOLDOWN_MS
    )
      return;
    const missing = [...rows.values()].some((r) =>
      r.payload.commits.some((c) => !c.files),
    );
    if (missing) this.startBackfill();
  }

  private startBackfill(): void {
    this.backfilling ??= this.backfill()
      .catch((err: unknown) =>
        this.logger.warn(`Commit file backfill failed: ${errMsg(err)}`),
      )
      .finally(() => {
        this.backfilling = null;
        this.backfillEndedAt = Date.now();
      });
  }

  /** Fetches the files of commits that lack them, a bounded batch per round. */
  private async backfill(): Promise<void> {
    let budget = BACKFILL_BUDGET;
    for (const project of PROJECTS) {
      if (budget <= 0) return;
      const row = await this.repo.findOneBy({ id: project.id });
      const missing = (row?.payload.commits ?? [])
        .filter((c) => !c.files)
        .slice(0, budget);
      if (!missing.length) continue;
      budget -= missing.length;
      const found = new Map<string, StoredCommit['files']>();
      let failed = 0;
      await mapLimit(missing, BACKFILL_CONCURRENCY, async (c) => {
        try {
          found.set(
            c.sha,
            summarizeFiles(
              await this.github.fetchCommitFiles(project.repo, c.sha),
            ),
          );
        } catch {
          failed++;
        }
      });
      if (failed) {
        this.logger.warn(
          `Could not read the files of ${failed} commits of ${project.id}`,
        );
      }
      if (!found.size) continue;
      // Re-read: a refresh may have saved this row while the files were loading.
      const latest = await this.repo.findOneBy({ id: project.id });
      if (!latest) continue;
      latest.payload = {
        commits: latest.payload.commits.map((c) =>
          c.files || !found.has(c.sha) ? c : { ...c, files: found.get(c.sha) },
        ),
      };
      await this.repo.save(latest);
    }
  }

  /** The WINDOW_DAYS day keys ending on today in TIME_ZONE, oldest first. */
  private windowKeys(now: Date): string[] {
    const today = Date.parse(`${dayKey(now)}T00:00:00Z`);
    return Array.from({ length: WINDOW_DAYS }, (_, i) =>
      new Date(today - (WINDOW_DAYS - 1 - i) * DAY_MS)
        .toISOString()
        .slice(0, 10),
    );
  }

  private toDto(rows: Rows, stale: boolean, now: Date): ProjectActivityDto {
    const keys = this.windowKeys(now);
    const index = new Map(keys.map((k, i) => [k, i]));
    const projects = PROJECTS.flatMap((p): ProjectActivityItemDto[] => {
      const row = rows.get(p.id);
      return row ? [this.project(p, row, keys, index)] : [];
    });
    const oldest = Math.min(
      ...[...rows.values()].map((r) => r.fetchedAt.getTime()),
    );
    return {
      windowDays: WINDOW_DAYS,
      projects,
      fetchedAt: new Date(
        Number.isFinite(oldest) ? oldest : now.getTime(),
      ).toISOString(),
      stale,
    };
  }

  private project(
    p: Project,
    row: ProjectSnapshot,
    keys: string[],
    index: Map<string, number>,
  ): ProjectActivityItemDto {
    const counts = keys.map(() => 0);
    const types = Object.fromEntries(COMMIT_TYPES.map((t) => [t, 0])) as Record<
      CommitType,
      number
    >;
    const areas = AREAS.map(() => 0);
    const langs: Record<string, number> = {};
    let additions = 0;
    let deletions = 0;
    let detailed = 0;
    let last: string | null = null;
    for (const c of row.payload.commits) {
      const i = index.get(dayKey(new Date(c.at)));
      if (i === undefined) continue;
      counts[i]++;
      types[c.type]++;
      if (!last || c.at > last) last = c.at;
      if (c.files) {
        detailed++;
        additions += c.files.additions;
        deletions += c.files.deletions;
        c.files.areas.forEach((n, j) => (areas[j] += n));
        for (const [ext, n] of Object.entries(c.files.langs))
          langs[ext] = (langs[ext] ?? 0) + n;
      } else {
        additions += c.additions;
        deletions += c.deletions;
      }
    }
    return {
      id: p.id,
      repo: p.repo,
      commits: sum(counts),
      lastCommitAt: last,
      additions,
      deletions,
      days: keys.map((date, i) => ({
        date,
        count: counts[i],
        level: contributionLevel(counts[i]),
      })),
      types,
      areas: {
        code: areas[0],
        tests: areas[1],
        docs: areas[2],
        styles: areas[3],
        config: areas[4],
      },
      languages: Object.entries(langs)
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, TOP_LANGUAGES)
        .map(([ext, lines]) => ({ ext, lines })),
      detailedCommits: detailed,
    };
  }
}

const sum = (xs: number[]) => xs.reduce((s, n) => s + n, 0);

async function mapLimit<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await fn(items[next++]);
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
