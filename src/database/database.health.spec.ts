import { DatabaseHealth } from './database.health.js';

describe('DatabaseHealth', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is named database', () => {
    expect(new DatabaseHealth({ query: vi.fn() } as any).name).toBe('database');
  });

  it('reports up with latency when the query succeeds', async () => {
    const health = new DatabaseHealth({
      query: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as any);
    await expect(health.check()).resolves.toEqual({
      status: 'up',
      latencyMs: expect.any(Number),
    });
  });

  it('reports down when the query fails', async () => {
    const health = new DatabaseHealth({
      query: vi.fn().mockRejectedValue(new Error('connection refused')),
    } as any);
    await expect(health.check()).resolves.toEqual({
      status: 'down',
      latencyMs: null,
    });
  });

  it('reports down within the timeout when the query hangs', async () => {
    vi.useFakeTimers();
    const health = new DatabaseHealth({
      query: () => new Promise(() => {}),
    } as any);
    const p = health.check();
    vi.advanceTimersByTime(1500);
    await expect(p).resolves.toEqual({ status: 'down', latencyMs: null });
  });

  it('clears the timeout timer once the query settles', async () => {
    vi.useFakeTimers();
    const health = new DatabaseHealth({
      query: vi.fn().mockResolvedValue([]),
    } as any);
    await health.check();
    expect(vi.getTimerCount()).toBe(0);
  });
});
