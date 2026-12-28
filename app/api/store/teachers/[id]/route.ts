import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { SERIALIZABLE } from "@/lib/student-transfer";
import { storeOwnerRoute } from "@/lib/teacher-route";

/** Starts a teacher's removal. They keep their students until those are moved. */
export const PATCH = storeOwnerRoute<{ id: string }>(
  async ({ store, params }) => {
    const { count } = await prisma.storeMembership.updateMany({
      where: { storeId: store.id, teacherId: params.id, role: "TEACHER" },
      data: { status: "LEAVING" },
    });
    if (count === 0) throw new RouteError(404, "Teacher not found");
    revalidatePath("/store");
  },
);

/** Finishes a departure once the teacher has no store students, active or not. */
export const DELETE = storeOwnerRoute<{ id: string }>(
  async ({ store, params }) => {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.storeMembership.deleteMany({
        where: {
          storeId: store.id,
          teacherId: params.id,
          role: "TEACHER",
          status: "LEAVING",
        },
      });
      if (count === 0) throw new RouteError(404, "Departing teacher not found");

      const remaining = await tx.studentProfile.findMany({
        where: { storeId: store.id, teacherId: params.id },
        select: { user: { select: { name: true } } },
      });
      if (remaining.length > 0) {
        throw new RouteError(
          409,
          `These students need a new teacher first: ${remaining.map((s) => s.user.name).join(", ")}`,
        );
      }
    }, SERIALIZABLE);
    revalidatePath("/store");
  },
);
