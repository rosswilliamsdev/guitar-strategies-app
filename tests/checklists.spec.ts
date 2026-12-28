import { test, expect } from "@playwright/test";

test("a student's progress survives the teacher editing the checklist", async ({
  browser,
}) => {
  const teacher = await (
    await browser.newContext({ storageState: "playwright/.auth/teacher.json" })
  ).newPage();
  const student = await (
    await browser.newContext({ storageState: "playwright/.auth/student.json" })
  ).newPage();
  const title = `Scales ${Date.now()}`;

  // Teacher creates a checklist
  await teacher.goto("/curriculums/new");
  await teacher.waitForLoadState("networkidle");
  await teacher.getByLabel("Checklist Title").fill(title);
  await teacher.getByPlaceholder(/Enter checklist items/).fill("Major\nMinor\nBlues");
  await teacher.getByRole("button", { name: "Add All Items" }).click();
  await teacher.getByRole("button", { name: "Create Checklist" }).click();
  await expect(teacher.getByRole("heading", { name: title })).toBeVisible();
  const url = new URL(teacher.url()).pathname;

  // Student completes one item
  await student.goto(url);
  await student.getByRole("checkbox").first().click();
  await expect(student.getByText("1 / 3 completed")).toBeVisible();

  // Teacher fixes a title, removes an item and adds another
  await teacher.getByRole("button", { name: "Edit Checklist" }).click();
  const items = teacher.getByPlaceholder("Item title");
  await expect(items).toHaveCount(3);
  await items.first().fill("Major scale");
  await items.nth(1).locator("xpath=ancestor::div[2]").getByRole("button").click();
  await expect(items).toHaveCount(2);
  await teacher.getByPlaceholder(/Enter checklist items/).fill("Dorian\nLydian");
  await teacher.getByRole("button", { name: "Add All Items" }).click();
  await teacher.getByRole("button", { name: "Update Checklist" }).click();
  await expect(teacher.getByText("Lydian")).toBeVisible();

  await student.reload();
  await expect(student.getByText("1 / 4 completed")).toBeVisible();
  await expect(student.getByRole("checkbox").first()).toBeChecked();
  await expect(student.getByText("Major scale")).toBeVisible();

  await teacher.context().close();
  await student.context().close();
});

test.describe("personal checklists", () => {
  test.use({ storageState: "playwright/.auth/student.json" });

  test("celebrates when finished, but not when opened again", async ({ page }) => {
    await page.goto("/curriculums/my/new");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Checklist Title").fill(`Warmup ${Date.now()}`);
    await page.getByPlaceholder(/Enter checklist items/).fill("Stretch");
    await page.getByRole("button", { name: "Add All Items" }).click();
    await page.getByRole("button", { name: "Create Checklist" }).click();

    const celebration = page.getByRole("heading", { name: "Checklist Complete!" });
    await page.getByRole("checkbox").click();
    await expect(celebration).toBeVisible();

    await page.reload();
    await expect(page.getByText("1 / 1 completed")).toBeVisible();
    // The celebration used to appear 300ms after loading
    await page.waitForTimeout(1000);
    await expect(celebration).toBeHidden();
  });
});
