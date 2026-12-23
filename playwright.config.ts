import { defineConfig, devices } from '@playwright/test';

// Set CHROMIUM_PATH to use a browser that is already installed.
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://localhost:4173',
    timezoneId: 'UTC',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: [
    { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false },
    { command: 'node server/local.ts', url: 'http://localhost:4174', reuseExistingServer: false },
  ],
});
