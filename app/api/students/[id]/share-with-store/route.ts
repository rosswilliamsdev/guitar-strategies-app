import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { getStoreForNewStudents } from "@/lib/store-access";
import { SERIALIZABLE } from "@/lib/student-transfer";
import { teacherRoute } from "@/lib/teacher-route";

/** Turns the teacher's private student into a store student. */
export const POST = teacherRoute<{ id: string }>(async ({ teacher, params }) => {
  await prisma.$transaction(async (tx) => {
    const store = await getStoreForNewStudents(teacher.teacherId, tx);
    if (!store) throw new RouteError(400, "You can't add students to a store");
    const { count } = await tx.studentProfile.updateMany({
      where: { id: params.id, teacherId: teacher.teacherId, storeId: null },
      data: { storeId: store.id },
    });
    if (count === 0) throw new RouteError(404, "Student not found");
    // The offer may be to someone outside the store
    await tx.studentTransferOffer.deleteMany({ where: { studentId: params.id } });
  }, SERIALIZABLE);
  revalidatePath("/store");
});
