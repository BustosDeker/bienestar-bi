import { defineConfig, devices } from '@playwright/test';

const API = 8788, WEB = 4174;
/** E2E contra la BD de prueba (npm run db:test en api/). Puertos propios para no tocar el entorno de desarrollo. */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${WEB}`, serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: 'npm start', cwd: '../api', url: `http://localhost:${API}/api/health`, reuseExistingServer: false, timeout: 60_000,
      env: { API_PORT: String(API), DB_PORT: process.env.TEST_DB_PORT ?? '14331', APP_TODAY: '2026-12-07', AI_PROVIDER: 'rules', LOGIN_LIMIT_PER_MIN: '1000', RATE_LIMIT_PER_MIN: '20000', CORS_ORIGINS: `http://localhost:${WEB}` },
    },
    { command: `npx vite preview --port ${WEB} --strictPort`, url: `http://localhost:${WEB}`, reuseExistingServer: false, timeout: 60_000, env: { VITE_API_PROXY: `http://localhost:${API}` } },
  ],
});
