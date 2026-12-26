import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 120000,
  use: {
    actionTimeout: 12000,
    baseURL: 'http://127.0.0.1:5198',
    viewport: { width: 1440, height: 900 },
    headless: true,
    screenshot: 'only-on-failure',
    launchOptions: process.env.MAPNOW_BROWSER ? { executablePath: process.env.MAPNOW_BROWSER } : {},
  },
  globalSetup: './tests/browser-server.ts',
})
