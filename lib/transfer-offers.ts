import { prisma } from "@/lib/db";
import { hashInviteToken, isSentToTeacher, maskEmail } from "@/lib/invite-tokens";
import { RouteError } from "@/lib/route-error";

const EXPIRED = "This link has expired or was withdrawn. Ask the teacher to send a new one.";

/** Finds a valid offer and checks that it was sent to the signed-in teacher. */
export async function getOfferForRecipient(token: string, teacherId: string) {
  const offer = await prisma.studentTransferOffer.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: {
      fromTeacher: { select: { user: { select: { name: true, email: true } } } },
      student: {
        select: {
          teacherId: true,
          storeId: true,
          instrument: true,
          user: { select: { name: true } },
        },
      },
    },
  });
  if (
    !offer ||
    offer.expires < new Date() ||
    offer.student.teacherId !== offer.fromTeacherId
  ) {
    throw new RouteError(410, EXPIRED);
  }
  if (!(await isSentToTeacher(offer.toEmail, teacherId))) {
    throw new RouteError(
      403,
      `This link was sent to ${maskEmail(offer.toEmail)}. Sign in with that account to continue.`,
    );
  }
  return offer;
}
