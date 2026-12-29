"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface StudentListProps {
  students: Array<{
    id: string;
    name: string;
    instrument: string;
    /** When they come next, in the teacher's timezone */
    nextLesson: { weekday: string; time: string } | null;
  }>;
}

export function StudentList({ students }: StudentListProps) {
  const [query, setQuery] = useState("");
  const matches = students.filter(({ name }) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  if (students.length === 0) {
    return (
      <Card className="p-8 text-center">
        <h2 className="mb-2 text-lg font-medium">No students yet</h2>
        <p className="mb-4 text-muted-foreground">
          Start by inviting your first student to join your teaching platform.
        </p>
        <Button asChild>
          <Link href="/students/invite">Invite First Student</Link>
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 className="text-lg font-semibold" aria-live="polite">
          {matches.length} {matches.length === 1 ? "Student" : "Students"}
        </h2>
        <div className="relative w-full sm:w-72">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search students"
            aria-label="Search students"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {matches.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          No students match &ldquo;{query.trim()}&rdquo;.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {matches.map(({ id, name, instrument, nextLesson }) => (
              <li
                key={id}
                className="relative flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted sm:px-6"
              >
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:items-center sm:gap-6">
                  <div className="min-w-0">
                    <Link
                      href={`/students/${id}`}
                      // Covers the row, so all of it opens the student
                      className="break-words font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                    >
                      {name}
                    </Link>
                    <p className="text-sm capitalize text-muted-foreground">
                      {instrument}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {nextLesson ? (
                      <>
                        Next:{" "}
                        <span className="hidden sm:inline">
                          {nextLesson.weekday},{" "}
                        </span>
                        {nextLesson.time}
                      </>
                    ) : (
                      "No lesson booked"
                    )}
                  </p>
                </div>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="relative shrink-0"
                >
                  <Link
                    href={`/lessons/new?studentId=${id}`}
                    aria-label={`New lesson with ${name}`}
                  >
                    New Lesson
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
