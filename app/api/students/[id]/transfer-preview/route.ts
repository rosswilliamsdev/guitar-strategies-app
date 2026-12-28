import { isStudentOfTeacher } from "@/lib/ownership";
import { RouteError } from "@/lib/route-error";
import { getInvoicedFutureLessons } from "@/lib/student-transfer";
import { teacherRoute } from "@/lib/teacher-route";

/** Future lessons a handover would cancel that are already on an invoice. */
export const GET = teacherRoute<{ id: string }>(async ({ teacher, params }) => {
  if (!(await isStudentOfTeacher(params.id, teacher.teacherId))) {
    throw new RouteError(404, "Student not found");
  }
  return {
    invoicedLessons: await getInvoicedFutureLessons(params.id, teacher.teacherId),
  };
});
