import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp, createApp } from '../src/bootstrap.js';
import { DatabaseHealth } from '../src/database/database.health.js';

describe('Status (e2e)', () => {
  describe('with a healthy database', () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await createApp();
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /status returns the contract shape', async () => {
      const res = await request(app.getHttpServer()).get('/status').expect(200);
      expect(res.body).toMatchObject({
        status: expect.stringMatching(/ONLINE|DEGRADED/),
        version: expect.any(String),
        uptimeSeconds: expect.any(Number),
        timestamp: expect.any(String),
        dependencies: {
          database: { status: 'up', latencyMs: expect.any(Number) },
          github: { status: 'unknown', lastSyncAt: null },
        },
      });
    });
  });

  describe('with a hanging database', () => {
    let app: INestApplication;

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(DatabaseHealth)
        .useValue(
          new DatabaseHealth({ query: () => new Promise(() => {}) } as any),
        )
        .compile();
      app = configureApp(moduleRef.createNestApplication());
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /status answers DEGRADED within 2 s when the database is down', async () => {
      const res = await request(app.getHttpServer())
        .get('/status')
        .timeout(2000)
        .expect(200);
      expect(res.body.dependencies.database).toEqual({
        status: 'down',
        latencyMs: null,
      });
      expect(res.body.status).toBe('DEGRADED');
    });
  });
});
