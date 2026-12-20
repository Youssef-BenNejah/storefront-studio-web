import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end suite. It drives the real app against a running backend seeded with `scripts/seed-orders.mjs`.
 *
 *   E2E_BASE_URL   frontend (default http://localhost:8082)
 *   E2E_API_URL    backend  (default http://localhost:8090)
 *
 * Uses the Chrome that is already installed (no browser download); set E2E_CHANNEL= to use Playwright's own.
 */
const channel = process.env.E2E_CHANNEL ?? "chrome";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8082",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(channel ? { channel } : {}),
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], channel: channel || undefined },
      testIgnore: /mobile\.spec/,
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 375, height: 812 },
        channel: channel || undefined,
      },
      testMatch: /mobile\.spec/,
    },
  ],
});
