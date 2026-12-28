import { test, expect, type Page } from "@playwright/test";

/**
 * Library folders: teachers organize them, students only look
 */

/** Tests can run at the same time on the same account */
const uniqueId = () => Math.random().toString(36).slice(2, 10);

const folder = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^Folder: ${name},`) });
const crumb = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Folder path" })
    .getByRole("button", { name, exact: true });

async function createFolder(page: Page, name: string) {
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByRole("menuitem", { name: "New Folder" }).click();
  await page.getByRole("textbox", { name: "Folder name" }).fill(name);
  await page.getByRole("button", { name: "Create Folder" }).click();
  await expect(folder(page, name)).toBeVisible();
}

async function deleteFolder(page: Page, name: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete 1 folder" })
    .click();
  await expect(folder(page, name)).toBeHidden();
}

test.describe("as a teacher", () => {
  test.use({ storageState: "playwright/.auth/teacher.json" });

  test("creates, opens, renames and deletes folders", async ({ page }) => {
    const songs = `Songs ${uniqueId()}`;
    await page.goto("/library");
    await createFolder(page, songs);

    // The same name again is refused
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByRole("menuitem", { name: "New Folder" }).click();
    await page.getByRole("textbox", { name: "Folder name" }).fill(songs);
    await page.getByRole("button", { name: "Create Folder" }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
      "already exists here",
    );
    await page.getByRole("button", { name: "Back" }).click();

    await folder(page, songs).dblclick();
    await expect(page).toHaveURL(/\?folder=/);
    await expect(page.getByText("This folder is empty")).toBeVisible();
    await createFolder(page, "Blues");
    await folder(page, "Blues").dblclick();
    await expect(crumb(page, "Blues")).toHaveAttribute("aria-current", "page");

    // An upload starts with this folder chosen
    await page.getByRole("button", { name: "Upload File" }).click();
    await expect(
      page.getByText(`Uploading to: Library / ${songs} / Blues`),
    ).toBeVisible();
    await page.goBack();

    await crumb(page, songs).click();
    await folder(page, "Blues").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await page.getByRole("textbox", { name: "Folder name" }).fill("Jazz");
    await page.getByRole("button", { name: "Rename", exact: true }).click();
    await expect(folder(page, "Jazz")).toBeVisible();

    await crumb(page, "Library").click();
    await expect(page).toHaveURL(/\/library$/);
    await deleteFolder(page, songs);
  });

  test("works from the keyboard", async ({ page }) => {
    const name = `Keys ${uniqueId()}`;
    await page.goto("/library");
    await createFolder(page, name);
    await folder(page, name).focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("1 selected")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(crumb(page, name)).toHaveAttribute("aria-current", "page");
    await crumb(page, "Library").click();
    await deleteFolder(page, name);
    // Focus moves somewhere useful once the deleted row is gone
    await expect(page.locator("#library-contents")).toBeFocused();
  });

  test("leaves a folder that doesn't exist", async ({ page }) => {
    await page.goto("/library?folder=missing");
    await expect(page).toHaveURL(/\/library$/);
    await expect(page.getByText("Folder not found").first()).toBeVisible();
  });

  test("goes to the parent when another tab deletes the folder", async ({
    page,
  }) => {
    const parent = `Parent ${uniqueId()}`;
    await page.goto("/library");
    await createFolder(page, parent);
    await folder(page, parent).dblclick();
    await expect(crumb(page, parent)).toBeVisible();
    const parentUrl = page.url();
    await createFolder(page, "Child");
    await folder(page, "Child").dblclick();
    await expect(crumb(page, "Child")).toBeVisible();

    const id = new URL(page.url()).searchParams.get("folder");
    const response = await page.request.delete(`/api/library/folders/${id}`);
    expect(response.ok()).toBe(true);
    await page.reload();
    await expect(page).toHaveURL(parentUrl);

    await crumb(page, "Library").click();
    await deleteFolder(page, parent);
  });

  test("searches the whole library and clears the search", async ({ page }) => {
    await page.goto("/library");
    const search = page.getByLabel("Search library files");
    await search.fill("no such file 100%");
    await expect(page.getByText("No files found matching")).toBeVisible();
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(page.getByText("No files found matching")).toBeHidden();
  });
});

test.describe("as a teacher on a phone", () => {
  test.use({
    storageState: "playwright/.auth/teacher.json",
    viewport: { width: 320, height: 800 },
    hasTouch: true,
  });

  test("opens a folder with one tap and fits the screen", async ({ page }) => {
    const name = `Phone ${"long name ".repeat(6)}${uniqueId()}`;
    await page.goto("/library");
    await createFolder(page, name);
    const overflow = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
    expect(await overflow()).toBe(0);
    await folder(page, name).tap();
    await expect(crumb(page, name)).toBeVisible();
    expect(await overflow()).toBe(0);
    await crumb(page, "Library").tap();
    await deleteFolder(page, name);
  });
});

test.describe("as a student", () => {
  test.use({ storageState: "playwright/.auth/student.json" });

  test("can look but not change anything", async ({ page }) => {
    await page.goto("/library");
    await expect(page.getByLabel("Search library files")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "New", exact: true }),
    ).toBeHidden();
    const response = await page.request.post("/api/library/folders", {
      data: { name: "Mine" },
    });
    expect(response.status()).toBe(403);
  });
});
