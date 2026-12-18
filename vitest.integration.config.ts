import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.integration-spec.ts'],
    // These tests share one database, so they must not run concurrently.
    fileParallelism: false,
    testTimeout: 20000,
  },
});
