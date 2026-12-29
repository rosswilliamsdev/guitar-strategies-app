"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import Link from "next/link";
import { format } from "date-fns";
import { DATE_FILTERS, getDateRange, type DateFilter } from "@/lib/lesson-filters";
import { cn } from "@/lib/utils";
import { SkeletonLessonCard, Skeleton } from "@/components/ui/skeleton";
import {
  Calendar,
  Clock,
  User,
  FileText,
  Search,
  CalendarDays,
  AlertCircle,
  ArrowUpDown,
  Trash2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
// Utility function to strip HTML tags and return plain text
const stripHtml = (html: string): string => {
  const tmp = document.createElement("DIV");
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || "";
};

interface Lesson {
  id: string;
  date: string;
  duration: number;
  notes?: string;
  homework?: string;
  progress?: string;
  focusAreas?: string;
  songsPracticed?: string;
  nextSteps?: string;
  status: string;
  student: {
    id: string;
    user: {
      name: string;
    };
  };
  teacher: {
    user: {
      name: string;
    };
  };
}

interface LessonListProps {
  userRole: string;
  /** Students this teacher has logged lessons with, for the filter */
  students?: Array<{ id: string; user: { name: string } }>;
}

const PAGE_SIZE = 30;
/** The most the API returns at once */
const MAX_PAGE_SIZE = 100;

interface LessonPage {
  data: Lesson[];
  pagination: { total: number; hasMore: boolean };
}

/** Loads the newest `count` completed lessons, over several requests if needed. */
async function fetchLessons(
  filters: { dateFilter: DateFilter; studentId: string },
  count: number,
  signal: AbortSignal,
): Promise<{ lessons: Lesson[]; total: number }> {
  const { from, to } = getDateRange(filters.dateFilter, new Date());
  const params = new URLSearchParams({
    status: "COMPLETED",
    limit: String(Math.min(count, MAX_PAGE_SIZE)),
  });
  if (from) params.set("dateFrom", from.toISOString());
  if (to) params.set("dateTo", to.toISOString());
  if (filters.studentId !== "all") params.set("studentId", filters.studentId);

  // By ID, because a lesson logged between requests moves the others along
  const lessons = new Map<string, Lesson>();
  for (let page = 1; ; page += 1) {
    params.set("page", String(page));
    const response = await fetch(`/api/lessons?${params}`, {
      cache: "no-store",
      signal,
    });
    if (!response.ok) throw new Error("Failed to fetch lessons");
    const { data, pagination }: LessonPage = await response.json();
    for (const lesson of data) lessons.set(lesson.id, lesson);
    if (!pagination.hasMore || lessons.size >= count) {
      return { lessons: [...lessons.values()], total: pagination.total };
    }
  }
}

export function LessonList({ userRole, students = [] }: LessonListProps) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [total, setTotal] = useState(0);
  // The first load shows a skeleton. Later ones keep the list on screen.
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<string>("all");
  // Default to 'thisMonth' for teachers, 'all' for students
  const [dateFilter, setDateFilter] = useState<DateFilter>(
    userRole === "TEACHER" ? "thisMonth" : "all"
  );
  const [sortOrder, setSortOrder] = useState<"latest" | "earliest">("latest");
  const [cancellingLessons, setCancellingLessons] = useState<Set<string>>(
    new Set()
  );
  const [confirmCancelLesson, setConfirmCancelLesson] = useState<string | null>(
    null
  );
  const [confirmDeleteLesson, setConfirmDeleteLesson] = useState<string | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // The API can't search notes or sort oldest first, so those need every lesson
  const search = searchTerm.trim().toLowerCase();
  const needsAll = search !== "" || sortOrder === "earliest";

  const request = useRef<AbortController | null>(null);
  const load = useCallback(
    async (count: number) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setRefreshing(true);
      try {
        const result = await fetchLessons(
          { dateFilter, studentId: selectedStudent },
          count,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setLessons(result.lessons);
        setTotal(result.total);
        setError("");
      } catch {
        if (controller.signal.aborted) return;
        setError("Failed to load lessons");
      }
      setLoading(false);
      setRefreshing(false);
    },
    [dateFilter, selectedStudent],
  );

  useEffect(() => {
    void load(needsAll ? Infinity : PAGE_SIZE);
    return () => request.current?.abort();
  }, [load, needsAll]);

  // Refetch what's shown when the teacher or student comes back to the tab
  const shownCount = useRef(0);
  shownCount.current = lessons.length;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void load(needsAll ? Infinity : Math.max(PAGE_SIZE, shownCount.current));
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load, needsAll]);

  const handleCancelLesson = async (lessonId: string) => {
    setCancellingLessons((prev) => new Set(prev).add(lessonId));

    try {
      const response = await fetch(`/api/lessons/${lessonId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to cancel lesson");
      }

      // Remove the cancelled lesson from the local state
      setLessons((prev) => prev.filter((lesson) => lesson.id !== lessonId));
      setTotal((prev) => Math.max(0, prev - 1));

      // Close modals only after successful deletion
      setConfirmCancelLesson(null);
      setConfirmDeleteLesson(null);
    } catch (error: unknown) {
      console.error("Error cancelling lesson:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      setErrorMessage(error instanceof Error ? error.message : "Failed to cancel lesson");
    } finally {
      setCancellingLessons((prev) => {
        const newSet = new Set(prev);
        newSet.delete(lessonId);
        return newSet;
      });
    }
  };

  // Dates and students are filtered by the API, and the search happens here
  const filteredLessons = useMemo(() => {
    const matching = lessons.filter((lesson) => {
      if (!search) return true;
      const content = [
        lesson.notes,
        lesson.homework,
        lesson.progress,
        lesson.focusAreas,
        lesson.songsPracticed,
        lesson.nextSteps,
        lesson.student.user.name,
        lesson.teacher.user.name,
      ]
        .filter(Boolean)
        .join(" ");
      return stripHtml(content).toLowerCase().includes(search);
    });

    const direction = sortOrder === "latest" ? -1 : 1;
    return matching.sort(
      (a, b) =>
        direction * (new Date(a.date).getTime() - new Date(b.date).getTime()),
    );
  }, [lessons, search, sortOrder]);

  // Until the rest has loaded, a search has only checked part of the lessons
  const isSearching = needsAll && refreshing && lessons.length < total;
  const resultCount = search ? filteredLessons.length : total;

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Search and Filter Controls Skeleton */}
        <Card className="p-6">
          <div className="flex flex-col gap-4">
            <div className="w-full">
              <Skeleton className="h-10 w-full" />
            </div>
            <div className="flex flex-col sm:flex-row gap-4">
              {userRole === "TEACHER" && <Skeleton className="h-10 w-full sm:w-48" />}
              <Skeleton className="h-10 w-full sm:w-48" />
            </div>
          </div>
        </Card>

        {/* Results Header Skeleton */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-10 w-full sm:w-40" />
        </div>

        {/* Lesson Cards Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonLessonCard key={index} />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="p-8 text-center">
        <p className="text-red-600 mb-4">{error}</p>
        <Button onClick={() => window.location.reload()} variant="secondary">
          Try Again
        </Button>
      </Card>
    );
  }

  // Only when there are no lessons at all, not when the filters hide them
  const hasLessons =
    lessons.length > 0 ||
    refreshing ||
    (userRole === "TEACHER" ? students.length > 0 : dateFilter !== "all");
  if (!hasLessons) {
    return (
      <Card className="p-8 text-center">
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No lessons yet
        </h3>
        <p className="text-gray-600 mb-4">
          {userRole === "TEACHER"
            ? "Start by creating your first lesson with a student."
            : "No completed lessons yet. Your teacher will log lessons here after each session."}
        </p>
        {userRole === "TEACHER" && (
          <Link href="/lessons/new">
            <Button>New Lesson</Button>
          </Link>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search and Filter Controls */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col gap-4">
          <div className="w-full">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search notes"
                aria-label="Search lesson notes"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-4">
            {userRole === "TEACHER" && students.length > 0 && (
              <Select
                value={selectedStudent}
                onValueChange={setSelectedStudent}
              >
                <SelectTrigger className="w-full sm:w-48">
                  <User className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="All Students" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Students</SelectItem>
                  {students.map((student) => (
                    <SelectItem key={student.id} value={student.id}>
                      {student.user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Select
              value={dateFilter}
              onValueChange={(value) => setDateFilter(value as DateFilter)}
            >
              <SelectTrigger className="w-full sm:w-48">
                <CalendarDays className="h-4 w-4 mr-2" />
                <SelectValue placeholder="All Time" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DATE_FILTERS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Results */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-foreground" aria-live="polite">
            {isSearching ? (
              "Searching…"
            ) : (
              <>
                {resultCount} {resultCount === 1 ? "Lesson" : "Lessons"}
                {search && ` matching "${searchTerm.trim()}"`}
              </>
            )}
          </h2>
          <Select
            value={sortOrder}
            onValueChange={(value) =>
              setSortOrder(value as "latest" | "earliest")
            }
          >
            <SelectTrigger className="w-full sm:w-40">
              <ArrowUpDown className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">Latest First</SelectItem>
              <SelectItem value="earliest">Earliest First</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filteredLessons.length === 0 && !refreshing ? (
          <Card className="p-8 text-center">
            <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">
              No lessons found
            </h3>
            <p className="text-muted-foreground mb-4">
              Try adjusting your search or filter criteria.
            </p>
            <Button
              onClick={() => {
                setSearchTerm("");
                setSelectedStudent("all");
                setDateFilter("all");
              }}
              variant="secondary"
            >
              Clear Filters
            </Button>
          </Card>
        ) : (
          <div
            className={cn(
              "grid grid-cols-1 gap-3 transition-opacity md:grid-cols-2 lg:grid-cols-3",
              refreshing && "opacity-60",
            )}
          >
            {filteredLessons.map((lesson) => (
              <Card
                key={lesson.id}
                className="relative transition-shadow hover:shadow-lg"
              >
                <Link href={`/lessons/${lesson.id}`} className="block rounded-xl p-3">
                  <div className={cn("space-y-1", userRole === "TEACHER" && "pr-9")}>
                    {/* Header with date, time, and duration */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2 text-xs text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        <span>{format(new Date(lesson.date), "MMM d")}</span>
                        <span>•</span>
                        <Clock className="h-3 w-3" />
                        <span>{format(new Date(lesson.date), "h:mm a")}</span>
                        <span>•</span>
                        <span>{lesson.duration}min</span>
                      </div>
                    </div>

                    {/* Student/Teacher name and buttons */}

                    <div className="flex items-center justify-between space-x-2">
                      <span className="font-medium text-sm text-foreground truncate flex-1">
                        {userRole === "TEACHER"
                          ? lesson.student.user.name
                          : lesson.teacher.user.name}
                      </span>
                      <div className="flex items-center space-x-1">
                        {/* Cancel button - only show for future lessons and scheduled status */}
                        {lesson.status === "SCHEDULED" &&
                          new Date(lesson.date) > new Date() && (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => setConfirmCancelLesson(lesson.id)}
                              disabled={cancellingLessons.has(lesson.id)}
                              className="text-xs px-2 py-1 h-6"
                            >
                              {cancellingLessons.has(lesson.id)
                                ? "..."
                                : "Cancel"}
                            </Button>
                          )}
                      </div>
                    </div>

                    {/* Notes preview */}
                    {lesson.notes && (
                      <div className="text-xs text-muted-foreground">
                        <p className="line-clamp-1 leading-tight">
                          {stripHtml(lesson.notes)}
                        </p>
                      </div>
                    )}
                  </div>
                </Link>
                {userRole === "TEACHER" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setConfirmDeleteLesson(lesson.id)}
                    disabled={cancellingLessons.has(lesson.id)}
                    aria-label={`Delete lesson with ${lesson.student.user.name} on ${format(new Date(lesson.date), "MMMM d")}`}
                    className="absolute right-1 top-1 text-muted-foreground hover:text-red-600 hover:shadow-none"
                  >
                    <Trash2 />
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}

        {!needsAll && lessons.length < total && (
          <div className="flex flex-col items-center gap-2 pt-2">
            <p className="text-sm text-muted-foreground">
              Showing {lessons.length} of {total}
            </p>
            <Button
              variant="outline"
              onClick={() => load(lessons.length + PAGE_SIZE)}
              disabled={refreshing}
            >
              {refreshing ? "Loading more…" : "Load More"}
            </Button>
          </div>
        )}
      </div>

      {/* Cancel Lesson Confirmation Dialog */}
      <Dialog
        open={!!confirmCancelLesson}
        onOpenChange={() => setConfirmCancelLesson(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Lesson</DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel this lesson? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmCancelLesson(null)}
            >
              Keep Lesson
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                confirmCancelLesson && handleCancelLesson(confirmCancelLesson)
              }
            >
              Cancel Lesson
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Lesson Confirmation Dialog */}
      <Dialog
        open={!!confirmDeleteLesson}
        onOpenChange={() => setConfirmDeleteLesson(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Lesson</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this lesson? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setConfirmDeleteLesson(null)}
            >
              Keep Lesson
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                confirmDeleteLesson && handleCancelLesson(confirmDeleteLesson)
              }
              disabled={
                confirmDeleteLesson
                  ? cancellingLessons.has(confirmDeleteLesson)
                  : false
              }
            >
              {confirmDeleteLesson && cancellingLessons.has(confirmDeleteLesson)
                ? "Deleting..."
                : "Delete Lesson"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Error Dialog */}
      <Dialog open={!!errorMessage} onOpenChange={() => setErrorMessage(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-500" />
              Error
            </DialogTitle>
            <DialogDescription className="text-foreground">
              {errorMessage}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setErrorMessage(null)}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
