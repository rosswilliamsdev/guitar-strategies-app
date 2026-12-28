import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { holdStudentAssignment } from "@/lib/ownership";
import { RouteError } from "@/lib/route-error";
import { Prisma } from "@prisma/client";
import { updateSlotSchema, cancelSlotSchema } from "@/lib/validations";
import { apiLog } from '@/lib/logger';
import { invalidateStudentCache, invalidateTeacherCache } from '@/lib/cache';
import { lockTeacherSchedule } from '@/lib/recurring-lessons';

// Get slot details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: slotId } = await params;

    const slot = await prisma.recurringSlot.findUnique({
      where: { id: slotId },
      include: {
        teacher: {
          include: { user: true }
        },
        student: {
          include: { user: true }
        },
        subscriptions: {
          include: {
            billingRecords: true
          }
        },
        lessons: {
          orderBy: { date: 'desc' },
          take: 10
        }
      }
    });

    if (!slot) {
      return NextResponse.json(
        { success: false, error: "Slot not found" },
        { status: 404 }
      );
    }

    // Check permissions - only the teacher, student, or admin can view
    const userRole = session.user.role;
    const isTeacher = userRole === 'TEACHER' && slot.teacherId === session.user.teacherProfile?.id;
    const isStudent = userRole === 'STUDENT' && slot.studentId === session.user.studentProfile?.id;
    const isAdmin = userRole === 'ADMIN';

    if (!isTeacher && !isStudent && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "Access denied" },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      data: slot
    });

  } catch (error) {
    apiLog.error('Error fetching slot:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

// Update slot (for rate changes, status changes)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: slotId } = await params;
    const body = await request.json();
    
    const validation = updateSlotSchema.safeParse({ ...body, slotId });

    if (!validation.success) {
      return NextResponse.json(
        { 
          success: false, 
          error: "Invalid data",
          details: validation.error.flatten().fieldErrors
        },
        { status: 400 }
      );
    }

    const { status, monthlyRate } = validation.data;

    // Get the slot to check permissions
    const slot = await prisma.recurringSlot.findUnique({
      where: { id: slotId },
      include: { teacher: true }
    });

    if (!slot) {
      return NextResponse.json(
        { success: false, error: "Slot not found" },
        { status: 404 }
      );
    }

    // Only teacher or admin can update slots
    const userRole = session.user.role;
    const isTeacher = userRole === 'TEACHER' && slot.teacherId === session.user.teacherProfile?.id;
    const isAdmin = userRole === 'ADMIN';

    if (!isTeacher && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "Only teachers and admins can update slots" },
        { status: 403 }
      );
    }

    const updateData: Prisma.RecurringSlotUpdateInput = {};
    if (status !== undefined) updateData.status = status;
    if (monthlyRate !== undefined) updateData.perLessonPrice = monthlyRate;

    const updatedSlot = await prisma.$transaction(async (tx) => {
      // A slot of a student who has moved away must stay cancelled
      if (
        status === 'ACTIVE' &&
        !(await holdStudentAssignment(tx, slot.studentId, slot.teacherId))
      ) {
        throw new RouteError(409, "This student has a different teacher now");
      }

      return tx.recurringSlot.update({
        where: { id: slotId },
        data: updateData,
        include: {
          teacher: { include: { user: true } },
          student: { include: { user: true } },
          subscriptions: true
        }
      });
    });

    return NextResponse.json({
      success: true,
      data: updatedSlot,
      message: "Slot updated successfully"
    });

  } catch (error) {
    if (error instanceof RouteError) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: error.status }
      );
    }
    apiLog.error('Error updating slot:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

// Cancel slot
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: slotId } = await params;
    const body = await request.json();
    
    // Parse the date string to a Date object
    const validation = cancelSlotSchema.safeParse({ 
      ...body, 
      slotId,
      cancelDate: body.cancelDate ? new Date(body.cancelDate) : undefined
    });

    if (!validation.success) {
      return NextResponse.json(
        { 
          success: false, 
          error: "Invalid data",
          details: validation.error.flatten().fieldErrors
        },
        { status: 400 }
      );
    }

    // A past date would also cancel lessons that already took place
    const now = new Date();
    const cancelDate =
      validation.data.cancelDate > now ? validation.data.cancelDate : now;

    // Get the slot to check permissions
    const slot = await prisma.recurringSlot.findUnique({
      where: { id: slotId },
      include: { 
        teacher: true,
        student: true,
        subscriptions: {
          where: { status: 'ACTIVE' }
        }
      }
    });

    if (!slot) {
      return NextResponse.json(
        { success: false, error: "Slot not found" },
        { status: 404 }
      );
    }

    // Check permissions:
    // - Students can cancel their own slots
    // - Teachers can cancel slots for their students
    // - Admins can cancel any slot
    const userRole = session.user.role;
    const isStudent = userRole === 'STUDENT' && slot.studentId === session.user.studentProfile?.id;
    const isTeacher = userRole === 'TEACHER' && slot.teacherId === session.user.teacherProfile?.id;
    const isAdmin = userRole === 'ADMIN';

    if (!isStudent && !isTeacher && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "Access denied - you can only cancel your own slots or slots for your students" },
        { status: 403 }
      );
    }

    // Cancel all future lessons and update slot status
    const result = await prisma.$transaction(async (tx) => {
      // Lesson generation takes the same lock, so it can't add more meanwhile
      await lockTeacherSchedule(tx, slot.teacherId);

      // Update slot status
      const cancelledSlot = await tx.recurringSlot.update({
        where: { id: slotId },
        data: {
          status: 'CANCELLED',
          cancelledAt: cancelDate
        }
      });

      // Cancel all active subscriptions
      await tx.slotSubscription.updateMany({
        where: {
          slotId,
          status: 'ACTIVE'
        },
        data: {
          status: 'CANCELLED'
        }
      });

      // Cancel all future scheduled lessons
      await tx.lesson.updateMany({
        where: {
          recurringSlotId: slotId,
          date: { gte: cancelDate },
          status: 'SCHEDULED'
        },
        data: {
          status: 'CANCELLED',
          version: { increment: 1 }
        }
      });

      return cancelledSlot;
    });

    await invalidateTeacherCache(slot.teacherId);
    await invalidateStudentCache(slot.studentId);

    return NextResponse.json({
      success: true,
      data: result,
      message: "Slot cancelled successfully"
    });

  } catch (error) {
    apiLog.error('Error cancelling slot:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}