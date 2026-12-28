import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { getInvitationForTeacher } from "@/lib/store-invitations";
import { SERIALIZABLE } from "@/lib/student-transfer";
import { teacherRoute } from "@/lib/teacher-route";
import { respondToInviteSchema } from "@/lib/validations";

/** Accepts or declines an invitation to join a store. */
export const POST = teacherRoute(async ({ request, teacher }) => {
  const { token, action } = respondToInviteSchema.parse(await request.json());
  const invitation = await getInvitationForTeacher(token, teacher.teacherId);

  await prisma.$transaction(async (tx) => {
    // Deleting first means the invitation works once, and not after it's revoked
    const { count } = await tx.storeInvitation.deleteMany({
      where: { id: invitation.id, tokenHash: invitation.tokenHash },
    });
    if (count === 0) throw new RouteError(410, "This invitation was withdrawn");
    if (action === "accept") {
      await tx.storeMembership.create({
        data: { storeId: invitation.storeId, teacherId: teacher.teacherId },
      });
    }
  }, SERIALIZABLE);
  revalidatePath("/store");
});
