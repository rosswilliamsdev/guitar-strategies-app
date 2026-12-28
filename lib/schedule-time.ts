/**
 * @fileoverview Calendar math for scheduling, shared by server and client.
 *
 * Availability and weekly slots are wall-clock times in the teacher's timezone
 * ("Mondays at 16:00"), while lessons are stored as UTC instants. The server
 * runs in UTC and browsers run anywhere, so never derive a day or time with
 * getDay()/getHours(), and never step weeks with addWeeks() on an instant:
 * both go wrong across timezones and daylight saving changes.
 */

import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const SLOT_MINUTES = 30;

export interface AvailabilityWindow {
  startTime: string;
  endTime: string;
}

interface TimeRange {
  date: Date;
  duration: number;
}

/** "16:30" -> 990 */
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** 990 -> "16:30" */
export function minutesToTime(minutes: number): string {
  const pad = (value: number) => value.toString().padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Calendar day (yyyy-MM-dd) of an instant in the given timezone. */
export function getLocalDay(date: Date, timezone: string): string {
  return formatInTimeZone(date, timezone, "yyyy-MM-dd");
}

/** Wall-clock time (HH:mm) of an instant in the given timezone. */
export function getLocalTime(date: Date, timezone: string): string {
  return formatInTimeZone(date, timezone, "HH:mm");
}

/** Day of week of a calendar day: 0 = Sunday, matching the database. */
export function getDayOfWeek(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function addCalendarDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** The instant at which a wall-clock time occurs on a calendar day. */
export function toInstant(day: string, time: string, timezone: string): Date {
  return fromZonedTime(
    `${day}T${minutesToTime(timeToMinutes(time))}:00`,
    timezone,
  );
}

export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  const aEnd = a.date.getTime() + a.duration * 60_000;
  const bEnd = b.date.getTime() + b.duration * 60_000;
  return a.date.getTime() < bEnd && b.date.getTime() < aEnd;
}

/**
 * True when the whole lesson fits in the day's availability. Back-to-back
 * windows (9-12 and 12-5) count as one.
 */
export function isWithinAvailability(
  windows: AvailabilityWindow[],
  startMinutes: number,
  duration: number,
): boolean {
  const endMinutes = startMinutes + duration;
  let coveredUntil = startMinutes;

  const sorted = [...windows].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  );
  for (const window of sorted) {
    if (timeToMinutes(window.startTime) <= coveredUntil) {
      coveredUntil = Math.max(coveredUntil, timeToMinutes(window.endTime));
    }
  }
  return coveredUntil >= endMinutes;
}

/** Every weekly occurrence between two calendar days, inclusive. */
export function getWeeklyOccurrences(
  slot: { dayOfWeek: number; startTime: string },
  fromDay: string,
  toDay: string,
  timezone: string,
): Array<{ day: string; date: Date }> {
  const occurrences: Array<{ day: string; date: Date }> = [];
  const offset = (slot.dayOfWeek - getDayOfWeek(fromDay) + 7) % 7;

  for (
    let day = addCalendarDays(fromDay, offset);
    day <= toDay;
    day = addCalendarDays(day, 7)
  ) {
    occurrences.push({ day, date: toInstant(day, slot.startTime, timezone) });
  }
  return occurrences;
}
