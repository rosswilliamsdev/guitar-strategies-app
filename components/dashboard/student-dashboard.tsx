"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface StudentDashboardProps {
  studentId: string;
  nextLesson?: { day: string; time: string; duration: number };
  /** Logged lessons, newest first */
  recentLessons: Array<{
    id: string;
    date: string;
    duration: number;
    /** The start of the notes, as plain text */
    preview: string;
  }>;
  studentProfile: {
    teacherName: string;
    teacherEmail: string;
    goals?: string | null;
    instrument: string;
  };
}

const LINKS = [
  { href: "/library", label: "Library", hint: "Sheet music and practice files" },
  { href: "/curriculums", label: "Checklists", hint: "Track what you're learning" },
  {
    href: "/recommendations",
    label: "Recommendations",
    hint: "Gear and books your teacher suggests",
  },
];

export function StudentDashboard({
  nextLesson,
  recentLessons = [],
  studentProfile,
}: StudentDashboardProps) {
  const [latest, ...earlier] = recentLessons;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-foreground">
          Student Dashboard
        </h1>
        <p className="mt-2 text-muted-foreground">
          Your teacher is {studentProfile.teacherName}.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
        <Card className="p-4 sm:p-6 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">Latest Lesson Notes</h2>
            <Button asChild variant="outline" size="sm">
              <Link href="/lessons">All Lessons</Link>
            </Button>
          </div>
          {latest ? (
            <>
              <p className="text-sm text-muted-foreground">
                {latest.date} • {latest.duration} min
              </p>
              <p className="mt-2 line-clamp-4 break-words text-base">
                {latest.preview || "Your teacher didn't add notes to this lesson."}
              </p>
              <Button asChild className="mt-4 w-full sm:w-auto">
                <Link href={`/lessons/${latest.id}`}>
                  {latest.preview ? "Read Notes" : "View Lesson"}
                </Link>
              </Button>

              {earlier.length > 0 && (
                <>
                  <h3 className="mt-6 text-sm font-medium">Earlier lessons</h3>
                  <ul className="mt-1 divide-y">
                    {earlier.map((lesson) => (
                      <li key={lesson.id}>
                        <Link
                          href={`/lessons/${lesson.id}`}
                          className="-mx-2 flex min-h-11 items-center gap-4 rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-muted"
                        >
                          <span className="w-24 shrink-0 font-medium tabular-nums">
                            {lesson.date}
                          </span>
                          <span className="min-w-0 truncate text-muted-foreground">
                            {lesson.preview || "No notes"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              Notes from your lessons will appear here after your teacher logs
              them.
            </p>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card className="p-4 sm:p-6">
            <h2 className="text-sm font-medium text-muted-foreground">
              Next Lesson
            </h2>
            {nextLesson ? (
              <>
                <p className="mt-1 text-lg font-semibold">{nextLesson.day}</p>
                <p className="text-sm">
                  {nextLesson.time} • {nextLesson.duration} min
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm">
                Nothing booked. Ask {studentProfile.teacherName} to schedule
                your next lesson.
              </p>
            )}
          </Card>

          <Card className="overflow-hidden">
            <ul className="divide-y">
              {LINKS.map(({ href, label, hint }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted sm:px-6"
                  >
                    <span>
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="block text-xs text-muted-foreground">
                        {hint}
                      </span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {studentProfile.goals && (
        <Card className="p-4 sm:p-6">
          <div className="mb-2 flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">Your Learning Goals</h2>
            <Button asChild variant="outline" size="sm">
              <Link href="/settings">Update Goals</Link>
            </Button>
          </div>
          <p className="break-words">{studentProfile.goals}</p>
        </Card>
      )}
    </div>
  );
}
