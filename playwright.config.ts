import { defineConfig, devices } from '@playwright/test';

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const PORT = 4183;
const BASE_URL = `http://127.0.0.1:${PORT}`;

/**
 * Smoke tests against the production build. Needs the Chromium that matches @playwright/test
 * (`npx playwright install chromium` once per machine), or PLAYWRIGHT_CHROMIUM_PATH.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // Software WebGL is CPU-bound: parallel pages would distort each other's frame times
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
      // Same software renderer everywhere, with or without a GPU
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
