import { test, expect } from "@playwright/test";

test.describe("Lesson Logging Flow", () => {
  // Use stored teacher authentication state
  test.use({ storageState: 'playwright/.auth/teacher.json' });

  test("teacher can navigate to new lesson page", async ({ page }) => {
    // Navigate to lessons page (already authenticated)
    await page.goto("/lessons/new");
    await page.waitForLoadState('networkidle', { timeout: 30000 });

    // Verify lesson form loads
    await expect(page.locator("h1, h2")).toContainText(/new lesson|log lesson|create lesson/i);

    // Verify form elements are present
    await expect(page.locator('select, input[type="text"], textarea').first()).toBeVisible();
  });

  test("teacher can access lessons list", async ({ page }) => {
    // Navigate to lessons list (already authenticated)
    await page.goto("/lessons");
    await page.waitForLoadState('networkidle', { timeout: 30000 });

    // Verify page loads
    await expect(page).toHaveURL("/lessons");

    // Verify page content
    await expect(page.locator("h1, h2").first()).toContainText(/lessons/i);
  });

  test("saving again after a failed upload finishes the same lesson, which can then be edited twice", async ({ page }) => {
    const notes = `Upload retry ${Date.now()}`;
    let uploads = 0;
    // Fail the first upload. The others succeed without needing file storage.
    await page.route("**/api/lessons/*/attachments", async (route) => {
      uploads += 1;
      await route.fulfill(
        uploads === 1
          ? { status: 500, json: { error: "Internal server error" } }
          : { status: 201, json: { attachments: [] } },
      );
    });

    await page.goto("/lessons/new");
    // While the page streams in, it briefly holds a second copy of the form
    await expect(page.locator("form")).toHaveCount(1);
    await page.getByRole("combobox").first().click();
    await page.getByRole("option").first().click();
    await page.locator(".ProseMirror").fill(notes);
    await page.getByPlaceholder("https://youtube.com/watch?v=...").fill("https://example.com/tabs");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "tabs.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("tabs"),
    });
    await page.getByRole("button", { name: "Save Lesson" }).click();

    // The failure stays on screen
    await expect(page.getByText(/tabs\.pdf wasn't uploaded/)).toBeVisible();
    await expect(page).toHaveURL("/lessons/new");

    await page.getByRole("button", { name: "Try Again" }).click();
    await expect(page).toHaveURL("/lessons");
    expect(uploads).toBe(2);

    // Only one lesson was created
    const response = await page.request.get("/api/lessons?status=COMPLETED&limit=50");
    const { data } = await response.json();
    const created = data.filter((lesson: { notes: string | null }) =>
      lesson.notes?.includes(notes),
    );
    expect(created).toHaveLength(1);
    expect(created[0].links).toHaveLength(1);

    for (const edit of ["First edit", "Second edit"]) {
      await page.goto(`/lessons/${created[0].id}/edit`);
      await expect(page.locator("form")).toHaveCount(1);
      await page.locator(".ProseMirror").fill(edit);
      await page.getByRole("button", { name: "Update Lesson" }).click();
      await expect(page).toHaveURL(`/lessons/${created[0].id}`);
      await expect(page.getByText(edit)).toBeVisible();
    }
  });
});
