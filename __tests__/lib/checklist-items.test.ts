import { describe, expect, it } from "vitest";
import { planItemChanges } from "@/lib/checklist-items";

const saved = [
  { id: "a", title: "A", sortOrder: 0 },
  { id: "b", title: "B", sortOrder: 1 },
  { id: "c", title: "C", sortOrder: 2 },
];

describe("planItemChanges", () => {
  it("writes nothing when nothing changed", () => {
    expect(planItemChanges(saved, saved)).toEqual({ updates: [], additions: [] });
  });

  it("doesn't rewrite the items after a removed one", () => {
    expect(planItemChanges([saved[1], saved[2]], [saved[1], saved[2]]).updates).toEqual([]);
  });

  it("updates renamed items in place and adds new ones at the end", () => {
    expect(
      planItemChanges(saved, [saved[0], { id: "b", title: "B!" }, saved[2], { title: "D" }]),
    ).toEqual({
      updates: [{ id: "b", title: "B!", sortOrder: 1 }],
      additions: [{ title: "D", sortOrder: 3 }],
    });
  });

  it("gives items that share a position an order", () => {
    const tied = saved.map((item) => ({ ...item, sortOrder: 0 }));
    expect(planItemChanges(tied, tied).updates.map((item) => item.sortOrder)).toEqual([1, 2]);
  });

  it("skips items deleted elsewhere", () => {
    expect(planItemChanges([saved[0]], saved)).toEqual({ updates: [], additions: [] });
  });
});
