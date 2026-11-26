import { defineConfig, devices } from '@playwright/test';

// Local macOS runs use the system Google Chrome: Playwright's bundled Chromium does not support
// this macOS version. Everywhere else (CI) uses Playwright's bundled Chromium and WebKit.
const useSystemChrome = process.platform === 'darwin' && !process.env.CI;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  use: {
    baseURL: 'http://localhost:4321',
    trace: 'retain-on-failure',
  },
  projects: useSystemChrome
    ? [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }]
    : [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
      ],
  webServer: {
    command: 'pnpm build && python3 -m http.server 4321 --bind localhost --directory dist',
    url: 'http://localhost:4321/us/us-passport-photo/',
    reuseExistingServer: true,
    timeout: 300_000,
  },
});
