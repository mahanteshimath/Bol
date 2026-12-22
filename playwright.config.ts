import { defineConfig } from '@playwright/test';

// PW_CHANNEL=msedge uses an installed Edge instead of downloading Chromium.
// PW_BASE_URL=https://… tests a deployed copy instead of the local preview build.
const remote = process.env.PW_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: remote ?? 'http://localhost:4173',
    channel: process.env.PW_CHANNEL,
    viewport: { width: 412, height: 915 },
  },
  webServer: remote
    ? undefined
    : {
        command: 'npm run preview -- --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: true,
      },
});
