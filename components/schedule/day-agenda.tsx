"use client";

import { Fragment } from "react";
import { Plus } from "lucide-react";
import { getLocalDay, getLocalTime, timeToMinutes } from "@/lib/schedule-time";
import { formatMinutes, getDayRows } from "@/lib/schedule-layout";
import { cn } from "@/lib/utils";
import { LessonStatus } from "./lesson-status";
import type {
  TeacherAvailability,
  UpcomingLesson,
} from "./teacher-schedule-view";

interface DayAgendaProps {
  /** yyyy-MM-dd */
  day: string;
  lessons: UpcomingLesson[];
  windows: TeacherAvailability[];
  timezone: string;
  now: Date | null;
  /** Called with minutes after midnight */
  onBook: (time: number) => void;
  onSelect: (lesson: UpcomingLesson) => void;
}

/** One day as a list. Longer lessons are taller, and free time is collapsed. */
export function DayAgenda({
  day,
  lessons,
  windows,
  timezone,
  now,
  onBook,
  onSelect,
}: DayAgendaProps) {
  const rows = getDayRows({
    day,
    lessons,
    windows,
    timezone,
    now: now ?? new Date(),
  });

  // The line goes after the rows that have started, so times stay in order. A
  // lesson in progress says so itself.
  const minutesNow =
    now && getLocalDay(now, timezone) === day
      ? timeToMinutes(getLocalTime(now, timezone))
      : null;
  const started =
    minutesNow === null ? [] : rows.filter((row) => row.start <= minutesNow);
  const showNow =
    minutesNow !== null &&
    rows.some((row) => row.end > minutesNow) &&
    !started.some((row) => row.type === "lesson" && row.end > minutesNow);

  const nowLine = minutesNow !== null && (
    <li className="flex items-center gap-3 py-1 text-xs font-medium text-turquoise-700">
      <span className="w-[4.5rem] shrink-0 tabular-nums">
        {formatMinutes(minutesNow)}
      </span>
      <span>Now</span>
      <span className="h-px flex-1 bg-turquoise-500" aria-hidden="true" />
    </li>
  );

  return (
    <ol className="space-y-1.5">
      {rows.map((row, index) => (
        <Fragment
          key={
            row.type === "lesson" ? row.lesson.id : `${row.type}-${row.start}`
          }
        >
          {showNow && index === started.length && nowLine}
          <li className="flex gap-3">
            <span
              className={cn(
                "w-[4.5rem] shrink-0 pt-3 text-sm tabular-nums md:pt-2",
                row.type === "lesson"
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {formatMinutes(row.start)}
            </span>
            {row.type === "lesson" && (
              <button
                type="button"
                onClick={() => onSelect(row.lesson)}
                // 30 minutes is one comfortable tap; longer lessons are taller
                style={{ minHeight: Math.max(48, row.lesson.duration * 1.6) }}
                className={cn(
                  "flex min-w-0 flex-1 items-start justify-between gap-3 rounded-md border px-3 py-2 text-left transition-colors",
                  row.lesson.status === "COMPLETED"
                    ? "border-border bg-white hover:bg-neutral-50"
                    : "border-turquoise-200 bg-turquoise-50 hover:bg-turquoise-100",
                )}
              >
                <span className="min-w-0">
                  <span className="block break-words text-sm font-medium text-foreground">
                    {row.lesson.student.user.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {row.lesson.duration} min
                  </span>
                </span>
                <LessonStatus
                  lesson={row.lesson}
                  now={now}
                  className="pt-0.5"
                />
              </button>
            )}
            {row.type === "open" && (
              <button
                type="button"
                onClick={() => onBook(row.start)}
                aria-label={`Book a student at ${formatMinutes(row.start)}`}
                className="flex min-h-11 flex-1 items-center gap-1.5 rounded-md border border-dashed border-neutral-300 px-3 text-left text-sm text-muted-foreground transition-colors hover:border-turquoise-500 hover:bg-white hover:text-foreground md:min-h-9"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Open
              </button>
            )}
            {row.type === "gap" && (
              <span className="flex-1 py-3 text-sm text-muted-foreground md:py-2">
                {row.past ? "No lessons" : "Not available"} until{" "}
                {formatMinutes(row.end)}
              </span>
            )}
          </li>
        </Fragment>
      ))}
      {showNow && started.length === rows.length && nowLine}
    </ol>
  );
}
