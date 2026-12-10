// Runs capture.ts with the e2e Playwright install. Usage (from e2e/):
//   pnpm exec playwright test --config ../marketing/demo-video/capture/playwright.config.ts
import { defineConfig } from '../../../e2e/node_modules/@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'capture.ts',
  workers: 1,
  retries: 0,
  timeout: 1_800_000,
  reporter: [['list']],
  outputDir: '/private/tmp/claude-501/s/408405620194/scratchpad/pw-output',
  use: { browserName: 'chromium', baseURL: 'http://localhost:3000' },
});
