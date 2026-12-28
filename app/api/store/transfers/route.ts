import { revalidatePath } from "next/cache";
import { sendTransferEmails } from "@/lib/admin-level-emails";
import { prisma } from "@/lib/db";
import { SERIALIZABLE, transferStudents } from "@/lib/student-transfer";
import { storeOwnerRoute } from "@/lib/teacher-route";
import { storeTransferSchema } from "@/lib/validations";

/** Moves store students to another teacher in the store: all of them or none. */
export const POST = storeOwnerRoute(async ({ request, teacher, store }) => {
  const { students, toTeacherId } = storeTransferSchema.parse(
    await request.json(),
  );
  await prisma.$transaction(
    (tx) =>
      transferStudents(tx, {
        students,
        toTeacherId,
        storeId: store.id,
        transferredByUserId: teacher.userId,
      }),
    { ...SERIALIZABLE, timeout: 30_000 },
  );
  await sendTransferEmails(students.map((s) => s.studentId));
  revalidatePath("/store");
  revalidatePath("/students");
});
