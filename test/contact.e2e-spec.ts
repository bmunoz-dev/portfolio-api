import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { MAILER } from '../src/contact/mailer/mailer.port.js';
import { ContactMessage } from '../src/contact/entities/contact-message.entity.js';

const valid = {
  name: 'Ada',
  email: 'ada@example.com',
  message: 'Hola, me interesa tu perfil',
};

describe('Contact (e2e)', () => {
  let app: INestApplication;
  let repo: Repository<ContactMessage>;
  const mailer = { sendContactNotification: vi.fn() };

  // A fresh app per test also resets the in-memory throttler storage.
  beforeEach(async () => {
    mailer.sendContactNotification.mockReset().mockResolvedValue(undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAILER)
      .useValue(mailer)
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    repo = app.get(getRepositoryToken(ContactMessage));
    await repo.query('TRUNCATE TABLE contact_messages');
  });

  afterEach(async () => {
    await app.close();
  });

  it('202 and persists a valid message', async () => {
    await request(app.getHttpServer())
      .post('/contact')
      .send(valid)
      .expect(202, { received: true });
    expect(await repo.count()).toBe(1);
    expect(mailer.sendContactNotification).toHaveBeenCalledTimes(1);
  });

  it('202 but stores and sends nothing for honeypot submissions', async () => {
    await request(app.getHttpServer())
      .post('/contact')
      .send({ ...valid, website: 'http://spam' })
      .expect(202, { received: true });
    expect(await repo.count()).toBe(0);
    expect(mailer.sendContactNotification).not.toHaveBeenCalled();
  });

  it('202 and stores the message when the mailer fails', async () => {
    mailer.sendContactNotification.mockRejectedValue(new Error('resend down'));
    await request(app.getHttpServer())
      .post('/contact')
      .send(valid)
      .expect(202, { received: true });
    expect(await repo.count()).toBe(1);
  });

  it('400 with field messages on invalid input', async () => {
    const res = await request(app.getHttpServer())
      .post('/contact')
      .send({ name: 'A', email: 'x', message: 'short' })
      .expect(400);
    expect(res.body.message).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/name/),
        expect.stringMatching(/email/),
        expect.stringMatching(/message/),
      ]),
    );
  });

  it('429 on the 4th request within the window', async () => {
    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer())
        .post('/contact')
        .send(valid)
        .expect(202);
    }
    await request(app.getHttpServer()).post('/contact').send(valid).expect(429);
  });

  describe('when the database fails', () => {
    let failingApp: INestApplication;

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(MAILER)
        .useValue(mailer)
        .overrideProvider(getRepositoryToken(ContactMessage))
        .useValue({
          create: (x: unknown) => x,
          save: vi.fn().mockRejectedValue(new Error('db down')),
        })
        .compile();
      failingApp = configureApp(moduleRef.createNestApplication());
      await failingApp.init();
    });

    afterEach(async () => {
      await failingApp.close();
    });

    it('503 with the standard error shape and no email sent', async () => {
      const res = await request(failingApp.getHttpServer())
        .post('/contact')
        .send(valid)
        .expect(503);
      expect(res.body).toEqual({
        statusCode: 503,
        error: expect.any(String),
        message: expect.any(String),
        path: '/contact',
        timestamp: expect.any(String),
      });
      expect(mailer.sendContactNotification).not.toHaveBeenCalled();
    });
  });
});
