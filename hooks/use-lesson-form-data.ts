"use client";

import { useQuery } from "@tanstack/react-query";
import type { Lesson } from "@prisma/client";
import type { ChecklistAPIResponse } from "@/types";
import { RequestError, requestJson } from "@/lib/lesson-save";

type LastLesson = Pick<Lesson, "id" | "date" | "notes" | "studentId">;

/** The student's checklists and their teacher's curriculums. */
export function useStudentChecklists(studentId: string) {
  return useQuery({
    queryKey: ["student-checklists", studentId],
    queryFn: async ({ signal }) => {
      try {
        const { checklists } = await requestJson<ChecklistAPIResponse>(
          `/api/student-checklists?studentId=${encodeURIComponent(studentId)}`,
          "Practice progress couldn't be loaded.",
          { signal, cache: "no-store" },
        );
        return checklists;
      } catch (error) {
        // A teacher can edit past lessons of a student who has since moved to
        // another teacher, but no longer sees that student's checklists
        if (error instanceof RequestError && error.status === 404) return [];
        throw error;
      }
    },
    enabled: studentId !== "",
  });
}

/** The student's most recent completed lesson, or null if there isn't one. */
export function useLastLesson(studentId: string) {
  return useQuery({
    queryKey: ["last-lesson", studentId],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        studentId,
        status: "COMPLETED",
        limit: "1",
      });
      const { data } = await requestJson<{ data: LastLesson[] }>(
        `/api/lessons?${params}`,
        "The last lesson couldn't be loaded.",
        { signal, cache: "no-store" },
      );
      return data[0] ?? null;
    },
    enabled: studentId !== "",
  });
}
