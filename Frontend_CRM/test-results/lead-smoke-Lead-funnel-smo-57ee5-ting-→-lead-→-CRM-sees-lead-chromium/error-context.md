# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: lead-smoke.spec.ts >> Lead funnel smoke >> public listing → lead → CRM sees lead
- Location: e2e/lead-smoke.spec.ts:8:7

# Error details

```
Error: locator.click: Test ended.
Call log:
  - waiting for getByRole('button', { name: /Wyślij zgłoszenie/i })

```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | /** Test podstawowy: strona publiczna biura, potem lead, który ma być widoczny w CRM */
  4  | const email = process.env.E2E_CRM_EMAIL || "admin@example.com";
  5  | const password = process.env.E2E_CRM_PASSWORD || "admin";
  6  | 
  7  | test.describe("Lead funnel smoke", () => {
  8  |   test("public listing → lead → CRM sees lead", async ({ page }) => {
  9  |     const marker = `E2E ${Date.now()}`;
  10 | 
  11 |     await page.goto("/oferty");
  12 |     await expect(page.getByRole("heading", { name: "Oferty" })).toBeVisible({
  13 |       timeout: 30_000,
  14 |     });
  15 | 
  16 |     // wchodzimy w pierwszą ofertę z listy (karta albo link)
  17 |     const offerLink = page.locator('a[href*="/oferty/"]').first();
  18 |     await expect(offerLink).toBeVisible({ timeout: 20_000 });
  19 |     await offerLink.click();
  20 | 
  21 |     await expect(page.getByLabel(/Imię i nazwisko/i)).toBeVisible({
  22 |       timeout: 20_000,
  23 |     });
  24 | 
  25 |     await page.getByLabel(/Imię i nazwisko/i).fill(`Tester ${marker}`);
  26 |     await page.getByLabel(/^E-mail$/i).fill("e2e@example.com");
  27 |     await page.getByLabel(/^Telefon$/i).fill("500600700");
  28 |     await page.getByLabel(/Wiadomość/i).fill(`Proszę o kontakt — ${marker}`);
> 29 |     await page.getByRole("button", { name: /Wyślij zgłoszenie/i }).click();
     |                                                                    ^ Error: locator.click: Test ended.
  30 | 
  31 |     await expect(
  32 |       page.getByText(/zgłoszenie zostało wysłane/i),
  33 |     ).toBeVisible({ timeout: 20_000 });
  34 | 
  35 |     await page.goto("/crm/login");
  36 |     await page.getByLabel(/e-mail|email|login/i).fill(email);
  37 |     await page.getByLabel(/hasło|password/i).fill(password);
  38 |     await page.getByRole("button", { name: /zaloguj/i }).click();
  39 | 
  40 |     await page.waitForURL(/\/crm(\/dashboard)?/, { timeout: 30_000 });
  41 |     await page.goto("/crm/leads");
  42 |     await expect(page.getByText(marker, { exact: false })).toBeVisible({
  43 |       timeout: 30_000,
  44 |     });
  45 |   });
  46 | });
  47 | 
```