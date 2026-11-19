import { expect, test } from "@playwright/test";

/**
 * Smoke: strona publiczna tenanta → lead → lead widoczny w CRM.
 *
 * Wymaga działającego backendu i konta:
 *   E2E_CRM_EMAIL / E2E_CRM_PASSWORD (domyślnie admin@example.com / admin)
 */
const email = process.env.E2E_CRM_EMAIL || "admin@example.com";
const password = process.env.E2E_CRM_PASSWORD || "admin";

test.describe("Lead funnel smoke", () => {
  test("public listing → lead → CRM sees lead", async ({ page }) => {
    const marker = `E2E ${Date.now()}`;

    await page.goto("/oferty");
    await expect(page.getByRole("heading", { name: "Oferty" })).toBeVisible({
      timeout: 30_000,
    });

    // Wejdź w pierwszą ofertę z listy (karta / link)
    const offerLink = page.locator('a[href*="/oferty/"]').first();
    await expect(offerLink).toBeVisible({ timeout: 20_000 });
    await offerLink.click();

    await expect(page.getByLabel(/Imię i nazwisko/i)).toBeVisible({
      timeout: 20_000,
    });

    await page.getByLabel(/Imię i nazwisko/i).fill(`Tester ${marker}`);
    await page.getByLabel(/^E-mail$/i).fill("e2e@example.com");
    await page.getByLabel(/^Telefon$/i).fill("500600700");
    await page.getByLabel(/Wiadomość/i).fill(`Proszę o kontakt — ${marker}`);
    await page.getByRole("button", { name: /Wyślij zgłoszenie/i }).click();

    await expect(
      page.getByText(/zgłoszenie zostało wysłane/i),
    ).toBeVisible({ timeout: 20_000 });

    // CRM
    await page.goto("/crm/login");
    await page.getByLabel(/e-mail|email|login/i).fill(email);
    await page.getByLabel(/hasło|password/i).fill(password);
    await page.getByRole("button", { name: /zaloguj/i }).click();

    await page.waitForURL(/\/crm(\/dashboard)?/, { timeout: 30_000 });
    await page.goto("/crm/leads");
    await expect(page.getByText(marker, { exact: false })).toBeVisible({
      timeout: 30_000,
    });
  });
});
