import { prisma } from "@/lib/db";
import { getInvoicedFutureLessons } from "@/lib/student-transfer";
import { storeOwnerRoute } from "@/lib/teacher-route";
import { storeTransferSchema } from "@/lib/validations";

/** Already-invoiced lessons that a transfer would cancel. Dates only: no amounts. */
export const POST = storeOwnerRoute(async ({ request, store }) => {
  const { students } = storeTransferSchema
    .pick({ students: true })
    .parse(await request.json());
  const own = await prisma.studentProfile.findMany({
    where: { storeId: store.id, id: { in: students.map((s) => s.studentId) } },
    select: { id: true, teacherId: true, user: { select: { name: true } } },
  });
  const affected = await Promise.all(
    own.map(async (student) => ({
      studentName: student.user.name,
      dates: await getInvoicedFutureLessons(student.id, student.teacherId),
    })),
  );
  return { invoicedLessons: affected.filter(({ dates }) => dates.length > 0) };
});
