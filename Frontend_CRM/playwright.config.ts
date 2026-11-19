import { defineConfig, devices } from "@playwright/test";

/**
 * E2E smoke — wymaga:
 * - Next na :3000
 * - Django na :8000
 * - tenanta biuro-a.localhost z ofertami i kontem CRM
 *
 * Env (opcjonalnie):
 *   E2E_BASE_HOST=biuro-a.localhost:3000
 *   E2E_CRM_EMAIL=...
 *   E2E_CRM_PASSWORD=...
 */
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
