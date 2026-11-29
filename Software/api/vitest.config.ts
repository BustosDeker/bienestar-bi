import { defineConfig } from 'vitest/config';
// Las pruebas de integración usan la BD de prueba aislada (npm run db:test, puerto 14331), nunca la de desarrollo.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'], testTimeout: 60000, hookTimeout: 60000, fileParallelism: false,
    env: { DB_PORT: process.env.TEST_DB_PORT ?? '14331', APP_TODAY: '2026-12-07', RATE_LIMIT_PER_MIN: '100000', LOGIN_LIMIT_PER_MIN: '1000', AI_PROVIDER: 'rules' },
  },
});
