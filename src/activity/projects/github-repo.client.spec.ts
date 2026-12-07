import { GithubRepoHttpClient } from './github-repo.client.js';

const TOKEN = 'ghp_super_secret_token';
const SINCE = new Date('2026-08-17T00:00:00.000Z');

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const node = (oid: string) => ({
  oid,
  authoredDate: '2026-12-07T16:56:25Z',
  messageHeadline: 'feat: x',
  additions: 3,
  deletions: 1,
  author: { email: 'me@example.com', user: { login: 'me-dev' } },
  parents: { totalCount: 1 },
});

const page = (nodes: unknown[], hasNextPage = false, endCursor = 'c1') => ({
  data: {
    repository: {
      defaultBranchRef: {
        target: { history: { pageInfo: { hasNextPage, endCursor }, nodes } },
      },
    },
  },
});

describe('GithubRepoHttpClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const client = new GithubRepoHttpClient({
    getOrThrow: () => TOKEN,
  } as any);

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('follows the pages of the default branch history', async () => {
    fetchMock
      .mockResolvedValueOnce(json(page([node('a'), node('b')], true, 'cur')))
      .mockResolvedValueOnce(json(page([node('c')])));
    const commits = await client.fetchHistory('owner/repo', SINCE);
    expect(commits.map((c) => c.sha)).toEqual(['a', 'b', 'c']);
    expect(commits[0]).toEqual({
      sha: 'a',
      at: '2026-12-07T16:56:25Z',
      headline: 'feat: x',
      additions: 3,
      deletions: 1,
      authorEmail: 'me@example.com',
      authorLogin: 'me-dev',
    });
    const first = JSON.parse(fetchMock.mock.calls[0][1].body).variables;
    expect(first).toEqual({
      owner: 'owner',
      name: 'repo',
      since: SINCE.toISOString(),
      after: null,
    });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).variables.after).toBe(
      'cur',
    );
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
      `bearer ${TOKEN}`,
    );
  });

  it('leaves merge commits out', async () => {
    fetchMock.mockResolvedValue(
      json(page([node('a'), { ...node('m'), parents: { totalCount: 2 } }])),
    );
    const commits = await client.fetchHistory('owner/repo', SINCE);
    expect(commits.map((c) => c.sha)).toEqual(['a']);
  });

  it('keeps a commit without a linked author email', async () => {
    fetchMock.mockResolvedValue(json(page([{ ...node('a'), author: null }])));
    const [c] = await client.fetchHistory('owner/repo', SINCE);
    expect(c.authorEmail).toBeNull();
    expect(c.authorLogin).toBeNull();
  });

  it('reads the login of the account a commit is linked to, if any', async () => {
    fetchMock.mockResolvedValue(
      json(
        page([
          { ...node('a'), author: { email: 'x@noreply', user: null } },
          node('b'),
        ]),
      ),
    );
    const commits = await client.fetchHistory('owner/repo', SINCE);
    expect(commits.map((c) => c.authorLogin)).toEqual([null, 'me-dev']);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toContain(
      'author { email user { login } }',
    );
  });

  it('throws on GraphQL errors without leaking the token', async () => {
    fetchMock.mockResolvedValue(
      json({ errors: [{ message: 'rate limited' }] }),
    );
    const err = await client.fetchHistory('o/r', SINCE).catch((e: Error) => e);
    expect((err as Error).message).toContain('rate limited');
    expect((err as Error).message).not.toContain(TOKEN);
  });

  it('throws when the repository is missing', async () => {
    fetchMock.mockResolvedValue(json({ data: { repository: null } }));
    await expect(client.fetchHistory('o/r', SINCE)).rejects.toThrow(
      /no history/,
    );
  });

  it('throws on a non-2xx response', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Bad credentials' }, 401));
    await expect(client.fetchHistory('o/r', SINCE)).rejects.toThrow('401');
  });

  it('reads the files of one commit from the REST API', async () => {
    fetchMock.mockResolvedValue(
      json({
        sha: 'a',
        files: [
          { filename: 'src/a.ts', additions: 4, deletions: 2, patch: '...' },
        ],
      }),
    );
    await expect(client.fetchCommitFiles('o/r', 'a')).resolves.toEqual([
      { path: 'src/a.ts', additions: 4, deletions: 2 },
    ]);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/o/r/commits/a',
    );
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('aborts a hanging request after 8000 ms', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );
    const result = client.fetchCommitFiles('o/r', 'a').catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(8000);
    expect(((await result) as Error).message).toMatch(/timed out/);
  });
});
