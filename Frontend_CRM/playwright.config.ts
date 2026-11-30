import { defineConfig, devices } from "@playwright/test";

/** Test podstawowy E2E */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 90_000,
  reporter: "list",
  use: {
    baseURL: `http://${process.env.E2E_BASE_HOST || "biuro-a.localhost:3000"}`,
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
