/**
 * @fileoverview Works out what the schedule shows for a day: lessons at their
 * full length, times that can be booked, and stretches with neither.
 */
import { format } from "date-fns";
import {
  SLOT_MINUTES,
  getLocalDay,
  getLocalTime,
  isWithinAvailability,
  minutesToTime,
  timeToMinutes,
  toInstant,
  type AvailabilityWindow,
} from "@/lib/schedule-time";

/** How early a lesson can be logged, matching findBookedLessonToComplete() */
const LOG_EARLY_MINUTES = 15;

interface TimedLesson {
  id: string;
  date: Date | string;
  duration: number;
  status: string;
}

/** Times are minutes after midnight in the teacher's timezone. */
export type DayRow<T> =
  | { type: "lesson"; start: number; end: number; lesson: T }
  | { type: "open"; start: number; end: number }
  | { type: "gap"; start: number; end: number; past: boolean };

interface DayOptions<T> {
  /** yyyy-MM-dd */
  day: string;
  /** This day's lessons */
  lessons: T[];
  /** This day's availability */
  windows: AvailabilityWindow[];
  timezone: string;
  now: Date;
}

const getRange = (lesson: TimedLesson, timezone: string) => {
  const start = timeToMinutes(getLocalTime(new Date(lesson.date), timezone));
  return { start, end: start + lesson.duration };
};

/** Minutes after midnight -> "4:30 PM" */
export const formatMinutes = (minutes: number): string =>
  format(new Date(2000, 0, 1, 0, minutes), "h:mm a");

/** The hours to show, rounded out to whole slots. Null when there are none. */
export function getHours(
  lessons: TimedLesson[],
  windows: AvailabilityWindow[],
  timezone: string,
): { start: number; end: number } | null {
  const ranges = [
    ...windows.map((window) => ({
      start: timeToMinutes(window.startTime),
      end: timeToMinutes(window.endTime),
    })),
    // Lessons outside the availability (for example, after it was changed)
    ...lessons.map((lesson) => getRange(lesson, timezone)),
  ];
  if (ranges.length === 0) return null;

  const start = Math.min(...ranges.map((range) => range.start));
  const end = Math.max(...ranges.map((range) => range.end));
  return {
    start: Math.floor(start / SLOT_MINUTES) * SLOT_MINUTES,
    end: Math.min(Math.ceil(end / SLOT_MINUTES) * SLOT_MINUTES, 24 * 60),
  };
}

/** Every row of a day in time order, with neighbouring gaps joined together. */
export function getDayRows<T extends TimedLesson>({
  day,
  lessons,
  windows,
  timezone,
  now,
}: DayOptions<T>): DayRow<T>[] {
  const hours = getHours(lessons, windows, timezone);
  if (!hours) return [];

  const booked = lessons.map((lesson) => ({
    type: "lesson" as const,
    ...getRange(lesson, timezone),
    lesson,
  }));

  const free: DayRow<T>[] = [];
  for (let start = hours.start; start < hours.end; start += SLOT_MINUTES) {
    const end = start + SLOT_MINUTES;
    if (booked.some((row) => row.start < end && start < row.end)) continue;

    const past = toInstant(day, minutesToTime(start), timezone) < now;
    free.push(
      !past && isWithinAvailability(windows, start, SLOT_MINUTES)
        ? { type: "open", start, end }
        : { type: "gap", start, end, past },
    );
  }

  return [...booked, ...free]
    .sort((a, b) => a.start - b.start)
    .reduce<DayRow<T>[]>((rows, row) => {
      const last = rows.at(-1);
      if (
        row.type === "gap" &&
        last?.type === "gap" &&
        last.end === row.start &&
        last.past === row.past
      ) {
        last.end = row.end;
      } else {
        rows.push({ ...row });
      }
      return rows;
    }, []);
}

/**
 * Places overlapping lessons side by side. Logged lessons keep the time they
 * were saved, so they can overlap others.
 */
export function assignLanes<T extends { start: number; end: number }>(
  rows: T[],
): Array<T & { lane: number; lanes: number }> {
  const sorted = [...rows].sort((a, b) => a.start - b.start);
  const placed: Array<T & { lane: number; lanes: number }> = [];
  let group: typeof placed = [];
  let groupEnd = -1;

  for (const row of sorted) {
    if (row.start >= groupEnd) group = [];
    const taken = new Set(
      group.filter((other) => other.end > row.start).map(({ lane }) => lane),
    );
    let lane = 0;
    while (taken.has(lane)) lane += 1;

    const item = { ...row, lane, lanes: 1 };
    group.push(item);
    placed.push(item);
    groupEnd = Math.max(...group.map((other) => other.end));
    const lanes = Math.max(...group.map((other) => other.lane)) + 1;
    for (const other of group) other.lanes = lanes;
  }
  return placed;
}

/**
 * Whether logging this lesson now completes it. Any earlier or on another day,
 * the API records a separate lesson instead.
 */
export function canLogNow(
  lesson: Pick<TimedLesson, "date" | "status">,
  timezone: string,
  now: Date,
): boolean {
  const start = new Date(lesson.date);
  return (
    (lesson.status === "SCHEDULED" || lesson.status === "MISSED") &&
    getLocalDay(start, timezone) === getLocalDay(now, timezone) &&
    start.getTime() <= now.getTime() + LOG_EARLY_MINUTES * 60_000
  );
}
