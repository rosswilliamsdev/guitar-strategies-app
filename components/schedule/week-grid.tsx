"use client";

import { format } from "date-fns";
import { Plus } from "lucide-react";
import { getLocalTime, timeToMinutes, SLOT_MINUTES } from "@/lib/schedule-time";
import {
  assignLanes,
  formatMinutes,
  getDayRows,
  getHours,
} from "@/lib/schedule-layout";
import { cn } from "@/lib/utils";
import { LessonStatus } from "./lesson-status";
import type {
  TeacherAvailability,
  UpcomingLesson,
} from "./teacher-schedule-view";

interface WeekGridProps {
  days: Array<{
    date: Date;
    /** yyyy-MM-dd */
    key: string;
    isToday: boolean;
    lessons: UpcomingLesson[];
    windows: TeacherAvailability[];
  }>;
  timezone: string;
  now: Date | null;
  /** Called with minutes after midnight */
  onBook: (date: Date, time: number) => void;
  onSelect: (lesson: UpcomingLesson) => void;
}

const SLOT_HEIGHT = 44;
const COLUMNS = "grid grid-cols-[4.5rem_repeat(7,minmax(0,1fr))]";
const toPixels = (minutes: number) => (minutes / SLOT_MINUTES) * SLOT_HEIGHT;

/** A week side by side: white can be booked, gray can't. */
export function WeekGrid({
  days,
  timezone,
  now,
  onBook,
  onSelect,
}: WeekGridProps) {
  const hours = getHours(
    days.flatMap((day) => day.lessons),
    days.flatMap((day) => day.windows),
    timezone,
  );
  if (!hours) return null;

  const height = toPixels(hours.end - hours.start);
  const times: number[] = [];
  for (let time = hours.start; time < hours.end; time += SLOT_MINUTES) {
    times.push(time);
  }
  const minutesNow = now ? timeToMinutes(getLocalTime(now, timezone)) : null;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[800px]">
        <div className={cn(COLUMNS, "border-b")}>
          <span className="sr-only">Time</span>
          {days.map(({ key, date, isToday }) => (
            <div
              key={key}
              className="col-span-1 px-2 pb-2 text-sm first-of-type:col-start-2"
            >
              <h3
                className={cn(
                  "inline-block rounded-md font-medium",
                  isToday && "bg-turquoise-100 px-2 py-0.5",
                )}
              >
                {format(date, "EEE d")}
                {isToday && <span className="sr-only"> (today)</span>}
              </h3>
            </div>
          ))}
        </div>

        <div className={COLUMNS}>
          <div className="relative" style={{ height }}>
            {times
              .filter((time) => time % 60 === 0)
              .map((time) => (
                <span
                  key={time}
                  className="absolute text-xs tabular-nums text-muted-foreground"
                  style={{ top: toPixels(time - hours.start) + 4 }}
                >
                  {formatMinutes(time)}
                </span>
              ))}
          </div>

          {days.map(({ key, date, isToday, lessons, windows }) => {
            const rows = getDayRows({
              day: key,
              lessons,
              windows,
              timezone,
              now: now ?? new Date(),
            });
            const booked = assignLanes(
              rows.filter((row) => row.type === "lesson"),
            );

            return (
              <div
                key={key}
                className="relative border-l bg-neutral-100"
                style={{ height }}
              >
                {rows.map(
                  (row) =>
                    row.type === "open" && (
                      <button
                        key={row.start}
                        type="button"
                        onClick={() => onBook(date, row.start)}
                        aria-label={`Book a student on ${format(date, "EEEE, MMMM d")} at ${formatMinutes(row.start)}`}
                        className="group absolute inset-x-0 flex items-center justify-center border-b bg-white transition-colors hover:bg-turquoise-50 focus-visible:z-10"
                        style={{
                          top: toPixels(row.start - hours.start),
                          height: toPixels(row.end - row.start),
                        }}
                      >
                        <Plus
                          className="h-3.5 w-3.5 text-neutral-400 group-hover:text-turquoise-700 group-focus-visible:text-turquoise-700"
                          aria-hidden="true"
                        />
                      </button>
                    ),
                )}
                {booked.map(({ lesson, start, end, lane, lanes }) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => onSelect(lesson)}
                    aria-label={`${lesson.student.user.name}, ${format(date, "EEEE")} at ${formatMinutes(start)}`}
                    title={lesson.student.user.name}
                    className={cn(
                      "absolute flex flex-col items-start overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs transition-colors",
                      lesson.status === "COMPLETED"
                        ? "border-border bg-white hover:bg-neutral-50"
                        : "border-turquoise-300 bg-turquoise-100 hover:bg-turquoise-200",
                    )}
                    style={{
                      top: toPixels(start - hours.start) + 1,
                      height: toPixels(end - start) - 2,
                      left: `calc(${(lane / lanes) * 100}% + 2px)`,
                      width: `calc(${100 / lanes}% - 4px)`,
                    }}
                  >
                    <span className="w-full truncate font-medium text-foreground">
                      {lesson.student.user.name}
                    </span>
                    <LessonStatus lesson={lesson} now={now} />
                  </button>
                ))}
                {isToday &&
                  minutesNow !== null &&
                  minutesNow >= hours.start &&
                  minutesNow < hours.end && (
                    <div
                      className="pointer-events-none absolute inset-x-0 h-0.5 bg-turquoise-600"
                      style={{ top: toPixels(minutesNow - hours.start) }}
                      aria-hidden="true"
                    />
                  )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
