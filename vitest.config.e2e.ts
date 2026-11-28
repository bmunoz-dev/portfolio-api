import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    env: { NODE_ENV: 'test' },
    root: './',
    // Specs share one Postgres and truncate tables: run files one at a time.
    fileParallelism: false,
    include: ['**/*.e2e-spec.ts'],
  },
});
