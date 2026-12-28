import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  canReadSharedLesson,
  holdStudentAssignment,
  isStudentOfTeacher,
} from "@/lib/ownership";
import { RouteError } from "@/lib/route-error";
import { Prisma } from "@prisma/client";
import { sanitizeRichText, sanitizePlainText } from "@/lib/sanitize";
import {
  updateLessonOptimistic,
  OptimisticLockingError,
  retryOptimisticUpdate,
} from "@/lib/optimistic-locking";
import { apiLog } from "@/lib/logger";
import { invalidateLessonCache } from "@/lib/cache";
import { canCancelLesson } from "@/lib/lesson-cleanup";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Build access control conditions based on user role
    const whereCondition: {
      id: string;
      studentId?: string;
    } = { id: id };
    let ownTeacherId: string | null = null;

    if (session.user.role === "TEACHER") {
      // Teachers can access lessons they taught
      const teacherProfile = await prisma.teacherProfile.findUnique({
        where: { userId: session.user.id },
      });

      if (!teacherProfile) {
        return NextResponse.json(
          { error: "Teacher profile not found" },
          { status: 404 },
        );
      }

      ownTeacherId = teacherProfile.id;
    } else if (session.user.role === "STUDENT") {
      // Students can access their own lessons
      const studentProfile = await prisma.studentProfile.findUnique({
        where: { userId: session.user.id },
      });

      if (!studentProfile) {
        return NextResponse.json(
          { error: "Student profile not found" },
          { status: 404 },
        );
      }

      whereCondition.studentId = studentProfile.id;
    } else {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const lesson = await prisma.lesson.findFirst({
      where: whereCondition,
      include: {
        student: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        teacher: {
          select: {
            id: true,
            userId: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
        attachments: true,
        links: true,
      },
    });

    // A previous teacher can share their lessons with the current one, read-only
    const readOnly = lesson !== null && lesson.teacherId !== ownTeacherId;
    if (
      !lesson ||
      (ownTeacherId &&
        readOnly &&
        !(await canReadSharedLesson(session.user, lesson)))
    ) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // Sharing covers the notes, not what the previous teacher charged
    return NextResponse.json({
      lesson: ownTeacherId && readOnly ? { ...lesson, price: undefined } : lesson,
      readOnly,
    });
  } catch (error) {
    apiLog.error("Error fetching lesson:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "TEACHER") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get teacher profile to verify ownership
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId: session.user.id },
    });

    if (!teacherProfile) {
      return NextResponse.json(
        { error: "Teacher profile not found" },
        { status: 404 },
      );
    }

    // Verify lesson exists and belongs to teacher
    const existingLesson = await prisma.lesson.findFirst({
      where: {
        id: id,
        teacherId: teacherProfile.id,
      },
    });

    if (!existingLesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    const body = await request.json();

    const changesStudent =
      body.studentId !== undefined &&
      body.studentId !== existingLesson.studentId;
    const reschedules =
      body.status === "SCHEDULED" && existingLesson.status !== "SCHEDULED";

    if (
      changesStudent &&
      !(await isStudentOfTeacher(body.studentId, teacherProfile.id))
    ) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    if (
      reschedules &&
      !(await isStudentOfTeacher(existingLesson.studentId, teacherProfile.id))
    ) {
      return NextResponse.json(
        { error: "This student has a different teacher now" },
        { status: 409 },
      );
    }

    // Prepare update data - only include fields that are provided
    const updateData: Prisma.LessonUncheckedUpdateInput = {};

    if (body.studentId !== undefined) updateData.studentId = body.studentId;
    if (body.duration !== undefined) updateData.duration = body.duration || 30;

    // Sanitize rich text fields before updating
    if (body.notes !== undefined) {
      updateData.notes = body.notes ? sanitizeRichText(body.notes) : null;
    }
    if (body.homework !== undefined) {
      updateData.homework = body.homework
        ? sanitizeRichText(body.homework)
        : null;
    }
    if (body.progress !== undefined) {
      updateData.progress = body.progress
        ? sanitizeRichText(body.progress)
        : null;
    }
    if (body.nextSteps !== undefined) {
      updateData.nextSteps = body.nextSteps
        ? sanitizeRichText(body.nextSteps)
        : null;
    }

    // Sanitize plain text fields
    if (body.focusAreas !== undefined) {
      updateData.focusAreas = body.focusAreas
        ? sanitizePlainText(body.focusAreas)
        : null;
    }
    if (body.songsPracticed !== undefined) {
      updateData.songsPracticed = body.songsPracticed
        ? sanitizePlainText(body.songsPracticed)
        : null;
    }

    if (body.status !== undefined) updateData.status = body.status;

    // Handle checklist items
    if (body.checklistItems !== undefined) {
      updateData.checklistItems = body.checklistItems || null;
    }
    // Don't update date when editing existing lesson

    // Validate version for optimistic locking
    const expectedVersion = body.version;
    if (typeof expectedVersion !== "number") {
      return NextResponse.json(
        {
          error:
            "Version required for optimistic locking. Please refresh and try again.",
        },
        { status: 400 },
      );
    }

    // Update lesson with optimistic locking
    await retryOptimisticUpdate(async () => {
      try {
        return await prisma.$transaction(async (tx) => {
          if (
            (changesStudent || reschedules) &&
            !(await holdStudentAssignment(
              tx,
              body.studentId ?? existingLesson.studentId,
              teacherProfile.id,
            ))
          ) {
            throw new RouteError(409, "This student has a different teacher now");
          }
          return updateLessonOptimistic(id, expectedVersion, updateData, tx);
        });
      } catch (error) {
        if (error instanceof OptimisticLockingError) {
          throw new Error(
            `Lesson was modified by another user. Current version: ${error.currentVersion}, your version: ${error.attemptedVersion}. Please refresh and try again.`,
          );
        }
        throw error;
      }
    });

    // Fetch full lesson data for response
    const fullLesson = await prisma.lesson.findUnique({
      where: { id: id },
      include: {
        student: {
          include: { user: true },
        },
        teacher: {
          include: { user: true },
        },
        attachments: true,
        links: true,
      },
    });

    // Invalidate related caches after updating the lesson
    if (fullLesson) {
      await invalidateLessonCache(
        fullLesson.id,
        fullLesson.teacherId,
        fullLesson.studentId,
      );

      // Invalidate Next.js router & route caches
      revalidatePath('/lessons');
      revalidatePath('/dashboard');
      revalidatePath(`/lessons/${fullLesson.id}`);
    }

    return NextResponse.json({ lesson: fullLesson });
  } catch (error) {
    if (error instanceof RouteError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    apiLog.error("Error updating lesson:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Failed to update lesson" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Find the lesson
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        teacher: { select: { userId: true } },
        student: { select: { userId: true } },
      },
    });

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // Verify user has access (is either the teacher or the student)
    const hasAccess =
      lesson.teacher.userId === session.user.id ||
      lesson.student.userId === session.user.id;

    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Prevent cancelling already cancelled lessons
    if (lesson.status === "CANCELLED") {
      return NextResponse.json(
        { error: "Lesson already cancelled" },
        { status: 400 },
      );
    }

    // Students can only cancel upcoming lessons. Completed and past ones are
    // the teacher's record of what was taught and billed.
    if (lesson.teacher.userId !== session.user.id) {
      const { canCancel, reason } = canCancelLesson(
        lesson.date,
        lesson.status,
        0,
      );
      if (!canCancel) {
        return NextResponse.json({ error: reason }, { status: 400 });
      }
    }

    // Cancel the lesson
    await prisma.lesson.update({
      where: { id },
      data: {
        status: "CANCELLED",
        version: { increment: 1 },
      },
    });

    await invalidateLessonCache(lesson.id, lesson.teacherId, lesson.studentId);

    // Invalidate Next.js router & route caches
    revalidatePath('/lessons');
    revalidatePath('/schedule');
    revalidatePath('/dashboard');

    return NextResponse.json({ message: "Lesson cancelled successfully" });
  } catch (error) {
    apiLog.error("Error cancelling lesson:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Failed to cancel lesson" },
      { status: 500 },
    );
  }
}
