import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { StudentList } from "@/components/students/student-list";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Link from "next/link";

export const metadata = {
  title: "Students",
  description: "Manage your students",
};

export default async function StudentsPage() {
  const session = await getServerSession(authOptions);

  if (!session || session.user.role !== "TEACHER") {
    redirect("/login");
  }

  // Get teacher profile to access students
  const teacherProfile = await prisma.teacherProfile.findUnique({
    where: { userId: session.user.id },
  });

  if (!teacherProfile) {
    return (
      <div className="p-6">
        <Card className="p-6">
          <h1 className="text-2xl font-semibold mb-4">
            Teacher Profile Not Found
          </h1>
          <p className="text-muted-foreground">
            Unable to access students without a teacher profile.
          </p>
        </Card>
      </div>
    );
  }

  const students = await prisma.studentProfile.findMany({
    where: {
      teacherId: teacherProfile.id,
      isActive: true,
    },
    // Only what the list shows, because all of it is sent to the browser
    select: {
      id: true,
      instrument: true,
      user: { select: { name: true } },
      lessons: {
        where: {
          teacherId: teacherProfile.id,
          status: "SCHEDULED",
          date: { gte: new Date() },
        },
        orderBy: { date: "asc" },
        take: 1,
        select: { date: true },
      },
    },
    orderBy: {
      user: {
        name: "asc",
      },
    },
  });

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-bold mb-2">Students</h1>
          <p className="text-muted-foreground">
            Manage your students, track their progress.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/students/transfers">
            <Button variant="outline">Past transfers</Button>
          </Link>
          <Link href="/students/invite">
            <Button>Invite Student</Button>
          </Link>
        </div>
      </div>

      <StudentList
        students={students.map(({ id, instrument, user, lessons }) => ({
          id,
          instrument,
          name: user.name,
          nextLesson: lessons[0]
            ? {
                weekday: formatInTimeZone(
                  lessons[0].date,
                  teacherProfile.timezone,
                  "EEE",
                ),
                time: formatInTimeZone(
                  lessons[0].date,
                  teacherProfile.timezone,
                  "MMM d, h:mm a",
                ),
              }
            : null,
        }))}
      />
    </div>
  );
}
