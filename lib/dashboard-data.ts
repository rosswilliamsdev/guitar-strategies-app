/**
 * @fileoverview Loads what the teacher and student dashboards show.
 */
import { formatInTimeZone } from "date-fns-tz";
import type { Lesson } from "@prisma/client";
import { prisma } from "@/lib/db";
import { log } from "@/lib/logger";
import { getPreview } from "@/lib/html-preview";
import { generateRecurringLessons } from "@/lib/recurring-lessons";
import { addCalendarDays, getLocalDay, toInstant } from "@/lib/schedule-time";

// Helper function to format dates
function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Creates today's weekly lessons if they don't exist yet, as the schedule does.
 * The dashboard still loads if that fails.
 */
async function prepareTodaysLessons(userId: string, now: Date) {
  const teacher = await prisma.teacherProfile.findUnique({
    where: { userId },
    select: { id: true, timezone: true },
  });
  if (!teacher) return;

  const today = getLocalDay(now, teacher.timezone);
  try {
    await generateRecurringLessons(
      teacher.id,
      toInstant(today, "00:00", teacher.timezone),
      new Date(
        toInstant(addCalendarDays(today, 1), "00:00", teacher.timezone).getTime() - 1,
      ),
    );
  } catch (error) {
    log.error("Couldn't create today's weekly lessons", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function getTeacherData(userId: string) {
  try {
    const now = new Date();
    await prepareTodaysLessons(userId, now);

    // Get teacher profile
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId },
      include: {
        students: {
          where: { isActive: true },
          include: { user: true },
        },
        lessons: {
          include: { student: { include: { user: true } } },
          orderBy: { date: "desc" },
        },
        libraryItems: true,
        lessonSettings: true,
      },
    });

    if (!teacherProfile) {
      return null;
    }

    const { timezone } = teacherProfile;
    const today = getLocalDay(now, timezone);
    const todaysLessons = teacherProfile.lessons
      .filter(
        (lesson) =>
          lesson.status !== "CANCELLED" &&
          getLocalDay(lesson.date, timezone) === today,
      )
      .reverse() // Earliest first
      .map((lesson) => ({
      id: lesson.id,
      studentId: lesson.studentId,
      studentName: lesson.student.user.name,
      date: lesson.date.toISOString(),
      time: formatInTimeZone(lesson.date, timezone, "h:mm a"),
      duration: lesson.duration,
      status: lesson.status as string,
    }));

    // Calculate stats
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const lessonsThisWeek = teacherProfile.lessons.filter(
      (lesson) => lesson.status === 'COMPLETED' && new Date(lesson.date) >= startOfWeek
    ).length;

    const lessonsThisMonth = teacherProfile.lessons.filter(
      (lesson) => lesson.status === 'COMPLETED' && new Date(lesson.date) >= startOfMonth
    ).length;

    // Calculate monthly earnings based on actual lesson settings and durations
    const monthlyEarnings = teacherProfile.lessons
      .filter(
        (lesson) =>
          new Date(lesson.date) >= startOfMonth && lesson.status === "COMPLETED"
      )
      .reduce((total, lesson) => {
        // Use actual lesson duration and teacher's rates from lesson settings
        const lessonSettings = teacherProfile.lessonSettings;
        if (!lessonSettings) return total;

        const rate =
          lesson.duration === 60
            ? lessonSettings.price60Min || 0
            : lessonSettings.price30Min || 0;

        return total + rate;
      }, 0);

    const ratingsWithValues = teacherProfile.lessons
      .map((l) => l.studentRating)
      .filter((rating) => rating !== null && rating !== undefined) as number[];

    const avgRating =
      ratingsWithValues.length > 0
        ? ratingsWithValues.reduce((sum, rating) => sum + rating, 0) /
          ratingsWithValues.length
        : null;

    // Recent lessons (completed only)
    const recentLessons = teacherProfile.lessons
      .filter((lesson) => lesson.status === "COMPLETED")
      .slice(0, 5)
      .map((lesson) => ({
        id: lesson.id,
        studentName: lesson.student.user.name,
        date: formatDate(lesson.date),
        duration: lesson.duration,
        status: lesson.status as string,
        notes: lesson.notes,
      }));

    return {
      teacherId: teacherProfile.id,
      stats: {
        activeStudents: teacherProfile.students.length,
        lessonsThisWeek,
        lessonsThisMonth,
        monthlyEarnings,
        avgRating,
        totalLessons: teacherProfile.lessons.length,
        libraryItems: teacherProfile.libraryItems.length,
      },
      today: {
        label: formatInTimeZone(now, timezone, "EEEE, MMMM d"),
        timezone,
        lessons: todaysLessons,
      },
      recentLessons,
      teacherProfile: {
        bio: teacherProfile.bio,
        hourlyRate: teacherProfile.hourlyRate ?? undefined,
      },
    };
  } catch (error) {
    log.error("Error fetching teacher data:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return null;
  }
}

const toRecentLesson = (lesson: Lesson, timezone: string) => ({
  id: lesson.id,
  date: formatInTimeZone(lesson.date, timezone, "MMM d, yyyy"),
  duration: lesson.duration,
  preview: getPreview(lesson.notes),
});

export async function getStudentData(userId: string) {
  try {
    log.info("Looking for student with userId", { userId });

    // Get student profile
    const studentProfile = await prisma.studentProfile.findUnique({
      where: { userId },
      include: {
        user: true,
        teacher: {
          include: { user: true },
        },
        lessons: {
          orderBy: { date: "desc" },
        },
      },
    });

    log.info("Student profile found", { found: !!studentProfile });

    if (!studentProfile) {
      return null;
    }

    // Calculate stats
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const lessonsThisMonth = studentProfile.lessons.filter(
      (lesson) =>
        new Date(lesson.date) >= startOfMonth && lesson.status === "COMPLETED"
    ).length;

    const completedLessons = studentProfile.lessons.filter(
      (lesson) => lesson.status === "COMPLETED"
    ).length;

    const ratingsWithValues = studentProfile.lessons
      .map((l) => l.teacherRating)
      .filter((rating) => rating !== null && rating !== undefined) as number[];

    const avgLessonRating =
      ratingsWithValues.length > 0
        ? ratingsWithValues.reduce((sum, rating) => sum + rating, 0) /
          ratingsWithValues.length
        : null;

    // Newest first, so the last one still to come is the next
    const { timezone } = studentProfile.teacher;
    const nextLesson = studentProfile.lessons.findLast(
      (lesson) => lesson.status === "SCHEDULED" && lesson.date > now,
    );
    const recentLessons = studentProfile.lessons
      .filter((lesson) => lesson.status === "COMPLETED")
      .slice(0, 4)
      .map((lesson) => toRecentLesson(lesson, timezone));

    return {
      studentId: studentProfile.id,
      stats: {
        totalLessons: studentProfile.lessons.length,
        lessonsThisMonth,
        practiceStreak: 7, // TODO: Calculate based on actual practice data
        avgLessonRating,
        completedLessons,
      },
      nextLesson: nextLesson && {
        day: formatInTimeZone(nextLesson.date, timezone, "EEEE, MMMM d"),
        time: formatInTimeZone(nextLesson.date, timezone, "h:mm a"),
        duration: nextLesson.duration,
      },
      recentLessons,
      studentProfile: {
        teacherName: studentProfile.teacher.user.name,
        teacherEmail: studentProfile.teacher.user.email,
        goals: studentProfile.goals,
        instrument: studentProfile.instrument,
      },
    };
  } catch (error) {
    log.error("Error fetching student data:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return null;
  }
}
