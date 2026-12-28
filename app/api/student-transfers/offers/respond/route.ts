import { revalidatePath } from "next/cache";
import {
  sendOfferDeclinedEmail,
  sendTransferEmails,
} from "@/lib/admin-level-emails";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { SERIALIZABLE, transferStudents } from "@/lib/student-transfer";
import { teacherRoute } from "@/lib/teacher-route";
import { getOfferForRecipient } from "@/lib/transfer-offers";
import { respondToInviteSchema } from "@/lib/validations";

/** Accepts or declines a student offered to the signed-in teacher. */
export const POST = teacherRoute(async ({ request, teacher }) => {
  const { token, action } = respondToInviteSchema.parse(await request.json());
  const offer = await getOfferForRecipient(token, teacher.teacherId);
  const { studentId, fromTeacherId, sharesHistory, student } = offer;

  if (action === "decline") {
    await prisma.studentTransferOffer.deleteMany({ where: { id: offer.id } });
    await sendOfferDeclinedEmail({
      to: offer.fromTeacher.user.email,
      studentName: student.user.name,
    });
    return;
  }

  await prisma.$transaction(async (tx) => {
    // Deleting first means a withdrawn or already used offer can't be accepted
    const { count } = await tx.studentTransferOffer.deleteMany({
      where: { id: offer.id, tokenHash: offer.tokenHash },
    });
    if (count === 0) throw new RouteError(410, "This request was withdrawn");
    await transferStudents(tx, {
      students: [{ studentId, fromTeacherId }],
      toTeacherId: teacher.teacherId,
      storeId: student.storeId,
      transferredByUserId: teacher.userId,
      sharesHistory,
    });
  }, SERIALIZABLE);

  await sendTransferEmails([studentId], student.storeId);
  revalidatePath("/students");
  revalidatePath("/store");
  return { studentId };
});
