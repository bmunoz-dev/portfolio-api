import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ContactService } from './contact.service.js';

const valid = {
  name: 'Ada',
  email: 'ada@example.com',
  message: 'Hola, me interesa tu perfil',
};

describe('ContactService', () => {
  let repo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let mailer: { sendContactNotification: ReturnType<typeof vi.fn> };
  let svc: ContactService;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    repo = {
      create: vi.fn((x) => x),
      save: vi.fn(async (x) => ({ id: 'uuid-1', ...x })),
    };
    mailer = { sendContactNotification: vi.fn().mockResolvedValue(undefined) };
    const config = { getOrThrow: vi.fn().mockReturnValue('postgres://salt') };
    svc = new ContactService(repo as any, mailer as any, config as any);
    errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stores the message and notifies by email', async () => {
    await svc.submit(valid, '1.2.3.4');
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Ada',
        ipHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(mailer.sendContactNotification).toHaveBeenCalledTimes(1);
  });

  it('silently drops honeypot submissions', async () => {
    await svc.submit(
      {
        name: 'Bot',
        email: 'b@example.com',
        message: 'buy cheap stuff now',
        website: 'http://spam',
      },
      '1.2.3.4',
    );
    expect(repo.save).not.toHaveBeenCalled();
    expect(mailer.sendContactNotification).not.toHaveBeenCalled();
  });

  it('still resolves when the mailer fails, and logs without the message body', async () => {
    mailer.sendContactNotification.mockRejectedValue(new Error('resend down'));
    await expect(svc.submit(valid, '1.2.3.4')).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.not.stringContaining(valid.message),
    );
  });

  it('throws ServiceUnavailableException when the repository fails', async () => {
    repo.save.mockRejectedValue(new Error('db down'));
    await expect(svc.submit(valid, '1.2.3.4')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(mailer.sendContactNotification).not.toHaveBeenCalled();
  });

  it('bounds the mail send to 1500 ms when the mailer never resolves', async () => {
    vi.useFakeTimers();
    mailer.sendContactNotification.mockReturnValue(new Promise(() => {}));
    let done = false;
    const p = svc.submit(valid, '1.2.3.4').then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(1499);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await p;
    expect(done).toBe(true);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = String(errorSpy.mock.calls[0][0]);
    expect(logged).toContain('uuid-1');
    expect(logged).not.toContain(valid.message);
    expect(logged).not.toContain(valid.email);
  });

  it('passes an abort signal and the message id as idempotency key to the mailer', async () => {
    await svc.submit(valid, '1.2.3.4');
    expect(mailer.sendContactNotification).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Ada' }),
      { signal: expect.any(AbortSignal), idempotencyKey: 'uuid-1' },
    );
  });

  it('logs the mailer error message but never the body, email or IP', async () => {
    mailer.sendContactNotification.mockRejectedValue(
      new Error('Resend error: rate_limit_exceeded'),
    );
    await svc.submit(valid, '1.2.3.4');
    const logged = String(errorSpy.mock.calls[0][0]);
    expect(logged).toContain('rate_limit_exceeded');
    expect(logged).not.toContain(valid.message);
    expect(logged).not.toContain(valid.email);
    expect(logged).not.toContain('1.2.3.4');
  });

  it('logs the pg error code when the database fails', async () => {
    repo.save.mockRejectedValue(
      Object.assign(new Error('conn'), { code: '57P01' }),
    );
    await expect(svc.submit(valid, '1.2.3.4')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    const logged = String(errorSpy.mock.calls[0][0]);
    expect(logged).toContain('57P01');
    expect(logged).not.toContain(valid.message);
    expect(logged).not.toContain('1.2.3.4');
  });
});
