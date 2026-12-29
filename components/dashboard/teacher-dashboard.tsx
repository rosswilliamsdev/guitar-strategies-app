"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ProfileValidationAlert } from "@/components/teacher/profile-validation-alert";
import { SkeletonDashboardCard, Skeleton } from "@/components/ui/skeleton";
import { formatCents } from "@/lib/money";
import { TodaysLessons, type TodaysLessonsProps } from "./todays-lessons";

export interface TeacherDashboardProps {
  teacherId: string;
  hideTitle?: boolean;
  stats: {
    activeStudents: number;
    lessonsThisWeek: number;
    lessonsThisMonth: number;
    monthlyEarnings: number;
    avgRating: number | null;
    totalLessons: number;
    libraryItems: number;
  };
  today: TodaysLessonsProps;
  recentLessons: Array<{
    id: string;
    studentName: string;
    date: string;
    duration: number;
    status: string;
    notes?: string | null;
  }>;
  teacherProfile?: {
    bio?: string | null;
    hourlyRate?: number;
  };
  loading?: boolean;
}

export function TeacherDashboard({
  teacherId,
  hideTitle = false,
  stats,
  today,
  recentLessons,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  teacherProfile: _,
  loading = false,
}: TeacherDashboardProps) {
  const totals = [
    { label: "Active students", value: stats.activeStudents },
    { label: "Lessons this week", value: stats.lessonsThisWeek },
    { label: "Earned this month", value: formatCents(stats.monthlyEarnings) },
    { label: "Library files", value: stats.libraryItems },
  ];

  if (loading) {
    return (
      <div className="space-y-8">
        {/* Welcome Section Skeleton */}
        <div>
          <Skeleton className="h-9 w-64 mb-2" />
          <Skeleton className="h-5 w-96" />
        </div>

        {/* Quick Actions & Recent Lessons Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-6">
            <Skeleton className="h-6 w-32 mb-4" />
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          </Card>
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-8 w-20" />
            </div>
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="py-2 border-b border-border last:border-b-0"
                >
                  <Skeleton className="h-4 w-32 mb-1" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Stats Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonDashboardCard key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Profile Validation Alert */}
      <ProfileValidationAlert teacherId={teacherId} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        {!hideTitle && (
          <div>
            <h1 className="text-3xl font-semibold text-foreground">
              Teacher Dashboard
            </h1>
            <p className="mt-2 text-muted-foreground">
              Ready to teach? Here&apos;s what&apos;s happening today.
            </p>
          </div>
        )}
        <Button asChild>
          <Link href="/lessons/new">New Lesson</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <TodaysLessons {...today} />
        </div>

        <Card className="p-4 sm:p-6 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">Recent Lessons</h2>
            <Button asChild variant="outline" size="sm">
              <Link href="/lessons">View All</Link>
            </Button>
          </div>
          {recentLessons.length > 0 ? (
            <ul className="divide-y">
              {recentLessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    href={`/lessons/${lesson.id}`}
                    className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-muted"
                  >
                    <span className="min-w-0 break-words font-medium">
                      {lesson.studentName}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {lesson.date}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-muted-foreground">
              Lessons you log will appear here.
            </p>
          )}
        </Card>
      </div>

      <Card>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border lg:grid-cols-4">
          {totals.map(({ label, value }) => (
            <div key={label} className="flex flex-col-reverse bg-white p-4 sm:p-5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
