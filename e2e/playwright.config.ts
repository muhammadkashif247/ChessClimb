import { defineConfig } from '@playwright/test';

// The stack comes from `docker compose --profile test up -d --build` (see the repo README/compose).
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './tests',
  // Journeys share the mock state and the database, so run them one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './global-setup.ts',
  use: {
    baseURL,
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
      testIgnore: '**/qa/**',
    },
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
      },
      testIgnore: '**/qa/**',
    },
    // QA suite (spec 20 §3): `pnpm exec playwright test --project=qa --workers=4`. Read-only on the shared player.
    {
      name: 'qa',
      testMatch: '**/qa/**/*.spec.ts',
      outputDir: './test-results/.qa-output',
      timeout: 600_000,
      use: { browserName: 'chromium', viewport: { width: 1280, height: 900 } },
    },
  ],
});
