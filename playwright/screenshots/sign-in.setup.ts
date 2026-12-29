import { test as setup } from "@playwright/test";
import { ACCOUNTS, PASSWORD, sessionFile, type Account } from "./accounts";

for (const [account, email] of Object.entries(ACCOUNTS)) {
  setup(`sign in as ${account}`, async ({ page }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.fill("#email", email);
    await page.fill("#password", PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
    await page.context().storageState({ path: sessionFile(account as Account) });
  });
}
