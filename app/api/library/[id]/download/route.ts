import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { apiLog } from '@/lib/logger';
import { getSignedDownloadUrl } from '@/lib/blob-storage';
import { canAccessTeacherContent } from '@/lib/ownership';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    // Get the library item to access its file URL
    const libraryItem = await prisma.libraryItem.findUnique({
      where: { id },
      select: { fileUrl: true, teacherId: true }
    });

    if (!libraryItem) {
      return NextResponse.json({
        error: 'Library item not found'
      }, { status: 404 });
    }

    if (!(await canAccessTeacherContent(session.user, libraryItem.teacherId))) {
      return NextResponse.json({
        error: 'Not authorized to access this file'
      }, { status: 403 });
    }

    // Generate signed URL for secure download
    const signedUrl = await getSignedDownloadUrl(libraryItem.fileUrl);

    // Increment download count
    await prisma.libraryItem.update({
      where: { id },
      data: {
        downloadCount: {
          increment: 1
        }
      }
    });

    return NextResponse.json({
      success: true,
      signedUrl
    });

  } catch (error) {
    apiLog.error('Download tracking error:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json({
      error: 'Failed to generate download URL'
    }, { status: 500 });
  }
}