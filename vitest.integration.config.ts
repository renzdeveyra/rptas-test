import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.integration-spec.ts'],
    env: {
      JWT_SECRET: 'test-only-jwt-secret-not-for-production',
      JWT_EXPIRES_IN: '15m',
    },
    // These tests share one database, so they must not run concurrently.
    fileParallelism: false,
    testTimeout: 20000,
  },
});
