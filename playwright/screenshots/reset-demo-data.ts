import { execFileSync } from "node:child_process";

/** Opening some screens changes lessons, so every run starts from the same data. */
export default function resetDemoData() {
  execFileSync("npx", ["tsx", "prisma/seed-demo.ts"], { stdio: "inherit" });
}
