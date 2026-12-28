import { test, expect } from "@playwright/test";

test("admin lands on the platform dashboard after signing in", async ({ page }) => {
  await page.goto("/login");
  await page.fill("#email", "admin@guitarstrategies.com");
  await page.fill("#password", "Admin123!");
  await page.click('button[type="submit"]');

  await expect(
    page.getByRole("heading", { name: "Recent Activity" }),
  ).toBeVisible({ timeout: 30000 });
  expect(new URL(page.url()).pathname).toBe("/dashboard");
});
