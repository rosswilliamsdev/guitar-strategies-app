import { getBillableLessons } from "@/lib/invoice-billing";
import { teacherRoute } from "@/lib/teacher-route";
import { billableLessonsSchema } from "@/lib/validations";

/** A student's lessons that can go on a new invoice, with their prices. */
export const GET = teacherRoute(async ({ request, teacher }) => {
  const { studentId, from, to } = billableLessonsSchema.parse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  return getBillableLessons(teacher.teacherId, studentId, {
    from: new Date(from),
    to: new Date(to),
  });
});
