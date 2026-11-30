import { ResendMailer } from './resend.mailer.js';

const send = vi.fn();
vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(function () {
    return { emails: { send } };
  }),
}));

const config = {
  getOrThrow: vi.fn(
    (key: string) =>
      ({
        RESEND_API_KEY: 're_test',
        CONTACT_FROM_EMAIL: 'from@example.com',
        CONTACT_TO_EMAIL: 'to@example.com',
      })[key],
  ),
};
const msg = {
  name: 'Ada',
  email: 'ada@example.com',
  message: 'Hola, me interesa tu perfil',
};

describe('ResendMailer', () => {
  beforeEach(() => send.mockReset());

  it('sends from and to the configured addresses, replying to the visitor', async () => {
    send.mockResolvedValue({ data: { id: 'e1' }, error: null });
    await new ResendMailer(config as any).sendContactNotification(msg);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'from@example.com',
        to: 'to@example.com',
        replyTo: 'ada@example.com',
      }),
      {},
    );
    // HTML in the portfolio's look, plus a plain-text part for clients without HTML.
    const sent = send.mock.calls[0][0];
    expect(sent.html).toContain('RESPONDER A ADA');
    expect(sent.text).toContain('Ada <ada@example.com>');
  });

  it("surfaces Resend's reason, not just the error name", async () => {
    send.mockResolvedValue({
      data: null,
      error: {
        name: 'validation_error',
        message:
          'The example.com domain is not verified. Please, add and verify your domain on https://resend.com/domains',
      },
    });
    await expect(
      new ResendMailer(config as any).sendContactNotification(msg),
    ).rejects.toThrow(
      'Resend error: validation_error: The example.com domain is not verified.',
    );
  });
});
