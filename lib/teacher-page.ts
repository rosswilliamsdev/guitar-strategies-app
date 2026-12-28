import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { RouteError } from "@/lib/route-error";

/** The signed-in teacher, for server pages. Everyone else is redirected. */
export async function requireTeacherPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const { user } = session;
  if (user.role !== "TEACHER" || !user.teacherProfile?.id) redirect("/dashboard");
  return { teacherId: user.teacherProfile.id };
}

/** Runs a lookup that throws RouteErrors and returns its message instead. */
export async function resultOrMessage<T>(lookup: Promise<T>) {
  try {
    return { result: await lookup, message: null };
  } catch (error) {
    if (error instanceof RouteError) {
      return { result: null, message: error.message };
    }
    throw error;
  }
}
