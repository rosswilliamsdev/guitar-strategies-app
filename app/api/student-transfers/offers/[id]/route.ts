import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { teacherRoute } from "@/lib/teacher-route";

/** Withdraws a pending offer, so its link stops working. */
export const DELETE = teacherRoute<{ id: string }>(
  async ({ teacher, params }) => {
    const { count } = await prisma.studentTransferOffer.deleteMany({
      where: { id: params.id, fromTeacherId: teacher.teacherId },
    });
    if (count === 0) throw new RouteError(404, "Request not found");
    revalidatePath("/students");
  },
);
