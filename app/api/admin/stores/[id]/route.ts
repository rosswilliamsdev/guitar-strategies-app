import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { SERIALIZABLE } from "@/lib/student-transfer";
import { platformOwnerRoute } from "@/lib/teacher-route";
import { updateStoreSchema } from "@/lib/validations";

/** Activates or deactivates a store, or gives it a new owner. */
export const PATCH = platformOwnerRoute<{ id: string }>(
  async ({ request, params }) => {
    const update = updateStoreSchema.parse(await request.json());

    if ("isActive" in update) {
      const { count } = await prisma.store.updateMany({
        where: { id: params.id },
        data: { isActive: update.isActive },
      });
      if (count === 0) throw new RouteError(404, "Store not found");
    } else {
      await prisma.$transaction(async (tx) => {
        await tx.storeMembership.updateMany({
          where: { storeId: params.id, role: "OWNER" },
          data: { role: "TEACHER" },
        });
        const { count } = await tx.storeMembership.updateMany({
          where: {
            storeId: params.id,
            teacherId: update.ownerTeacherId,
            status: "ACTIVE",
            teacher: { isActive: true },
          },
          data: { role: "OWNER" },
        });
        if (count === 0) {
          throw new RouteError(400, "The new owner must be an active member");
        }
      }, SERIALIZABLE);
    }
    revalidatePath("/admin/stores");
    revalidatePath("/store");
  },
);
