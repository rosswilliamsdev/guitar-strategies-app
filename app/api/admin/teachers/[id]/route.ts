import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { apiLog } from '@/lib/logger';
import { revalidatePath } from 'next/cache';

interface Params {
  params: Promise<{
    id: string;
  }>;
}

// DELETE /api/admin/teachers/[id] - Delete a teacher and all related data
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Only admins can delete teachers
    if (session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { id } = await params;

    // First, check if the teacher exists and get their data
    const teacher = await prisma.user.findUnique({
      where: { id },
      include: {
        teacherProfile: {
          include: {
            _count: { select: { students: true, transfersOut: true } },
            storeMembership: { select: { role: true } },
          },
        },
      },
    });

    if (!teacher) {
      return NextResponse.json({ error: 'Teacher not found' }, { status: 404 });
    }

    if (teacher.role !== 'TEACHER') {
      return NextResponse.json({ error: 'User is not a teacher' }, { status: 400 });
    }

    // Deleting a teacher deletes their students too, so there must be none left
    const studentCount = teacher.teacherProfile?._count.students ?? 0;

    if (studentCount > 0) {
      return NextResponse.json(
        { 
          error: 'Cannot delete teacher with students',
          message: `This teacher has ${studentCount} student(s), including inactive ones. Move or delete them first.`
        },
        { status: 400 }
      );
    }

    // Students who moved to another teacher keep their lessons and invoices from
    // this one, and deleting the teacher would delete those too
    if ((teacher.teacherProfile?._count.transfersOut ?? 0) > 0) {
      return NextResponse.json(
        {
          error: 'Cannot delete a teacher with transferred students',
          message: "Students this teacher handed over still have lessons and invoices from them. Deactivate the teacher instead."
        },
        { status: 400 }
      );
    }

    if (teacher.teacherProfile?.storeMembership?.role === 'OWNER') {
      return NextResponse.json(
        {
          error: 'Cannot delete a store owner',
          message: 'This teacher owns a store. Choose a new store owner first.'
        },
        { status: 400 }
      );
    }

    // Perform cascading deletes in a transaction
    await prisma.$transaction(async (tx) => {
      // 1. Delete VerificationToken records (by email identifier)
      await tx.verificationToken.deleteMany({
        where: { identifier: teacher.email },
      });

      // 2. Delete Account records (NextAuth)
      await tx.account.deleteMany({
        where: { userId: id },
      });

      // 3. Delete Session records (NextAuth)
      await tx.session.deleteMany({
        where: { userId: id },
      });

      // 4. Delete PasswordResetToken records
      await tx.passwordResetToken.deleteMany({
        where: { userId: id },
      });

      // 5. Delete EmailPreference records
      await tx.emailPreference.deleteMany({
        where: { userId: id },
      });

      // Delete all recurring slots
      await tx.recurringSlot.deleteMany({
        where: { teacherId: id },
      });

      // Delete all lessons
      await tx.lesson.deleteMany({
        where: { teacherId: id },
      });

      // Delete all invoice items for invoices created by this teacher
      const teacherInvoices = await tx.invoice.findMany({
        where: { teacherId: id },
        select: { id: true },
      });
      
      if (teacherInvoices.length > 0) {
        await tx.invoiceItem.deleteMany({
          where: {
            invoiceId: {
              in: teacherInvoices.map(invoice => invoice.id),
            },
          },
        });

        // Delete all invoices
        await tx.invoice.deleteMany({
          where: { teacherId: id },
        });
      }

      // Delete teacher availability
      await tx.teacherAvailability.deleteMany({
        where: { teacherId: id },
      });

      // Delete teacher lesson settings
      await tx.teacherLessonSettings.deleteMany({
        where: { teacherId: id },
      });

      // Delete library items
      await tx.libraryItem.deleteMany({
        where: { teacherId: id },
      });

      // Delete recommendations
      await tx.recommendation.deleteMany({
        where: { teacherId: id },
      });

      // Note: Curriculum models don't exist in the current schema

      // Delete teacher profile
      await tx.teacherProfile.deleteMany({
        where: { userId: id },
      });

      // Finally, delete the user
      await tx.user.delete({
        where: { id },
      });
    });

    // Invalidate Next.js router & route caches for soft navigation
    revalidatePath('/admin');
    revalidatePath('/dashboard');

    return NextResponse.json({
      success: true,
      message: `Teacher ${teacher.name} has been successfully deleted`,
    });

  } catch (error) {
    apiLog.error('Error deleting teacher:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    
    // Check for specific Prisma errors
    if (error instanceof Error && error.message.includes('Foreign key constraint')) {
      return NextResponse.json(
        { 
          error: 'Cannot delete teacher',
          message: 'This teacher has related data that could not be deleted. Please contact support.'
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}