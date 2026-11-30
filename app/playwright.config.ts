import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the production build (service worker included),
 * served by `vite preview` under /DEKurs/ like on GitHub Pages, with the
 * compiled content (../dist) under /DEKurs/content/.
 * Run: npm run e2e   (CI installs the browser with `npx playwright install --with-deps chromium`)
 */
const BASE = '/DEKurs/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:4173${BASE}`,
    trace: 'off',
    serviceWorkers: 'allow'
  },
  projects: [{ name: 'phone', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: 'npm run e2e:serve',
    url: `http://localhost:4173${BASE}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { BASE_PATH: '/DEKurs' }
  }
});
