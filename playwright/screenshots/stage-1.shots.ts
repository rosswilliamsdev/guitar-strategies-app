import { expect, test, type Page } from "@playwright/test";
import { sessionFile, type Account } from "./accounts";

interface Shot {
  name: string;
  path: string;
  /** Gets the screen into the state to capture */
  prepare?: (page: Page) => Promise<void>;
  /** Only what's visible without scrolling, for menus and dialogs */
  viewportOnly?: boolean;
  phoneOnly?: boolean;
}

// These IDs come from prisma/seed-demo.ts
const LESSON = "/lessons/cdemolesson00x09";

const chooseStudent = async (page: Page, name: string) => {
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name }).click();
};

const openFolder = async (page: Page, name: string) => {
  await page
    .getByRole("button", { name: new RegExp(`^Folder: ${name},`) })
    .dblclick();
  await page.waitForURL(/folder=/);
};

const SHOTS: Record<Account, Shot[]> = {
  teacher: [
    { name: "dashboard", path: "/dashboard" },
    {
      name: "navigation",
      path: "/dashboard",
      prepare: (page) => page.getByRole("button", { name: "Open menu" }).click(),
      viewportOnly: true,
      phoneOnly: true,
    },
    { name: "schedule-day", path: "/schedule" },
    {
      name: "schedule-week",
      path: "/schedule",
      prepare: (page) =>
        page.getByRole("button", { name: "Week", exact: true }).click(),
    },
    {
      name: "schedule-lesson",
      path: "/schedule",
      prepare: async (page) => {
        await page.getByRole("button", { name: "Jonah Whitfield" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
      viewportOnly: true,
    },
    { name: "students", path: "/students" },
    // The longest name
    { name: "student-detail", path: "/students/cdemostudent10" },
    { name: "lesson-new", path: "/lessons/new" },
    // Where "New Lesson" on a student's card leads
    {
      name: "lesson-new-from-student",
      path: "/lessons/new?studentId=cdemostudent05",
      viewportOnly: true,
    },
    {
      name: "lesson-new-filled",
      path: "/lessons/new",
      prepare: async (page) => {
        await chooseStudent(page, "Sarah Johnson");
        await page.getByText("Practice Progress").click();
      },
    },
    { name: "lessons", path: "/lessons" },
    { name: "lesson-detail", path: LESSON },
    { name: "invoices", path: "/invoices" },
    {
      name: "invoice-menu",
      path: "/invoices",
      prepare: (page) =>
        page.getByRole("button", { name: /^More actions/ }).nth(2).click(),
      viewportOnly: true,
    },
    { name: "invoices-no-match", path: "/invoices?month=2020-01" },
    { name: "invoice-detail", path: "/invoices/cdemoinvoice13" },
    { name: "invoice-detail-paid", path: "/invoices/cdemoinvoice06" },
    {
      name: "invoice-print",
      path: "/invoices/cdemoinvoice13",
      prepare: (page) => page.emulateMedia({ media: "print" }),
    },
    { name: "invoice-new", path: "/invoices/new" },
    {
      name: "invoice-new-filled",
      path: "/invoices/new",
      prepare: async (page) => {
        await chooseStudent(page, "Theo Lindqvist");
        await page.waitForLoadState("networkidle");
      },
    },
    { name: "checklists", path: "/curriculums" },
    { name: "recommendations", path: "/recommendations" },
    { name: "library", path: "/library" },
    {
      name: "library-folder",
      path: "/library",
      prepare: async (page) => {
        await openFolder(page, "Songs");
      },
    },
    // One screen from a later stage, to check that shared changes suit it
    { name: "later-settings", path: "/settings" },
  ],
  admin: [
    { name: "later-dashboard", path: "/dashboard" },
    { name: "later-teachers", path: "/admin/teachers" },
  ],
  student: [
    { name: "dashboard", path: "/dashboard" },
    { name: "lessons", path: "/lessons" },
    { name: "lesson-detail", path: LESSON },
    { name: "checklists", path: "/curriculums" },
    { name: "recommendations", path: "/recommendations" },
    { name: "library", path: "/library" },
    {
      name: "library-folder",
      path: "/library",
      prepare: async (page) => {
        await openFolder(page, "Songs");
      },
    },
  ],
  "new-teacher": [
    { name: "dashboard", path: "/dashboard" },
    { name: "schedule-day", path: "/schedule" },
    { name: "students", path: "/students" },
    { name: "lessons", path: "/lessons" },
    { name: "lesson-new", path: "/lessons/new" },
    { name: "invoices", path: "/invoices" },
    { name: "library", path: "/library" },
  ],
  "new-student": [
    { name: "dashboard", path: "/dashboard" },
    { name: "lessons", path: "/lessons" },
    { name: "checklists", path: "/curriculums" },
    { name: "recommendations", path: "/recommendations" },
    { name: "library", path: "/library" },
  ],
};

const outputDir =
  process.env.SCREENSHOT_DIR ?? "docs/ui-audit/screenshots/stage-1";

/** Screens for signed-out visitors, from stage 4 */
const VISITOR_SHOTS: Shot[] = [
  { name: "later-login", path: "/login" },
  { name: "later-landing", path: "/" },
];

const settle = async (page: Page) => {
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/^Loading\b/)).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

for (const [account, shots] of [
  ...Object.entries(SHOTS),
  ["visitor", VISITOR_SHOTS] as const,
]) {
  test.describe(account, () => {
    if (account !== "visitor") {
      test.use({ storageState: sessionFile(account as Account) });
    }

    for (const shot of shots) {
      test(shot.name, async ({ page }, testInfo) => {
        test.skip(
          Boolean(shot.phoneOnly) && testInfo.project.name !== "phone",
          "Only on a phone",
        );
        // Videos load differently each time
        await page.route(/youtube(-nocookie)?\.com|ytimg\.com/, (route) =>
          route.abort(),
        );
        await page.goto(shot.path);
        expect(new URL(page.url()).pathname).toBe(shot.path.split("?")[0]);
        await settle(page);
        if (shot.prepare) {
          await shot.prepare(page);
          await settle(page);
        }
        await page.screenshot({
          path: `${outputDir}/${testInfo.project.name}/${account}-${shot.name}.png`,
          fullPage: !shot.viewportOnly,
          animations: "disabled",
          caret: "hide",
          // Next.js's own development badge
          style: "nextjs-portal { display: none }",
        });
      });
    }
  });
}
