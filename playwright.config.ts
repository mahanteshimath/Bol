import { defineConfig } from '@playwright/test';

// PW_CHANNEL=msedge uses an installed Edge instead of downloading Chromium.
export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://localhost:4173',
    channel: process.env.PW_CHANNEL,
    viewport: { width: 412, height: 915 },
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
  },
});
