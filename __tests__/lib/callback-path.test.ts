import { describe, expect, it } from "vitest";
import { getSafeCallbackPath } from "@/lib/callback-path";

describe("getSafeCallbackPath", () => {
  it("keeps paths on this site", () => {
    expect(getSafeCallbackPath("/accept-student?token=abc")).toBe("/accept-student?token=abc");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "http://localhost:3000//evil.example",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("rejects %j", (value) => {
    const path = getSafeCallbackPath(value as string);
    expect(path ?? "/dashboard").toMatch(/^\/(?![/\\\t])/);
    expect(path ?? "").not.toContain("evil");
  });
});
