import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { getStoreMembership } from "@/lib/store-access";
import { teacherRoute } from "@/lib/teacher-route";

/** Asks to leave. The store owner finishes it once students have new teachers. */
export const POST = teacherRoute(async ({ teacher }) => {
  const membership = await getStoreMembership(teacher.teacherId);
  if (!membership) throw new RouteError(404, "You don't belong to a store");
  if (membership.role === "OWNER") {
    throw new RouteError(
      400,
      "You own this store. The platform owner must assign a new owner before you can leave.",
    );
  }
  await prisma.storeMembership.updateMany({
    where: { id: membership.id, role: "TEACHER" },
    data: { status: "LEAVING" },
  });
  revalidatePath("/store");
});
