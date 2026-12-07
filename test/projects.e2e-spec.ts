import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { GITHUB_REPO_CLIENT } from '../src/activity/projects/github-repo-client.port.js';
import { ProjectActivityService } from '../src/activity/projects/project-activity.service.js';
import { ProjectSnapshot } from '../src/activity/projects/project-snapshot.entity.js';
import { PROJECTS } from '../src/activity/projects/projects.js';

const commit = (sha: string, email: string, login: string | null = null) => ({
  sha,
  at: new Date(Date.now() - 3_600_000).toISOString(),
  headline: 'feat(secret-scope): a private message',
  additions: 5,
  deletions: 1,
  authorEmail: email,
  authorLogin: login,
});

describe('Project activity (e2e)', () => {
  let app: INestApplication;
  let repo: Repository<ProjectSnapshot>;
  const github = { fetchHistory: vi.fn(), fetchCommitFiles: vi.fn() };

  beforeEach(async () => {
    github.fetchHistory.mockReset().mockResolvedValue([
      commit('aaa111', 'me@example.com'),
      commit('bbb222', 'someone@else.com'),
      // A squash merge on github.com: noreply email, linked to GITHUB_USERNAME of .env.test.
      commit('ccc333', '1+test-user@users.noreply.github.com', 'test-user'),
    ]);
    github.fetchCommitFiles
      .mockReset()
      .mockResolvedValue([{ path: 'src/a.ts', additions: 5, deletions: 1 }]);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GITHUB_REPO_CLIENT)
      .useValue(github)
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    repo = app.get(getRepositoryToken(ProjectSnapshot));
    await repo.query('TRUNCATE TABLE project_snapshots');
  });

  afterEach(async () => {
    await app.get(ProjectActivityService).pendingBackfill();
    await repo.query('TRUNCATE TABLE project_snapshots');
    await app.close();
  });

  it('GET /activity/projects returns my commits per project and no message or hash', async () => {
    const res = await request(app.getHttpServer())
      .get('/activity/projects')
      .expect(200);
    expect(res.body).toMatchObject({
      windowDays: 112,
      fetchedAt: expect.any(String),
      stale: false,
    });
    expect(res.body.projects.map((p: { id: string }) => p.id)).toEqual(
      PROJECTS.map((p) => p.id),
    );
    const p = res.body.projects[0];
    expect(p.commits).toBe(2);
    expect(p.days).toHaveLength(112);
    expect(p.types.feat).toBe(2);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('private message');
    expect(text).not.toContain('secret-scope');
    expect(text).not.toContain('aaa111');
  });

  it('stores the files of each commit once, in the background', async () => {
    await request(app.getHttpServer()).get('/activity/projects').expect(200);
    await app.get(ProjectActivityService).pendingBackfill();
    const row = await repo.findOneByOrFail({ id: PROJECTS[0].id });
    expect(row.payload.commits[0].files).toMatchObject({
      areas: [5, 0, 0, 0, 0],
    });
    expect(JSON.stringify(row.payload)).not.toContain('private message');
  });

  it('serves the stored copy with stale:true when GitHub later fails', async () => {
    for (const p of PROJECTS) {
      await repo.save({
        id: p.id,
        payload: { commits: [] },
        fetchedAt: new Date(Date.now() - 7 * 3_600_000),
      });
    }
    github.fetchHistory.mockRejectedValue(new Error('rate limited'));
    const res = await request(app.getHttpServer())
      .get('/activity/projects')
      .expect(200);
    expect(res.body.stale).toBe(true);
  });

  it('503 when nothing is stored and GitHub fails', async () => {
    github.fetchHistory.mockRejectedValue(new Error('down'));
    await request(app.getHttpServer()).get('/activity/projects').expect(503);
  });
});
