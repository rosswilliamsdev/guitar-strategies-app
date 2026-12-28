import { prisma } from "@/lib/db";
import { hashInviteToken, isSentToTeacher, maskEmail } from "@/lib/invite-tokens";
import { RouteError } from "@/lib/route-error";

/** Finds a valid invitation and checks that it was sent to the signed-in teacher. */
export async function getInvitationForTeacher(
  token: string,
  teacherId: string,
) {
  const invitation = await prisma.storeInvitation.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { store: true },
  });
  if (
    !invitation ||
    invitation.expires < new Date() ||
    !invitation.store.isActive
  ) {
    throw new RouteError(
      410,
      "This invitation has expired or was withdrawn. Ask the store to send a new one.",
    );
  }
  if (!(await isSentToTeacher(invitation.email, teacherId))) {
    throw new RouteError(
      403,
      `This invitation was sent to ${maskEmail(invitation.email)}. Sign in with that account to continue.`,
    );
  }
  const membership = await prisma.storeMembership.findUnique({
    where: { teacherId },
  });
  if (membership) {
    throw new RouteError(
      409,
      "You already belong to a store. Leave it before you join another one.",
    );
  }
  return invitation;
}
