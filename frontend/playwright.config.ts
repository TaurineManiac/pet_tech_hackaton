import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'

// Each run is independent of the real database and any running demo.
process.env.PMP_E2E_PASS ??= randomUUID()
const baseURL = 'http://127.0.0.1:18765'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'ru-RU',
    reducedMotion: 'reduce',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'java -jar ../backend/target/lapa-api.jar',
    url: baseURL + '/api/health',
    reuseExistingServer: false,
    env: {
      PORT: '18765',
      APP_BIND: '127.0.0.1',
      APP_SEED_DEMO: 'true',
      SPRING_PROFILES_ACTIVE: 'web',
      APP_SECURE_COOKIES: 'false',
      APP_ADMIN_PASSWORD: process.env.PMP_E2E_PASS,
      SPRING_DATASOURCE_URL: 'jdbc:h2:mem:e2e;DB_CLOSE_DELAY=-1',
    },
  },
})
