import { ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function run(exception: unknown) {
  const json = vi.fn();
  const setHeader = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ url: '/x' }),
      getResponse: () => ({ status, setHeader }),
    }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(exception, host);
  return {
    setHeader,
    status: status.mock.calls[0][0],
    body: json.mock.calls[0][0],
  };
}

describe('AllExceptionsFilter', () => {
  it('honors the 4xx status of non-Nest errors (e.g. body-parser)', () => {
    const { status, body, setHeader } = run(
      Object.assign(new Error('too big'), { status: 413 }),
    );
    expect(status).toBe(413);
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(body).toMatchObject({
      statusCode: 413,
      error: 'Payload Too Large',
      message: 'Payload Too Large',
      path: '/x',
    });
  });

  it('maps unknown errors to 500 without leaking the message', () => {
    const { status, body } = run(new Error('secret'));
    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
  });
});
