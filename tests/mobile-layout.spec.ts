import { test, expect } from "@playwright/test";

/**
 * Pages must fit a small phone without scrolling sideways
 */

const pages = {
  teacher: [
    "/dashboard",
    "/invoices",
    "/invoices/new",
    "/lessons/new",
    "/library",
    "/recommendations/new",
    "/settings",
    "/setup",
    "/students",
    "/students/invite",
  ],
  student: ["/dashboard", "/curriculums/my/new", "/library", "/settings"],
};

for (const [role, paths] of Object.entries(pages)) {
  test.describe(`${role} pages on a phone`, () => {
    test.use({
      storageState: `playwright/.auth/${role}.json`,
      viewport: { width: 320, height: 800 },
    });

    for (const path of paths) {
      test(`${path} does not scroll sideways`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle", { timeout: 30000 });
        expect(new URL(page.url()).pathname).toBe(path);

        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        );
        expect(overflow).toBe(0);
      });
    }
  });
}
