import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/hosting',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4175/Moje-slovicka/',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://127.0.0.1:4175/Moje-slovicka/',
    env: { MOJE_SLOVICKA_PORT: '4175', MOJE_SLOVICKA_BASE_PATH: '/Moje-slovicka/' },
    reuseExistingServer: false
  }
});
