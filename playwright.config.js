/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { defineConfig, devices } from '@playwright/test'
import process from 'node:process'

// End-to-end tests run the production build in a real browser. The build
// points at a fake Supabase project (e2e/fakeSupabase.js answers every call),
// so the live project is never contacted.
const PORT = 4180
const env = {
  VITE_SUPABASE_URL: 'https://e2e-test.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'e2e-anon-key',
  VITE_TURNSTILE_SITE_KEY: '',
}

// Locally, use the installed Chrome (no browser download); CI installs Chromium.
const browser = process.env.CI ? {} : { channel: 'chrome' }

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // Pages load lazily; allow for a busy machine or CI runner.
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
  },
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Chrome'], ...browser, viewport: { width: 1280, height: 610 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...browser, viewport: { width: 375, height: 667 } } },
  ],
  webServer: {
    command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
