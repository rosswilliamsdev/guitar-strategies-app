import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { apiLog } from '@/lib/logger'
import { invalidateStudentCache, invalidateTeacherCache } from '@/lib/cache'
import { lockTeacherSchedule } from '@/lib/recurring-lessons'

/** Cancels every weekly slot the signed-in student has, and its later lessons. */
export async function POST() {
  try {
    const session = await getServerSession(authOptions)

    if (!session || session.user.role !== 'STUDENT') {
      return NextResponse.json(
        { error: 'Unauthorized - must be logged in as a student' },
        { status: 401 }
      )
    }

    const student = await prisma.studentProfile.findUnique({
      where: { userId: session.user.id },
      select: { id: true, teacherId: true }
    })

    if (!student) {
      return NextResponse.json(
        { error: 'Student profile not found' },
        { status: 404 }
      )
    }

    const result = await prisma.$transaction(async (tx) => {
      // Lesson generation takes the same lock, so it can't add more meanwhile
      await lockTeacherSchedule(tx, student.teacherId)
      const now = new Date()

      // Keep the slots: deleting one also deletes its billing history
      const slots = await tx.recurringSlot.updateMany({
        where: { studentId: student.id, status: 'ACTIVE' },
        data: { status: 'CANCELLED', cancelledAt: now }
      })

      await tx.slotSubscription.updateMany({
        where: { studentId: student.id, status: 'ACTIVE' },
        data: { status: 'CANCELLED' }
      })

      const lessons = await tx.lesson.updateMany({
        where: {
          studentId: student.id,
          isRecurring: true,
          status: 'SCHEDULED',
          date: { gt: now }
        },
        data: { status: 'CANCELLED', version: { increment: 1 } }
      })

      return { slotsCancelled: slots.count, lessonsCancelled: lessons.count }
    })

    await invalidateTeacherCache(student.teacherId)
    await invalidateStudentCache(student.id)

    apiLog.info('Student cancelled all weekly lessons', {
      studentId: student.id,
      ...result
    })

    return NextResponse.json({
      success: true,
      message:
        result.slotsCancelled + result.lessonsCancelled === 0
          ? 'No active recurring lessons to cancel'
          : 'All recurring lessons have been cancelled successfully',
      ...result
    })
  } catch (error) {
    apiLog.error('Error cancelling all recurring lessons', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    })
    return NextResponse.json(
      { error: 'Failed to cancel recurring lessons' },
      { status: 500 }
    )
  }
}
