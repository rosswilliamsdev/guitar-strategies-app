import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ZodError } from "zod";
import { apiLog } from "@/lib/logger";
import { updateProgressSchema } from "@/lib/validations";
import { isOwnTeacherProfile } from "@/lib/ownership";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// POST /api/curriculums/progress - Update curriculum item progress for a student
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const validatedData = updateProgressSchema.parse(body);
    const { curriculumId, itemId, status } = validatedData;

    // Students can only update their own progress, so any studentId they send is ignored
    const studentId =
      session.user.role === "STUDENT"
        ? session.user.studentProfile?.id
        : validatedData.studentId;

    if (!studentId) {
      return NextResponse.json(
        { error: "Student ID is required" },
        { status: 400 }
      );
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: { teacherId: true },
    });

    const canUpdate =
      student !== null &&
      (session.user.role === "STUDENT" ||
        isOwnTeacherProfile(session.user, student.teacherId));

    if (!canUpdate) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // The item must be in this curriculum, and the curriculum must come from the student's teacher
    const item = await prisma.curriculumItem.findFirst({
      where: {
        id: itemId,
        section: {
          curriculumId,
          curriculum: {
            teacherId: student.teacherId,
            ...(session.user.role === "STUDENT" && { isPublished: true }),
          },
        },
      },
      select: { id: true },
    });

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // A student can tick their first items at once. An upsert with nothing to
    // update isn't safe here: Prisma looks first, then creates, so two can clash.
    await prisma.studentCurriculumProgress.createMany({
      data: { studentId, curriculumId },
      skipDuplicates: true,
    });
    const curriculumProgress =
      await prisma.studentCurriculumProgress.findUniqueOrThrow({
        where: { studentId_curriculumId: { studentId, curriculumId } },
        select: { id: true },
      });

    // Update or create item progress
    const itemProgress = await prisma.studentItemProgress.upsert({
      where: {
        curriculumProgressId_itemId: {
          curriculumProgressId: curriculumProgress.id,
          itemId,
        },
      },
      update: {
        status,
        completedAt: status === "COMPLETED" ? new Date() : null,
      },
      create: {
        curriculumProgressId: curriculumProgress.id,
        itemId,
        status,
        startedAt: new Date(),
        completedAt: status === "COMPLETED" ? new Date() : null,
      },
    });

    // Recalculate overall curriculum progress
    const allItemProgress = await prisma.studentItemProgress.findMany({
      where: { curriculumProgressId: curriculumProgress.id },
    });

    // Get the actual total number of items in the curriculum
    const curriculum = await prisma.curriculum.findUnique({
      where: { id: curriculumId },
      include: {
        sections: {
          include: {
            items: true,
          },
        },
      },
    });

    const totalItems = curriculum?.sections.reduce((sum, section) => sum + section.items.length, 0) || 0;
    const completedItems = allItemProgress.filter(p => p.status === "COMPLETED").length;
    const progressPercent = totalItems > 0 ? (completedItems / totalItems) * 100 : 0;

    // Update curriculum progress stats
    await prisma.studentCurriculumProgress.update({
      where: { id: curriculumProgress.id },
      data: {
        totalItems,
        completedItems,
        progressPercent,
      },
    });

    apiLog.info("Curriculum item progress updated", {
      studentId,
      curriculumId,
      itemId,
      status,
    });

    // Invalidate Next.js router & route caches
    revalidatePath('/curriculums/my');
    revalidatePath('/dashboard');

    return NextResponse.json({ success: true, itemProgress });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    apiLog.error("Error updating curriculum progress:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Failed to update curriculum progress" },
      { status: 500 }
    );
  }
}