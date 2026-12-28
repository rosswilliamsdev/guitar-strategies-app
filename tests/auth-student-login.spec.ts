import { test, expect } from "@playwright/test";

/**
 * Student Login Flow Tests
 * Tests the actual login process itself (not authenticated page access)
 * For authenticated student page tests, see auth-student-login-with-state.spec.ts
 */
test.describe("Student Login Flow", () => {
  test("student can login with valid credentials", async ({ page }) => {
    // Navigate to login page
    await page.goto("/login");

    // Wait for page to fully load
    await expect(page.locator("h1")).toContainText(/welcome back/i);

    // Fill login form with verified working credentials
    await page.fill("#email", "student@guitarstrategies.com");
    await page.fill("#password", "Admin123!");

    await page.click('button[type="submit"]');

    // Only the student dashboard has this heading
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Student Dashboard" }),
    ).toBeVisible();
  });
});
