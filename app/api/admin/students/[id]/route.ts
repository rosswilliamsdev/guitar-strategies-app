import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { apiLog } from '@/lib/logger';
import { deleteLessonFiles, deleteStudent } from '@/lib/student-deletion';
import { revalidatePath } from 'next/cache';

interface Params {
  params: Promise<{
    id: string;
  }>;
}

// DELETE /api/admin/students/[id] - Delete a student and all related data
async function handleDELETE(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Only admins can delete students (includes teacher-admins)
    const isAdmin = session.user.role === 'ADMIN' ||
                    (session.user.role === 'TEACHER' && session.user.teacherProfile?.isAdmin === true);

    if (!isAdmin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { id } = await params;

    // The ID here is the user's, not the student profile's
    const student = await prisma.user.findUnique({
      where: { id },
      select: {
        name: true,
        email: true,
        role: true,
        studentProfile: { select: { id: true } },
      },
    });

    if (!student) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }

    if (student.role !== 'STUDENT') {
      return NextResponse.json({ error: 'User is not a student' }, { status: 400 });
    }

    const profile = student.studentProfile;
    if (profile) {
      const files = await prisma.$transaction((tx) =>
        deleteStudent(tx, { id: profile.id, userId: id, user: student }),
      );
      deleteLessonFiles(files);
    } else {
      await prisma.user.delete({ where: { id } });
    }

    // Invalidate Next.js router & route caches for soft navigation
    revalidatePath('/admin');
    revalidatePath('/students');
    revalidatePath('/dashboard');

    return NextResponse.json({
      success: true,
      message: `Student ${student.name} has been successfully deleted`,
    });

  } catch (error) {
    apiLog.error('Error deleting student:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    
    // Check for specific Prisma errors
    if (error instanceof Error && error.message.includes('Foreign key constraint')) {
      return NextResponse.json(
        { 
          error: 'Cannot delete student',
          message: 'This student has related data that could not be deleted. Please contact support.'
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

// Export handler directly (middleware temporarily disabled for Next.js 15 compatibility)
export const DELETE = handleDELETE;