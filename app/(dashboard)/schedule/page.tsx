import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { TeacherScheduleView } from "@/components/schedule/teacher-schedule-view";
import { getLessonsWithRecurring } from "@/lib/recurring-lessons";
import {
  addCalendarDays,
  getDayOfWeek,
  getLocalDay,
  toInstant,
} from "@/lib/schedule-time";

// Force dynamic rendering and disable caching for this page
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function SchedulePage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role === "STUDENT") {
    redirect("/scheduling");
  }

  if (session.user.role === "ADMIN") {
    redirect("/admin/lessons");
  }

  // Get teacher profile
  const teacher = await prisma.teacherProfile.findUnique({
    where: { userId: session.user.id },
    include: {
      user: true,
    },
  });

  if (!teacher) {
    redirect("/dashboard");
  }

  // Twelve full weeks (Monday to Sunday) in the teacher's timezone, starting
  // with this one, including auto-generated recurring lessons
  const { timezone } = teacher;
  const today = getLocalDay(new Date(), timezone);
  const monday = addCalendarDays(today, -((getDayOfWeek(today) + 6) % 7));
  const startDate = toInstant(monday, "00:00", timezone);
  const endDate = new Date(
    toInstant(addCalendarDays(monday, 12 * 7), "00:00", timezone).getTime() - 1,
  );

  const upcomingLessons = await getLessonsWithRecurring(
    teacher.id,
    startDate,
    endDate
  );

  // Get teacher availability for the next 12 weeks
  const availability = await prisma.teacherAvailability.findMany({
    where: {
      teacherId: teacher.id,
    },
  });

  // Get lesson settings
  const lessonSettings = await prisma.teacherLessonSettings.findUnique({
    where: {
      teacherId: teacher.id,
    },
  });

  // Get teacher's students
  const students = await prisma.studentProfile.findMany({
    where: {
      teacherId: teacher.id,
      isActive: true,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      user: {
        name: "asc",
      },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-foreground">Schedule</h1>
        <p className="text-muted-foreground mt-2">
          View and manage your upcoming lessons and availability
        </p>
      </div>

      <TeacherScheduleView
        teacherId={teacher.id}
        upcomingLessons={upcomingLessons}
        availability={availability}
        lessonSettings={lessonSettings}
        students={students}
        timezone={timezone}
      />
    </div>
  );
}