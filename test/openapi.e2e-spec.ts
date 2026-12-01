import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { MAILER } from '../src/contact/mailer/mailer.port.js';

describe('OpenAPI, CORS and headers (e2e)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;

  beforeAll(async () => {
    process.env.REPO_URL = 'https://github.com/someone/portfolio-api';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue({ sendContactNotification: vi.fn() })
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    delete process.env.REPO_URL;
    await app.close();
  });

  it('documents the four public endpoints', async () => {
    const { body } = await request(server).get('/docs-json').expect(200);
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining(['/status', '/contact', '/activity', '/profile/{section}']),
    );
    expect(body.paths['/contact'].post.responses).toHaveProperty('429');
  });

  it('documents the profile endpoint responses', async () => {
    const { body } = await request(server).get('/docs-json').expect(200);
    expect(
      Object.keys(body.paths['/profile/{section}'].get.responses).sort(),
    ).toEqual(['200', '400', '404', '429']);
  });

  it('has title, version and description with the source link', async () => {
    const { body } = await request(server).get('/docs-json').expect(200);
    expect(body.info.title).toBe('Portfolio API');
    expect(body.info.version).toEqual(expect.any(String));
    expect(body.info.description).toBe(
      'Public API behind the portfolio. Source: https://github.com/someone/portfolio-api',
    );
  });

  it('documents every response code of the contract', async () => {
    const { body } = await request(server).get('/docs-json').expect(200);
    expect(Object.keys(body.paths['/contact'].post.responses).sort()).toEqual([
      '202',
      '400',
      '429',
      '503',
    ]);
    expect(Object.keys(body.paths['/status'].get.responses).sort()).toEqual([
      '200',
      '429',
    ]);
    expect(Object.keys(body.paths['/activity'].get.responses).sort()).toEqual([
      '200',
      '429',
      '503',
    ]);
    const err = body.components.schemas.ErrorResponseDto;
    expect(Object.keys(err.properties).sort()).toEqual(
      ['error', 'message', 'path', 'statusCode', 'timestamp'].sort(),
    );
    expect(body.paths['/contact'].post.responses['429'].content).toBeDefined();
  });

  it('documents unions as enums and nullable fields', async () => {
    const { body } = await request(server).get('/docs-json').expect(200);
    const s = body.components.schemas;
    expect(s.SystemStatusDto.properties.status.enum).toEqual([
      'ONLINE',
      'DEGRADED',
    ]);
    expect(s.DatabaseStatusDto.properties.status.enum).toEqual(['up', 'down']);
    expect(s.GithubStatusDto.properties.status.enum).toEqual([
      'up',
      'down',
      'unknown',
    ]);
    expect(s.DatabaseStatusDto.properties.latencyMs.nullable).toBe(true);
    expect(s.GithubStatusDto.properties.lastSyncAt.nullable).toBe(true);
    expect(s.ActivityDayDto.properties.level.enum).toEqual([0, 1, 2, 3, 4]);
    expect(Object.keys(s.CreateContactDto.properties).sort()).toEqual([
      'email',
      'message',
      'name',
      'website',
    ]);
    expect(s.CreateContactDto.required.sort()).toEqual([
      'email',
      'message',
      'name',
    ]);
  });

  it('serves the Swagger UI under helmet', async () => {
    const res = await request(server).get('/docs').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows CORS only for configured origins', async () => {
    const ok = await request(server)
      .get('/status')
      .set('Origin', 'http://localhost:3000');
    expect(ok.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    const bad = await request(server)
      .get('/status')
      .set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sends helmet security headers', async () => {
    const res = await request(server).get('/status');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('TRUST_PROXY (e2e)', () => {
  let app: INestApplication;
  const valid = {
    name: 'Ada',
    email: 'ada@example.com',
    message: 'Hola, me interesa tu perfil',
  };

  beforeAll(async () => {
    process.env.TRUST_PROXY = '1';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue({ sendContactNotification: vi.fn() })
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    delete process.env.TRUST_PROXY;
    await app.close();
  });

  it('rate-limits each forwarded client IP independently', async () => {
    const post = (ip: string) =>
      request(app.getHttpServer())
        .post('/contact')
        .set('X-Forwarded-For', ip)
        .send(valid);
    for (let i = 0; i < 3; i++) await post('203.0.113.1').expect(202);
    await post('203.0.113.1').expect(429);
    await post('203.0.113.2').expect(202);
  });
});
