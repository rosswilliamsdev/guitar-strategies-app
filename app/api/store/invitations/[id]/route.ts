import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { storeOwnerRoute } from "@/lib/teacher-route";

export const DELETE = storeOwnerRoute<{ id: string }>(
  async ({ store, params }) => {
    const { count } = await prisma.storeInvitation.deleteMany({
      where: { id: params.id, storeId: store.id },
    });
    if (count === 0) throw new RouteError(404, "Invitation not found");
    revalidatePath("/store");
  },
);
