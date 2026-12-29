"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { BookStudentModal, type LessonDuration } from "./book-student-modal";
import { LessonManagementModal } from "./lesson-management-modal";
import { SkeletonSchedule } from "@/components/ui/skeleton";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Calendar,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import {
  format,
  startOfWeek,
  endOfWeek,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
  isSameDay,
} from "date-fns";
import { getLocalDay, minutesToTime, toInstant } from "@/lib/schedule-time";
import { formatMinutes } from "@/lib/schedule-layout";
import { useNow } from "@/hooks/use-now";
import { DayAgenda } from "./day-agenda";
import { WeekGrid } from "./week-grid";

// Helper function to format timezone names for display
const formatTimezone = (timezone: string): string => {
  const timezoneMap: Record<string, string> = {
    "America/Chicago": "Central Time (CT)",
    "America/New_York": "Eastern Time (ET)",
    "America/Denver": "Mountain Time (MT)",
    "America/Los_Angeles": "Pacific Time (PT)",
    "America/Anchorage": "Alaska Time (AKT)",
    "Pacific/Honolulu": "Hawaii Time (HST)",
    "America/Phoenix": "Arizona Time (MST)",
    UTC: "UTC",
  };

  return timezoneMap[timezone] || timezone;
};

export interface UpcomingLesson {
  id: string;
  date: Date | string; // Can be Date object or ISO string from serialization
  duration: number;
  timezone?: string;
  price?: number;
  status: string;
  student: {
    id: string;
    user: {
      name: string;
      email: string;
    };
  };
}

export interface TeacherAvailability {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

interface LessonSettings {
  id: string;
  allows30Min: boolean;
  allows60Min: boolean;
  price30Min: number;
  price60Min: number;
  advanceBookingDays: number;
}

interface Student {
  id: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

interface TeacherScheduleViewProps {
  teacherId: string;
  upcomingLessons: UpcomingLesson[];
  availability: TeacherAvailability[];
  lessonSettings: LessonSettings | null;
  students: Student[];
  loading?: boolean;
  timezone?: string;
}

// Days in this view are calendar days: local-midnight Dates whose year, month
// and date are the ones shown. Times always go through the teacher's timezone,
// which can differ from the browser's.
const getDayKey = (day: Date): string => format(day, "yyyy-MM-dd");

const getTodayIn = (timezone: string): Date =>
  new Date(`${getLocalDay(new Date(), timezone)}T00:00:00`);

const getLessonDay = (lesson: UpcomingLesson, timezone: string): string =>
  getLocalDay(new Date(lesson.date), timezone);

export function TeacherScheduleView({
  teacherId,
  upcomingLessons,
  availability,
  lessonSettings,
  students,
  loading = false,
  // parent component already passing timezone, cst = fallback
  timezone = "America/Chicago",
}: TeacherScheduleViewProps) {
  const router = useRouter();
  const now = useNow();
  const durations: LessonDuration[] = [];
  if (lessonSettings?.allows30Min ?? true) durations.push(30);
  if (lessonSettings?.allows60Min ?? true) durations.push(60);
  const [viewMode, setViewMode] = useState<"day" | "week">("day");

  // Mobile detection hook
  const [isMobile, setIsMobile] = useState(false);

  React.useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024); // lg breakpoint
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);

    return () => window.removeEventListener("resize", checkMobile);
  }, []);
  const [currentDate, setCurrentDate] = useState(() => getTodayIn(timezone));
  const [bookingModal, setBookingModal] = useState<{
    isOpen: boolean;
    date: Date | null;
    time: number | null;
  }>({
    isOpen: false,
    date: null,
    time: null,
  });

  const [lessonModal, setLessonModal] = useState<{
    isOpen: boolean;
    lesson: UpcomingLesson | null;
  }>({
    isOpen: false,
    lesson: null,
  });

  const handleBookStudent = async (
    studentId: string,
    type: "single" | "recurring",
    duration: LessonDuration,
  ) => {
    if (!bookingModal.date || bookingModal.time === null) return;

    const lessonDate = toInstant(
      getDayKey(bookingModal.date),
      minutesToTime(bookingModal.time),
      timezone,
    );

    const response = await fetch("/api/lessons/book-for-student", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teacherId,
        studentId,
        date: lessonDate.toISOString(),
        duration,
        type,
        indefinite: type === "recurring", // True for indefinite recurring lessons
      }),
    });

    if (!response.ok) {
      const responseText = await response.text();

      let errorMessage = "Failed to book lesson";
      try {
        const errorData = JSON.parse(responseText);
        // API returns { error: "message" } format
        errorMessage = errorData.error || errorData.message || errorMessage;
      } catch {
        errorMessage = `Server error: ${response.status}`;
      }

      throw new Error(errorMessage);
    }

    // Refresh the data to show the new booking while preserving the current view
    router.refresh();
  };

  const handleLessonUpdate = () => {
    // Refresh the data to show the updated lesson while preserving the current view
    router.refresh();
  };

  // Day view navigation
  const goToPreviousDay = () => setCurrentDate(subDays(currentDate, 1));
  const goToNextDay = () => setCurrentDate(addDays(currentDate, 1));
  const goToToday = () => setCurrentDate(getTodayIn(timezone));

  // Week view navigation
  const currentWeek = currentDate;
  const startDate = startOfWeek(currentWeek, { weekStartsOn: 1 });
  const endDate = endOfWeek(currentWeek, { weekStartsOn: 1 });

  // Generate array of days for the week
  const weekDays: Date[] = [];
  let currentDay = new Date(startDate);
  while (currentDay <= endDate) {
    weekDays.push(new Date(currentDay));
    currentDay = addDays(currentDay, 1);
  }

  const goToPreviousWeek = () => setCurrentDate(subWeeks(currentDate, 1));
  const goToNextWeek = () => setCurrentDate(addWeeks(currentDate, 1));

  // Get lessons for a specific day
  const getLessonsForDay = (day: Date) => {
    const dayKey = getDayKey(day);
    return upcomingLessons.filter(
      (lesson) => getLessonDay(lesson, timezone) === dayKey,
    );
  };

  // Get availability for a specific day of week
  const getAvailabilityForDay = (dayOfWeek: number) => {
    // Convert Monday-first index (0-6) to JavaScript's Sunday-first system (0-6)
    // Monday=0 -> Sunday=1, Tuesday=1 -> Monday=2, ..., Sunday=6 -> Saturday=0
    const jsDay = dayOfWeek === 6 ? 0 : dayOfWeek + 1;
    return availability.filter(
      (slot) => slot.dayOfWeek === jsDay && slot.isActive,
    );
  };

  // Monday = 0, matching getAvailabilityForDay
  const getDayIndex = (day: Date) => (day.getDay() + 6) % 7;

  const openBooking = (date: Date, time: number) =>
    setBookingModal({ isOpen: true, date, time });
  const openLesson = (lesson: UpcomingLesson) =>
    setLessonModal({ isOpen: true, lesson });

  const renderDay = (day: Date) => (
    <DayAgenda
      day={getDayKey(day)}
      lessons={getLessonsForDay(day)}
      windows={getAvailabilityForDay(getDayIndex(day))}
      timezone={timezone}
      now={now}
      onBook={(time) => openBooking(day, time)}
      onSelect={openLesson}
    />
  );

  const currentDayHasRows =
    getAvailabilityForDay(getDayIndex(currentDate)).length +
      getLessonsForDay(currentDate).length >
    0;

  return (
    <div className="space-y-6">
      {/* Schedule View */}
      <Card className="p-3 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
          {/* Date display (only for day view) */}
          <div className="flex-1">
            {viewMode === "day" && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-foreground">
                  {format(
                    currentDate,
                    isMobile ? "EEE, MMM d" : "EEEE, MMMM d, yyyy",
                  )}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  All times in{" "}
                  {isMobile ? timezone.split("/")[1] : formatTimezone(timezone)}
                </p>
              </div>
            )}
            {viewMode === "week" && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-foreground">
                  {format(startDate, "MMM d")} – {format(endDate, "MMM d, yyyy")}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  All times in{" "}
                  {isMobile ? timezone.split("/")[1] : formatTimezone(timezone)}
                </p>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1 sm:gap-2">
            {/* View mode toggle */}
            <div className="flex items-center gap-1 mr-2 sm:mr-4">
              <Button
                variant={viewMode === "day" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setViewMode("day")}
                className="px-3 text-sm"
              >
                Day
              </Button>
              <Button
                variant={viewMode === "week" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setViewMode("week")}
                className="px-3 text-sm"
              >
                Week
              </Button>
            </div>

            {/* Navigation */}
            <Button
              variant="ghost"
              size="sm"
              onClick={viewMode === "day" ? goToPreviousDay : goToPreviousWeek}
              aria-label={viewMode === "day" ? "Previous day" : "Previous week"}
              className="min-w-11 p-1 hover:bg-transparent hover:text-foreground md:min-w-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={goToToday}
              className="hover:bg-transparent hover:text-foreground px-3 text-sm"
            >
              Today
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={viewMode === "day" ? goToNextDay : goToNextWeek}
              aria-label={viewMode === "day" ? "Next day" : "Next week"}
              className="min-w-11 p-1 hover:bg-transparent hover:text-foreground md:min-w-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {loading ? (
          /* Loading state */
          <div className="max-w-2xl">
            <SkeletonSchedule days={1} slotsPerDay={8} />
          </div>
        ) : viewMode === "day" ? (
          /* Daily view */
          <div className="w-full lg:max-w-3xl">
            {currentDayHasRows ? (
              renderDay(currentDate)
            ) : (
              <NoAvailability
                message={`You haven't set your availability for ${format(currentDate, "EEEE")}s`}
              />
            )}
          </div>
        ) : isMobile && viewMode === "week" ? (
          /* Mobile Weekly view - Accordion style */
          <div className="space-y-2">
            {weekDays.map((day: Date, dayIndex: number) => {
              const isToday = isSameDay(day, getTodayIn(timezone));
              const dayAvailability = getAvailabilityForDay(dayIndex);
              const dayLessons = getLessonsForDay(day);

              return (
                <Collapsible key={day.toISOString()}>
                  <CollapsibleTrigger className="w-full p-3 bg-background border rounded-md hover:bg-muted/50 transition-colors">
                    <div className="flex justify-between items-center">
                      <div className="text-left">
                        <h3
                          className={`font-medium text-sm ${
                            isToday ? "text-turquoise-700" : "text-foreground"
                          }`}
                        >
                          {format(day, "EEEE, MMM d")}
                        </h3>
                        {isToday && (
                          <Badge className="text-xs bg-primary/10 text-turquoise-700 border-primary/20 mt-1">
                            Today
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="text-xs">
                          {dayLessons.length} lesson
                          {dayLessons.length !== 1 ? "s" : ""}
                        </Badge>
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </div>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-2 p-3 bg-muted/20 rounded-md">
                      {dayAvailability.length + dayLessons.length === 0 ? (
                        <p className="py-4 text-center text-sm text-muted-foreground">
                          No availability set
                        </p>
                      ) : (
                        renderDay(day)
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </div>
        ) : (
          /* Desktop Weekly view */
          availability.some((slot) => slot.isActive) ||
          weekDays.some((day) => getLessonsForDay(day).length > 0) ? (
            <WeekGrid
              days={weekDays.map((day, dayIndex) => ({
                date: day,
                key: getDayKey(day),
                isToday: isSameDay(day, getTodayIn(timezone)),
                lessons: getLessonsForDay(day),
                windows: getAvailabilityForDay(dayIndex),
              }))}
              timezone={timezone}
              now={now}
              onBook={openBooking}
              onSelect={openLesson}
            />
          ) : (
            <NoAvailability message="You haven't set your weekly availability yet" />
          )
        )}
      </Card>

      {/* Booking Modal */}
      {bookingModal.date && bookingModal.time !== null && (
        <BookStudentModal
          isOpen={bookingModal.isOpen}
          onClose={() =>
            setBookingModal({ isOpen: false, date: null, time: null })
          }
          date={bookingModal.date}
          time={formatMinutes(bookingModal.time)}
          students={students}
          durations={durations}
          onBook={handleBookStudent}
        />
      )}

      {/* Lesson Management Modal */}
      {lessonModal.lesson && (
        <LessonManagementModal
          isOpen={lessonModal.isOpen}
          onClose={() => setLessonModal({ isOpen: false, lesson: null })}
          lesson={lessonModal.lesson}
          onUpdate={handleLessonUpdate}
          timezone={timezone}
        />
      )}
    </div>
  );
}

function NoAvailability({ message }: { message: string }) {
  return (
    <div className="space-y-3 py-12 text-center">
      <Calendar className="mx-auto h-12 w-12 text-muted-foreground" />
      <h3 className="text-lg font-medium text-foreground">
        No availability set
      </h3>
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button asChild variant="primary" size="sm">
        <Link href="/settings">
          <Settings />
          Set Availability
        </Link>
      </Button>
    </div>
  );
}
