import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.e2e-spec.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://localhost:5432/rptas_test',
      JWT_SECRET: 'test-only-jwt-secret-not-for-production',
      JWT_EXPIRES_IN: '15m',
    },
  },
});
