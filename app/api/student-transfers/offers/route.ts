import { revalidatePath } from "next/cache";
import { sendTransferOfferEmail } from "@/lib/admin-level-emails";
import { prisma } from "@/lib/db";
import { createInviteToken, emailFilter, isSameEmail } from "@/lib/invite-tokens";
import { RouteError } from "@/lib/route-error";
import { teacherRoute } from "@/lib/teacher-route";
import { transferOfferSchema } from "@/lib/validations";

/** Offers one of the teacher's students to another teacher. */
export const POST = teacherRoute(
  async ({ request, teacher }) => {
    const { studentId, toEmail, sharesHistory } = transferOfferSchema.parse(
      await request.json(),
    );

    const student = await prisma.studentProfile.findFirst({
      where: { id: studentId, teacherId: teacher.teacherId },
      select: { storeId: true, transferOffer: true },
    });
    if (!student) throw new RouteError(404, "Student not found");
    if (isSameEmail(toEmail, teacher.email)) {
      throw new RouteError(400, "Enter another teacher's email address");
    }

    if (student.storeId) {
      const colleague = await prisma.storeMembership.findFirst({
        where: {
          storeId: student.storeId,
          status: "ACTIVE",
          teacher: {
            isActive: true,
            user: { email: emailFilter(toEmail) },
          },
        },
      });
      if (!colleague) {
        throw new RouteError(
          400,
          "Store students can only move to another active teacher in the same store",
        );
      }
    }

    if (student.transferOffer && student.transferOffer.expires > new Date()) {
      throw new RouteError(
        409,
        "This student already has a pending request. Withdraw it first.",
      );
    }

    const { token, tokenHash, expires } = createInviteToken();
    const data = {
      fromTeacherId: teacher.teacherId,
      toEmail,
      tokenHash,
      sharesHistory,
      expires,
    };
    await prisma.studentTransferOffer.upsert({
      where: { studentId },
      create: { studentId, ...data },
      update: data,
    });

    // The response is the same whether or not the email has an account
    const emailSent = await sendTransferOfferEmail({
      to: toEmail,
      teacherName: teacher.name,
      token,
    });
    revalidatePath("/students");
    return { emailSent };
  },
  { rateLimit: "EMAIL" },
);
