import { GithubGraphqlClient } from './github-graphql.client.js';

const TOKEN = 'ghp_super_secret_token';
const FROM = new Date('2026-08-08T00:00:00.000Z');
const TO = new Date('2026-11-27T12:00:00.000Z');

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const calendar = (weeks: unknown) => ({
  data: {
    user: { contributionsCollection: { contributionCalendar: { weeks } } },
  },
});

describe('GithubGraphqlClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const client = new GithubGraphqlClient({
    getOrThrow: () => TOKEN,
  } as any);
  const run = () => client.fetchContributionDays('octo', FROM, TO);

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('flattens weeks into days and sends bearer auth and variables', async () => {
    fetchMock.mockResolvedValue(
      json(
        calendar([
          {
            contributionDays: [
              { date: '2026-11-25', contributionCount: 2 },
              { date: '2026-11-26', contributionCount: 0 },
            ],
          },
          { contributionDays: [{ date: '2026-11-27', contributionCount: 7 }] },
        ]),
      ),
    );
    await expect(run()).resolves.toEqual([
      { date: '2026-11-25', count: 2 },
      { date: '2026-11-26', count: 0 },
      { date: '2026-11-27', count: 7 },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/graphql');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(`bearer ${TOKEN}`);
    expect(JSON.parse(init.body).variables).toEqual({
      login: 'octo',
      from: FROM.toISOString(),
      to: TO.toISOString(),
    });
  });

  it('clears its timer after success', async () => {
    fetchMock.mockResolvedValue(json(calendar([])));
    await run();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('throws on a non-2xx response without leaking the token', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Bad credentials' }, 401));
    const err = await run().catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain('401');
    expect((err as Error).message).not.toContain(TOKEN);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('throws on GraphQL errors', async () => {
    fetchMock.mockResolvedValue(
      json({ errors: [{ message: 'rate limited' }] }),
    );
    const err = await run().catch((e: Error) => e);
    expect((err as Error).message).toContain('rate limited');
    expect((err as Error).message).not.toContain(TOKEN);
  });

  it('throws when the user is null', async () => {
    fetchMock.mockResolvedValue(json({ data: { user: null } }));
    await expect(run()).rejects.toThrow(/no calendar/);
  });

  it('throws when the calendar is missing', async () => {
    fetchMock.mockResolvedValue(
      json({ data: { user: { contributionsCollection: {} } } }),
    );
    await expect(run()).rejects.toThrow();
  });

  it('aborts a hanging fetch after 8000 ms and rejects', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const result = run().catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(7999);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const err = await result;
    expect((err as Error).message).toContain('timed out');
    expect((err as Error).message).not.toContain(TOKEN);
    expect(vi.getTimerCount()).toBe(0);
  });
});
