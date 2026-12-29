import { defineConfig } from "@playwright/test";
import { assertLocalDatabase } from "./scripts/local-database";

/**
 * Takes the screenshots for docs/ui-audit. Not part of the normal test run.
 *
 *   DATABASE_URL=postgresql://localhost:5432/<db> npm run screenshots
 *
 * It resets the demo data, so the database needs `npm run seed` first. Set
 * SCREENSHOT_DIR to keep a second set, for example after a change.
 */
assertLocalDatabase();

// Not 3000, where a server connected to the hosted database may be running
const port = Number(process.env.SCREENSHOT_PORT ?? 3100);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./playwright/screenshots",
  outputDir: "./test-results/screenshots",
  globalSetup: require.resolve("./playwright/screenshots/reset-demo-data"),
  // Screens don't affect each other, and one local server copes with four
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    locale: "en-US",
    timezoneId: "America/Chicago",
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "sign-in", testMatch: "sign-in.setup.ts" },
    {
      name: "phone",
      testMatch: "*.shots.ts",
      dependencies: ["sign-in"],
      use: { viewport: { width: 390, height: 844 }, hasTouch: true },
    },
    {
      name: "desktop",
      testMatch: "*.shots.ts",
      dependencies: ["sign-in"],
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `npx next dev -p ${port}`,
    url: `${baseURL}/login`,
    // Always our own server, so it always has the local database
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL!,
      DATABASE_URL_UNPOOLED: process.env.DATABASE_URL!,
      NEXTAUTH_URL: baseURL,
      NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET ?? "local-screenshots-only",
      // Empty, so Next.js doesn't load the real ones from .env
      POSTGRES_PRISMA_URL: "",
      RESEND_API_KEY: "",
      OPENAI_API_KEY: "",
      AWS_ACCESS_KEY_ID: "",
      AWS_SECRET_ACCESS_KEY: "",
      REDIS_URL: "",
    },
  },
});
