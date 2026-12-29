import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getStudentData, getTeacherData } from "@/lib/dashboard-data";
import { StudentDashboard } from "@/components/dashboard/student-dashboard";
import { TeacherDashboard } from "@/components/dashboard/teacher-dashboard";
import { MainDashboard } from "./main-dashboard";
import { getAdminStats } from "@/lib/dashboard-stats";
import { log } from "@/lib/logger";

export const metadata = {
  title: "Dashboard",
  description: "Your Guitar Strategies dashboard",
};

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role === "TEACHER") {
    const teacherData = await getTeacherData(session.user.id);

    if (teacherData && !session.user.teacherProfile?.isAdmin) {
      return <TeacherDashboard {...teacherData} />;
    }

    // The platform owner can switch between teacher and admin views
    if (teacherData) {
      const { DualRoleDashboard } = await import("./dual-role-dashboard");
      // Pass teacherId to filter admin stats to only this teacher's activity
      const adminStats = await getAdminStats(teacherData.teacherId);
      return (
        <DualRoleDashboard
          user={session.user}
          teacherData={teacherData}
          adminStats={adminStats}
        />
      );
    }
  }

  if (session.user.role === "STUDENT") {
    const studentData = await getStudentData(session.user.id);

    if (studentData) {
      return <StudentDashboard {...studentData} />;
    } else {
      log.error("Student profile not found", { userId: session.user.id });
      redirect("/login?error=profile_not_found");
    }
  }

  // Admin accounts have no teacher profile, so they only get the platform view
  if (session.user.role === "ADMIN") {
    const adminStats = await getAdminStats();
    return <MainDashboard user={session.user} adminStats={adminStats} />;
  }

  // If we reach here, user has an invalid or unrecognized role
  log.error("Invalid user role or missing profile", {
    userId: session.user.id,
    role: session.user.role,
  });
  redirect("/login?error=invalid_role");
}
