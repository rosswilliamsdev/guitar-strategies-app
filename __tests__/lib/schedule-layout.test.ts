import { describe, expect, it } from "vitest";
import {
  assignLanes,
  canLogNow,
  getDayRows,
  getHours,
} from "@/lib/schedule-layout";

const timezone = "America/Chicago"; // UTC-6 in January
const day = "2027-01-12";
const windows = [{ startTime: "09:00", endTime: "12:00" }];
const lesson = (time: string, duration = 30, status = "SCHEDULED") => ({
  id: time,
  date: new Date(`${day}T${time}:00-06:00`),
  duration,
  status,
});
const summarize = (options: Partial<Parameters<typeof getDayRows>[0]> = {}) =>
  getDayRows({
    day,
    lessons: [],
    windows,
    timezone,
    now: new Date(`${day}T00:00:00-06:00`),
    ...options,
  }).map((row) => [row.type, row.start / 60, row.end / 60]);

describe("getDayRows", () => {
  it("shows an hour lesson once, at its full length", () => {
    expect(summarize({ lessons: [lesson("10:00", 60)] })).toEqual([
      ["open", 9, 9.5],
      ["open", 9.5, 10],
      ["lesson", 10, 11],
      ["open", 11, 11.5],
      ["open", 11.5, 12],
    ]);
  });

  it("joins time that can't be booked into one row", () => {
    expect(
      summarize({
        lessons: [lesson("15:00")],
        now: new Date(`${day}T11:30:00-06:00`),
      }),
    ).toEqual([
      ["gap", 9, 11.5],
      ["open", 11.5, 12],
      ["gap", 12, 15],
      ["lesson", 15, 15.5],
    ]);
  });

  it("keeps past time apart from unavailable time", () => {
    const rows = getDayRows({
      day,
      lessons: [lesson("15:00")],
      windows,
      timezone,
      now: new Date(`${day}T12:00:00-06:00`),
    });
    expect(rows.slice(0, 2)).toMatchObject([
      { type: "gap", past: true, end: 12 * 60 },
      { type: "gap", past: false, start: 12 * 60 },
    ]);
  });

  it("keeps lessons that overlap or start between slots", () => {
    expect(
      summarize({
        windows: [],
        lessons: [lesson("10:10", 30, "COMPLETED"), lesson("10:00")],
      }),
    ).toEqual([
      ["lesson", 10, 10.5],
      ["lesson", 10 + 1 / 6, 10 + 2 / 3],
    ]);
  });

  it("has no rows on a day off", () => {
    expect(summarize({ windows: [] })).toEqual([]);
  });
});

describe("getHours", () => {
  it("covers lessons outside the availability", () => {
    expect(getHours([lesson("16:40")], windows, timezone)).toEqual({
      start: 9 * 60,
      end: 17.5 * 60,
    });
  });
});

describe("assignLanes", () => {
  const lanes = (...ranges: Array<[number, number]>) =>
    assignLanes(ranges.map(([start, end]) => ({ start, end }))).map(
      ({ lane, lanes }) => [lane, lanes],
    );

  it("gives back-to-back lessons the full width", () => {
    expect(lanes([0, 30], [30, 60])).toEqual([
      [0, 1],
      [0, 1],
    ]);
  });

  it("puts overlapping lessons side by side and reuses free lanes", () => {
    expect(lanes([0, 60], [10, 30], [30, 60], [60, 90])).toEqual([
      [0, 2],
      [1, 2],
      [1, 2],
      [0, 1],
    ]);
  });
});

describe("canLogNow", () => {
  const at = (time: string) => new Date(`${day}T${time}:00-06:00`);

  it("starts 15 minutes before the lesson", () => {
    expect(canLogNow(lesson("10:00"), timezone, at("09:44"))).toBe(false);
    expect(canLogNow(lesson("10:00"), timezone, at("09:45"))).toBe(true);
    expect(canLogNow(lesson("10:00"), timezone, at("23:59"))).toBe(true);
  });

  it("is only for lessons still to be logged, on the same day", () => {
    expect(canLogNow(lesson("10:00", 30, "COMPLETED"), timezone, at("11:00"))).toBe(false);
    expect(canLogNow(lesson("10:00", 30, "MISSED"), timezone, at("11:00"))).toBe(true);
    expect(
      canLogNow(lesson("10:00"), timezone, new Date("2027-01-13T10:00:00-06:00")),
    ).toBe(false);
  });
});
