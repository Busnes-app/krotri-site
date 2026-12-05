import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'browser',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:18082', browserName: 'chromium', screenshot: 'only-on-failure' },
  webServer: {
    command: 'python3 -I -m http.server 18082 --bind 127.0.0.1 --directory _site',
    url: 'http://127.0.0.1:18082', reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
