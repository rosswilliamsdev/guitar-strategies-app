import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getUpcomingLessonsWithCleanup } from "@/lib/lesson-cleanup";
import { apiLog } from "@/lib/logger";
import { updateStudentByTeacherSchema } from "@/lib/validations";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { RouteError } from "@/lib/route-error";
import { deleteLessonFiles, deleteStudent } from "@/lib/student-deletion";
import { getSharedHistory } from "@/lib/student-transfer";
import { getStoreForNewStudents } from "@/lib/store-access";
import { teacherRoute } from "@/lib/teacher-route";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: studentId } = await params;

    // Teachers see only their own lessons and invoices with this student. A
    // previous teacher's records stay private unless they share their notes.
    const ownTeacherId =
      session.user.role === "TEACHER"
        ? session.user.teacherProfile?.id
        : undefined;

    // Get the student profile with user information
    const student = await prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        teacher: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        _count: {
          select: {
            lessons: { where: { teacherId: ownTeacherId } },
          },
        },
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    // Verify access - teachers can only see their own students, admins can see all
    if (session.user.role === "TEACHER") {
      const teacherProfile = await prisma.teacherProfile.findUnique({
        where: { userId: session.user.id },
      });

      if (!teacherProfile || student.teacherId !== teacherProfile.id) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    } else if (session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const shared = ownTeacherId
      ? await getSharedHistory(studentId, ownTeacherId)
      : null;

    // Kept apart from the teacher's own lessons, and limited to what the
    // previous teacher agreed to share: no prices or account details
    const sharedLessons = shared
      ? await prisma.lesson.findMany({
          where: {
            studentId,
            status: "COMPLETED",
            teacherId: shared.fromTeacherId,
            date: { lte: shared.until },
          },
          orderBy: { date: "desc" },
          select: {
            id: true,
            date: true,
            duration: true,
            status: true,
            notes: true,
            teacher: { select: { user: { select: { name: true } } } },
          },
        })
      : [];

    // Get recent lessons for this student (completed only)
    const recentLessons = await prisma.lesson.findMany({
      where: {
        studentId,
        status: "COMPLETED",
        teacherId: ownTeacherId,
      },
      orderBy: { date: "desc" },
      take: 5,
      include: {
        teacher: {
          include: {
            user: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    // Get upcoming lessons with automatic cleanup of past lessons
    const upcomingLessons = await getUpcomingLessonsWithCleanup(studentId, 5);

    // Get recurring slots for this student
    const recurringSlots = await prisma.recurringSlot.findMany({
      where: {
        studentId,
        teacherId: ownTeacherId,
        status: "ACTIVE",
      },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });

    // Get payment summary
    const invoices = await prisma.invoice.findMany({
      where: { studentId, teacherId: ownTeacherId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        invoiceNumber: true,
        month: true,
        dueDate: true,
        total: true,
        status: true,
        paidAt: true,
      },
    });

    const totalPaid = await prisma.invoice.aggregate({
      where: {
        studentId,
        teacherId: ownTeacherId,
        status: "PAID",
      },
      _sum: {
        total: true,
      },
    });

    const totalOwed = await prisma.invoice.aggregate({
      where: {
        studentId,
        teacherId: ownTeacherId,
        status: {
          in: ["PENDING", "SENT", "VIEWED", "OVERDUE"],
        },
      },
      _sum: {
        total: true,
      },
    });

    const [transferOffer, membership] = ownTeacherId
      ? await Promise.all([
          prisma.studentTransferOffer.findFirst({
            where: { studentId, expires: { gt: new Date() } },
            select: { id: true, toEmail: true },
          }),
          getStoreForNewStudents(ownTeacherId),
        ])
      : [null, null];

    return NextResponse.json({
      student,
      transferOffer,
      canShareWithStore: membership !== null && student.storeId === null,
      recentLessons,
      sharedLessons,
      upcomingLessons,
      recurringSlots,
      invoices,
      paymentSummary: {
        totalPaid: totalPaid._sum.total || 0,
        totalOwed: totalOwed._sum.total || 0,
      },
    });
  } catch (error) {
    apiLog.error("Error fetching student:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: studentId } = await params;

    // Get the student to verify access
    const student = await prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        user: true,
      },
    });

    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    // Verify teacher owns this student
    if (session.user.role === "TEACHER") {
      const teacherProfile = await prisma.teacherProfile.findUnique({
        where: { userId: session.user.id },
      });

      if (!teacherProfile || student.teacherId !== teacherProfile.id) {
        return NextResponse.json({ error: "Access denied" }, { status: 403 });
      }
    } else if (session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Parse and validate request body
    const body = await request.json();
    const validatedData = updateStudentByTeacherSchema.parse(body);

    // Update both User and StudentProfile in a transaction
    const updatedStudent = await prisma.$transaction(async (tx) => {
      // Update User model (name, email)
      await tx.user.update({
        where: { id: student.userId },
        data: {
          name: validatedData.name,
          email: validatedData.email,
        },
      });

      // Update StudentProfile model (isActive, instrument, goals)
      const updated = await tx.studentProfile.update({
        where: { id: studentId },
        data: {
          isActive: validatedData.isActive,
          instrument: validatedData.instrument,
          goals: validatedData.goals,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      return updated;
    });

    apiLog.info("Student profile updated by teacher", {
      studentId,
      teacherId: session.user.role === "TEACHER" ? session.user.id : undefined,
      updatedFields: Object.keys(validatedData),
    });

    // Invalidate Next.js router & route caches for soft navigation
    revalidatePath('/admin');
    revalidatePath('/students');
    revalidatePath('/dashboard');

    return NextResponse.json(updatedStudent);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", details: error.issues },
        { status: 400 },
      );
    }

    apiLog.error("Error updating student:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

/** Permanently deletes the teacher's own private student. */
export const DELETE = teacherRoute<{ id: string }>(
  async ({ teacher, params }) => {
    const files = await prisma.$transaction(async (tx) => {
      const student = await tx.studentProfile.findFirst({
        where: { id: params.id, teacherId: teacher.teacherId },
        select: {
          id: true,
          userId: true,
          storeId: true,
          user: { select: { name: true, email: true } },
        },
      });
      if (!student) throw new RouteError(404, "Student not found");
      if (student.storeId) {
        throw new RouteError(
          403,
          "This is a store student, so only the store owner can delete them",
        );
      }
      return deleteStudent(tx, student);
    });
    deleteLessonFiles(files);
    revalidatePath("/students");
    revalidatePath("/dashboard");
  },
);
