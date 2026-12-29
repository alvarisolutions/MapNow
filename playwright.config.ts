import { testTime } from './tests/limits'
import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: testTime(120000),
  expect: { timeout: testTime(5000) },
  use: {
    actionTimeout: testTime(12000),
    baseURL: 'http://127.0.0.1:5198',
    viewport: { width: 1440, height: 900 },
    headless: true,
    screenshot: 'only-on-failure',
    launchOptions: { timeout: testTime(30000), executablePath: process.env.MAPNOW_BROWSER || undefined },
  },
  globalSetup: './tests/browser-server.ts',
})
