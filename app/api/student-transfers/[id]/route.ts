import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { teacherRoute } from "@/lib/teacher-route";
import { shareHistorySchema } from "@/lib/validations";

/** Lets the previous teacher start or stop sharing their lesson notes. */
export const PATCH = teacherRoute<{ id: string }>(
  async ({ request, teacher, params }) => {
    const { sharesHistory } = shareHistorySchema.parse(await request.json());
    const { count } = await prisma.studentTransfer.updateMany({
      where: { id: params.id, fromTeacherId: teacher.teacherId },
      data: { sharesHistory },
    });
    if (count === 0) throw new RouteError(404, "Transfer not found");
  },
);
