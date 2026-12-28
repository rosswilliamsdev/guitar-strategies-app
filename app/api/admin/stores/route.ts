import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { emailFilter } from "@/lib/invite-tokens";
import { RouteError } from "@/lib/route-error";
import { platformOwnerRoute } from "@/lib/teacher-route";
import { createStoreSchema } from "@/lib/validations";

/** Creates a store and makes an existing teacher its owner. */
export const POST = platformOwnerRoute(async ({ request }) => {
  const { name, ownerEmail } = createStoreSchema.parse(await request.json());

  const owner = await prisma.teacherProfile.findFirst({
    where: {
      isActive: true,
      user: {
        role: "TEACHER",
        email: emailFilter(ownerEmail),
      },
    },
    select: { id: true, storeMembership: true },
  });
  if (!owner) {
    throw new RouteError(404, "No active teacher account uses that email");
  }
  if (owner.storeMembership) {
    throw new RouteError(409, "That teacher already belongs to a store");
  }

  const store = await prisma.store.create({
    data: { name, memberships: { create: { teacherId: owner.id, role: "OWNER" } } },
  });
  revalidatePath("/admin/stores");
  return { id: store.id };
});
