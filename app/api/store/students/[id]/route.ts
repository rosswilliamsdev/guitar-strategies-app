import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { deleteLessonFiles, deleteStudent } from "@/lib/student-deletion";
import { storeOwnerRoute } from "@/lib/teacher-route";
import { toggleStatusSchema } from "@/lib/validations";

/** Activates or deactivates a store student. */
export const PATCH = storeOwnerRoute<{ id: string }>(
  async ({ request, store, params }) => {
    const { isActive } = toggleStatusSchema.parse(await request.json());
    const { count } = await prisma.studentProfile.updateMany({
      where: { id: params.id, storeId: store.id },
      data: { isActive },
    });
    if (count === 0) throw new RouteError(404, "Student not found");
    revalidatePath("/store");
  },
);

export const DELETE = storeOwnerRoute<{ id: string }>(
  async ({ store, params }) => {
    const files = await prisma.$transaction(async (tx) => {
      const student = await tx.studentProfile.findFirst({
        where: { id: params.id, storeId: store.id },
        select: {
          id: true,
          userId: true,
          user: { select: { name: true, email: true } },
        },
      });
      if (!student) throw new RouteError(404, "Student not found");
      return deleteStudent(tx, student);
    });
    deleteLessonFiles(files);
    revalidatePath("/store");
  },
);
