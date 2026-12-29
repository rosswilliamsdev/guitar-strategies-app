"use client";

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LessonStatus } from "@/components/schedule/lesson-status";
import { useNow } from "@/hooks/use-now";
import { canLogNow } from "@/lib/schedule-layout";

export interface TodaysLessonsProps {
  /** Today's date, e.g. "Tuesday, January 12" */
  label: string;
  timezone: string;
  lessons: Array<{
    id: string;
    studentId: string;
    studentName: string;
    date: string;
    time: string;
    duration: number;
    status: string;
  }>;
}

/** Who is coming today, with a way to log each lesson once it starts. */
export function TodaysLessons({ label, timezone, lessons }: TodaysLessonsProps) {
  const now = useNow();

  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-2 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Today&apos;s Lessons</h2>
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/schedule">Schedule</Link>
        </Button>
      </div>

      {lessons.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">No lessons today.</p>
      ) : (
        <ul className="divide-y">
          {lessons.map((lesson) => (
            <li key={lesson.id} className="flex min-h-16 items-center gap-3 py-2">
              <span className="w-[4.5rem] shrink-0 text-sm font-medium tabular-nums">
                {lesson.time}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/students/${lesson.studentId}`}
                  className="block break-words text-sm font-medium hover:underline"
                >
                  {lesson.studentName}
                </Link>
                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  {lesson.duration} min
                  <LessonStatus lesson={lesson} now={now} />
                </span>
              </div>
              {lesson.status === "COMPLETED" ? (
                <Button asChild variant="secondary" size="sm">
                  <Link
                    href={`/lessons/${lesson.id}`}
                    aria-label={`View lesson with ${lesson.studentName}`}
                  >
                    View
                  </Link>
                </Button>
              ) : (
                now &&
                canLogNow(lesson, timezone, now) && (
                  <Button asChild size="sm">
                    <Link
                      href={`/lessons/new?studentId=${lesson.studentId}`}
                      aria-label={`Log lesson with ${lesson.studentName}`}
                    >
                      Log Lesson
                    </Link>
                  </Button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
