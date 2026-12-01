import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/bootstrap.js';

describe('Profile (e2e)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;

  beforeAll(async () => {
    app = await createApp();
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /profile/whoami?lang=es returns the contract shape and caches for 5 min', async () => {
    const res = await request(server)
      .get('/profile/whoami?lang=es')
      .expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.headers['timing-allow-origin']).toBe('*');
    expect(res.body).toMatchObject({
      section: 'whoami',
      lang: 'es',
      headline: ['Bayrol Muñoz', 'Backend.'],
      data: expect.any(Object),
      updatedAt: expect.any(String),
    });
  });

  it('defaults to en when lang is missing', async () => {
    const res = await request(server).get('/profile/availability').expect(200);
    expect(res.body.headline).toEqual(['Medellín', 'Hybrid.']);
  });

  it('answers 400 for an invalid lang', async () => {
    for (const lang of ['fr', 'ES', 'es-CO']) {
      const res = await request(server)
        .get(`/profile/whoami?lang=${lang}`)
        .expect(400);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toMatchObject({
        statusCode: 400,
        path: expect.stringContaining('/profile/whoami'),
      });
    }
  });

  it('answers 404 for an unknown section', async () => {
    const res = await request(server)
      .get('/profile/secrets?lang=es')
      .expect(404);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      statusCode: 404,
      message: 'Unknown profile section: secrets',
    });
  });
});
