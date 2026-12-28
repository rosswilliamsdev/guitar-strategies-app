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
import { cn } from "@/lib/utils";
import {
  Calendar,
  Settings,
  ChevronLeft,
  ChevronRight,
  Plus,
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
import {
  SLOT_MINUTES,
  getLocalDay,
  getLocalTime,
  isWithinAvailability,
  minutesToTime,
  rangesOverlap,
  timeToMinutes,
  toInstant,
} from "@/lib/schedule-time";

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

interface UpcomingLesson {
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

interface TeacherAvailability {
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

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

// Days in this view are calendar days: local-midnight Dates whose year, month
// and date are the ones shown. Times always go through the teacher's timezone,
// which can differ from the browser's.
const getDayKey = (day: Date): string => format(day, "yyyy-MM-dd");

const getTodayIn = (timezone: string): Date =>
  new Date(`${getLocalDay(new Date(), timezone)}T00:00:00`);

const getLessonDay = (lesson: UpcomingLesson, timezone: string): string =>
  getLocalDay(new Date(lesson.date), timezone);

/** Minutes after midnight -> "h:mm a" */
const formatMinutes = (minutes: number): string =>
  format(new Date(2000, 0, 1, 0, minutes), "h:mm a");

/**
 * Rows for the grid, in minutes after midnight. Lessons outside the
 * availability (for example, after it was changed) still get a row.
 */
const generateTimeSlots = (
  availability: TeacherAvailability[],
  lessons: UpcomingLesson[],
  timezone: string,
): number[] => {
  const ranges = [
    ...availability
      .filter((slot) => slot.isActive)
      .map((slot) => ({
        start: timeToMinutes(slot.startTime),
        end: timeToMinutes(slot.endTime),
      })),
    ...lessons.map((lesson) => {
      const start = timeToMinutes(
        getLocalTime(new Date(lesson.date), timezone),
      );
      return { start, end: start + lesson.duration };
    }),
  ];
  if (ranges.length === 0) return [];

  // Round down to the nearest 30-minute increment
  const earliest = Math.min(...ranges.map((range) => range.start));
  const latest = Math.max(...ranges.map((range) => range.end));
  const slots: number[] = [];
  for (
    let minutes = Math.floor(earliest / SLOT_MINUTES) * SLOT_MINUTES;
    minutes < Math.min(latest, 24 * 60);
    minutes += SLOT_MINUTES
  ) {
    slots.push(minutes);
  }
  return slots;
};

type SlotStatus =
  | { type: "not-available" }
  | { type: "open" }
  | { type: "booked"; lessons: UpcomingLesson[] };

// Determine the status of a time slot
const getSlotStatus = (
  day: Date,
  minutes: number,
  availability: TeacherAvailability[],
  lessons: UpcomingLesson[],
  timezone: string,
): SlotStatus => {
  const start = toInstant(getDayKey(day), minutesToTime(minutes), timezone);

  // A 60-minute lesson fills both of its rows. Logged lessons keep the time
  // they were saved, so a row can hold more than one.
  const booked = lessons.filter((lesson) =>
    rangesOverlap(
      { date: new Date(lesson.date), duration: lesson.duration },
      { date: start, duration: SLOT_MINUTES },
    ),
  );
  if (booked.length > 0) {
    return { type: "booked", lessons: booked };
  }

  if (
    start < new Date() ||
    !isWithinAvailability(availability, minutes, SLOT_MINUTES)
  ) {
    return { type: "not-available" };
  }

  return { type: "open" };
};

// Render content for a time slot based on its status
const renderSlotContent = (
  status: SlotStatus,
  onOpenSlotClick?: () => void,
  onLessonClick?: (lesson: UpcomingLesson) => void,
): React.ReactNode => {
  switch (status.type) {
    case "not-available":
      return (
        <div className="w-full h-8 bg-gray-50 rounded flex items-center justify-center">
          <span className="text-xs text-gray-400">—</span>
        </div>
      );

    case "open":
      return (
        <button
          onClick={onOpenSlotClick}
          className="w-full h-8 bg-green-50 border border-green-200 rounded flex items-center justify-center hover:bg-green-100 transition-colors cursor-pointer group"
          title="Click to book a student"
        >
          <Plus className="h-3 w-3 text-green-700 mr-1 opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="text-xs text-green-700 font-medium">Open</span>
        </button>
      );

    case "booked":
      return (
        <div className="w-full flex gap-1">
          {status.lessons.map((lesson) => (
            <button
              key={lesson.id}
              onClick={() => onLessonClick?.(lesson)}
              className="flex-1 min-w-0 h-8 bg-blue-100 border border-blue-300 rounded px-1 sm:px-2 cursor-pointer hover:bg-blue-200 transition-colors flex items-center justify-center"
              title="Click to manage lesson"
            >
              <p className="text-xs font-medium text-blue-900 truncate">
                {lesson.student.user.name}
              </p>
            </button>
          ))}
        </div>
      );

    default:
      return null;
  }
};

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
                  Weekly Schedule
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
                className="text-xs sm:text-sm px-2 sm:px-3"
              >
                Day
              </Button>
              <Button
                variant={viewMode === "week" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setViewMode("week")}
                className="text-xs sm:text-sm px-2 sm:px-3"
              >
                Week
              </Button>
            </div>

            {/* Navigation */}
            <Button
              variant="ghost"
              size="sm"
              onClick={viewMode === "day" ? goToPreviousDay : goToPreviousWeek}
              className="hover:bg-transparent hover:text-foreground p-1"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={goToToday}
              className="hover:bg-transparent hover:text-foreground text-xs sm:text-sm px-2 sm:px-3"
            >
              Today
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={viewMode === "day" ? goToNextDay : goToNextWeek}
              className="hover:bg-transparent hover:text-foreground p-1"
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
          <div className="w-full lg:max-w-2xl">
            {(() => {
              // Convert JavaScript day (0=Sunday, 1=Monday, ...) to our Monday-first system (0=Monday, 1=Tuesday, ...)
              const currentDayIndex =
                currentDate.getDay() === 0 ? 6 : currentDate.getDay() - 1;
              const dayAvailability = getAvailabilityForDay(currentDayIndex);
              const dayLessons = getLessonsForDay(currentDate);

              // Generate time slots for this specific day's availability
              const dayTimeSlots = generateTimeSlots(
                dayAvailability,
                dayLessons,
                timezone,
              );

              // Check if teacher has availability set for this day
              if (dayTimeSlots.length === 0) {
                return (
                  <div className="flex items-center justify-center py-12">
                    <div className="text-center space-y-3">
                      <Calendar className="h-12 w-12 text-muted-foreground mx-auto" />
                      <h3 className="text-lg font-medium text-foreground">
                        No availability set
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        You haven&apos;t set your availability for{" "}
                        {format(currentDate, "EEEE")}s
                      </p>
                      <Link href="/settings">
                        <Button variant="primary" size="sm" className="mt-2">
                          <Settings className="h-4 w-4 mr-2" />
                          Set Availability
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {dayTimeSlots.map((timeSlot, index) => {
                    const slotStatus = getSlotStatus(
                      currentDate,
                      timeSlot,
                      dayAvailability,
                      dayLessons,
                      timezone,
                    );

                    return (
                      <div
                        key={timeSlot}
                        className="flex items-center justify-start gap-2 sm:gap-4"
                      >
                        {/* Time label */}
                        <div
                          className={cn(
                            "w-20 sm:w-24 text-xs sm:text-sm font-medium text-foreground text-left py-2 px-2 sm:px-3 -ml-2 sm:-ml-3 rounded-l",
                            index % 2 === 1 && "bg-neutral-200/40",
                          )}
                        >
                          {formatMinutes(timeSlot)}
                        </div>

                        {/* Slot content */}
                        <div className={cn("flex items-center flex-1 pr-2")}>
                          {renderSlotContent(
                            slotStatus,
                            () =>
                              setBookingModal({
                                isOpen: true,
                                date: currentDate,
                                time: timeSlot,
                              }),
                            (lesson) =>
                              setLessonModal({ isOpen: true, lesson }),
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        ) : isMobile && viewMode === "week" ? (
          /* Mobile Weekly view - Accordion style */
          <div className="space-y-2">
            {weekDays.map((day: Date, dayIndex: number) => {
              const isToday = isSameDay(day, getTodayIn(timezone));
              const dayAvailability = getAvailabilityForDay(dayIndex);
              const dayLessons = getLessonsForDay(day);

              // Generate time slots for this day
              const dayTimeSlots = generateTimeSlots(
                dayAvailability,
                dayLessons,
                timezone,
              );

              return (
                <Collapsible key={day.toISOString()}>
                  <CollapsibleTrigger className="w-full p-3 bg-background border rounded-md hover:bg-muted/50 transition-colors">
                    <div className="flex justify-between items-center">
                      <div className="text-left">
                        <h3
                          className={`font-medium text-sm ${
                            isToday ? "text-primary" : "text-foreground"
                          }`}
                        >
                          {format(day, "EEEE, MMM d")}
                        </h3>
                        {isToday && (
                          <Badge className="text-xs bg-primary/10 text-primary border-primary/20 mt-1">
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
                      {dayTimeSlots.length === 0 ? (
                        <div className="text-center py-4">
                          <p className="text-sm text-muted-foreground">
                            No availability set
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {dayTimeSlots.map((timeSlot) => {
                            const slotStatus = getSlotStatus(
                              day,
                              timeSlot,
                              dayAvailability,
                              dayLessons,
                              timezone,
                            );

                            return (
                              <div
                                key={timeSlot}
                                className="flex items-center justify-between gap-2 p-2 rounded border bg-background"
                              >
                                <div className="text-xs font-medium text-foreground whitespace-nowrap">
                                  {formatMinutes(timeSlot)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  {renderSlotContent(
                                    slotStatus,
                                    () =>
                                      setBookingModal({
                                        isOpen: true,
                                        date: day,
                                        time: timeSlot,
                                      }),
                                    (lesson) =>
                                      setLessonModal({ isOpen: true, lesson }),
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </div>
        ) : (
          /* Desktop Weekly view */
          <div className="overflow-x-auto">
            <div className="min-w-[800px]">
              {/* Header row with days */}
              <div className="grid grid-cols-8 gap-px bg-border">
                <div className="bg-background p-3 text-center">
                  <span className="text-sm font-medium text-muted-foreground">
                    Time
                  </span>
                </div>
                {weekDays.map((day: Date, dayIndex: number) => {
                  const isToday = isSameDay(day, getTodayIn(timezone));
                  const dayAvailability = getAvailabilityForDay(dayIndex);
                  const isAvailable = dayAvailability.length > 0;

                  return (
                    <div
                      key={day.toISOString()}
                      className="bg-background p-3 text-center"
                    >
                      <h3
                        className={`font-medium text-sm ${
                          isToday ? "text-primary" : "text-foreground"
                        }`}
                      >
                        {DAYS_OF_WEEK[dayIndex].substring(0, 3)}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {format(day, "MMM d")}
                      </p>
                      {isToday && (
                        <Badge className="text-xs bg-primary/10 text-primary border-primary/20 mt-1">
                          Today
                        </Badge>
                      )}
                      {!isAvailable && (
                        <Badge className="text-xs bg-gray-100 text-gray-600 border-gray-200 mt-1">
                          Not Available
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Time slots grid or no lessons message */}
              <div className="grid grid-cols-8 gap-px bg-border">
                {(() => {
                  const weekTimeSlots = generateTimeSlots(
                    availability,
                    weekDays.flatMap(getLessonsForDay),
                    timezone,
                  );

                  if (weekTimeSlots.length === 0) {
                    return (
                      <div className="col-span-8 bg-background p-12">
                        <div className="text-center space-y-3">
                          <Calendar className="h-12 w-12 text-muted-foreground mx-auto" />
                          <h3 className="text-lg font-medium text-foreground">
                            No availability set
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            You haven&apos;t set your weekly availability yet
                          </p>
                          <Link href="/settings">
                            <Button
                              variant="primary"
                              size="sm"
                              className="mt-2"
                            >
                              <Settings className="h-4 w-4 mr-2" />
                              Set Availability
                            </Button>
                          </Link>
                        </div>
                      </div>
                    );
                  }

                  return weekTimeSlots.map(
                    (timeSlot, slotIndex) => (
                      <React.Fragment key={timeSlot}>
                        {/* Time column */}
                        <div
                          className={cn(
                            "p-2 text-center border-r",
                            slotIndex % 2 === 1
                              ? "bg-neutral-100/90"
                              : "bg-background",
                          )}
                        >
                          <span className="text-xs text-muted-foreground">
                            {formatMinutes(timeSlot)}
                          </span>
                        </div>

                        {/* Day columns */}
                        {weekDays.map((day: Date, dayIndex: number) => {
                          const dayAvailability =
                            getAvailabilityForDay(dayIndex);
                          const dayLessons = getLessonsForDay(day);

                          const slotStatus = getSlotStatus(
                            day,
                            timeSlot,
                            dayAvailability,
                            dayLessons,
                            timezone,
                          );

                          return (
                            <div
                              key={`${day.toISOString()}-${timeSlot}`}
                              className="bg-background min-h-[40px] p-1 flex items-center"
                            >
                              {renderSlotContent(
                                slotStatus,
                                () =>
                                  setBookingModal({
                                    isOpen: true,
                                    date: day,
                                    time: timeSlot,
                                  }),
                                (lesson) =>
                                  setLessonModal({ isOpen: true, lesson }),
                              )}
                            </div>
                          );
                        })}
                      </React.Fragment>
                    ),
                  );
                })()}
              </div>
            </div>
          </div>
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
