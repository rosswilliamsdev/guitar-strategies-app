import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { getDateRange, type DateFilter } from "@/lib/lesson-filters";

const range = (filter: DateFilter, now: Date) => {
  const { from, to } = getDateRange(filter, now);
  return [from, to].map((date) => date && format(date, "yyyy-MM-dd HH:mm"));
};

describe("getDateRange", () => {
  it("covers whole weeks and months", () => {
    const now = new Date(2027, 0, 13, 15); // a Wednesday
    expect(range("thisWeek", now)).toEqual(["2027-01-10 00:00", "2027-01-16 23:59"]);
    expect(range("thisMonth", now)).toEqual(["2027-01-01 00:00", "2027-01-31 23:59"]);
    expect(range("last3Months", now)).toEqual(["2026-10-01 00:00", undefined]);
    expect(range("all", now)).toEqual([undefined, undefined]);
  });

  it("gets last month right on a day that month doesn't have", () => {
    expect(range("lastMonth", new Date(2027, 2, 31))).toEqual([
      "2027-02-01 00:00",
      "2027-02-28 23:59",
    ]);
  });
});
