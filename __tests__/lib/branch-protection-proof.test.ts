import { expect, it } from "vitest";

// Deliberately fails, to prove that GitHub blocks merging. Never merge this.
it("fails on purpose", () => {
  expect(true).toBe(false);
});
