import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { ActivitySnapshot } from '../src/activity/entities/activity-snapshot.entity.js';
import { GITHUB_CLIENT } from '../src/activity/github/github-client.port.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';

const fakeDays = () =>
  Array.from({ length: 112 }, (_, i) => ({
    date: new Date(Date.now() - (111 - i) * 86_400_000)
      .toISOString()
      .slice(0, 10),
    count: i % 12,
  }));

describe('Activity (e2e)', () => {
  let app: INestApplication;
  let repo: Repository<ActivitySnapshot>;
  const github = { fetchContributionDays: vi.fn() };

  beforeEach(async () => {
    github.fetchContributionDays.mockReset().mockResolvedValue(fakeDays());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GITHUB_CLIENT)
      .useValue(github)
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    repo = app.get(getRepositoryToken(ActivitySnapshot));
    await repo.query('TRUNCATE TABLE activity_snapshots');
  });

  afterEach(async () => {
    await repo.query('TRUNCATE TABLE activity_snapshots');
    await app.close();
  });

  it('GET /activity returns the contract and /status reports github up', async () => {
    const res = await request(app.getHttpServer()).get('/activity').expect(200);
    expect(res.body).toMatchObject({
      username: 'test-user',
      totalContributions: expect.any(Number),
      fetchedAt: expect.any(String),
      stale: false,
    });
    expect(res.body.days).toHaveLength(112);
    expect(res.body.days[0]).toEqual({
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      count: expect.any(Number),
      level: expect.any(Number),
    });
    const s = await request(app.getHttpServer()).get('/status').expect(200);
    expect(s.body.dependencies.github).toEqual({
      status: 'up',
      lastSyncAt: expect.any(String),
    });
  });

  it('serves the stored snapshot with stale:true when GitHub later fails, never 5xx', async () => {
    await repo.save({
      id: 'github',
      payload: fakeDays(),
      fetchedAt: new Date(Date.now() - 7 * 3_600_000),
    });
    github.fetchContributionDays.mockRejectedValue(new Error('rate limited'));
    const res = await request(app.getHttpServer()).get('/activity').expect(200);
    expect(res.body.stale).toBe(true);
    const s = await request(app.getHttpServer()).get('/status').expect(200);
    expect(s.body.dependencies.github.status).toBe('down');
  });

  it('503 when there is no snapshot and GitHub fails', async () => {
    github.fetchContributionDays.mockRejectedValue(new Error('down'));
    await request(app.getHttpServer()).get('/activity').expect(503);
  });
});
