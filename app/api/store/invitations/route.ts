import { revalidatePath } from "next/cache";
import { sendStoreInvitationEmail } from "@/lib/admin-level-emails";
import { prisma } from "@/lib/db";
import { createInviteToken, emailFilter } from "@/lib/invite-tokens";
import { RouteError } from "@/lib/route-error";
import { storeOwnerRoute } from "@/lib/teacher-route";
import { storeInvitationSchema } from "@/lib/validations";

/** Invites a teacher. Inviting the same email again replaces the earlier link. */
export const POST = storeOwnerRoute(
  async ({ request, store }) => {
    const { email } = storeInvitationSchema.parse(await request.json());

    const member = await prisma.storeMembership.findFirst({
      where: {
        storeId: store.id,
        teacher: { user: { email: emailFilter(email) } },
      },
    });
    if (member) throw new RouteError(409, "That teacher is already in your store");

    const { token, tokenHash, expires } = createInviteToken();
    await prisma.storeInvitation.upsert({
      where: { storeId_email: { storeId: store.id, email } },
      create: { storeId: store.id, email, tokenHash, expires },
      update: { tokenHash, expires },
    });
    const emailSent = await sendStoreInvitationEmail({
      to: email,
      storeName: store.name,
      token,
    });
    revalidatePath("/store");
    return { emailSent };
  },
  { rateLimit: "EMAIL" },
);
