import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { apiLog } from '@/lib/logger';
import { getSignedDownloadUrl } from '@/lib/blob-storage';
import { canAccessLesson, canReadSharedLesson } from '@/lib/ownership';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: lessonId, attachmentId } = await params;

    // Get the attachment to access its file URL
    const attachment = await prisma.lessonAttachment.findFirst({
      where: { id: attachmentId, lessonId },
      select: {
        fileUrl: true,
        lesson: { select: { teacherId: true, studentId: true, date: true } }
      }
    });

    if (!attachment) {
      return NextResponse.json({
        error: 'Attachment not found'
      }, { status: 404 });
    }

    if (
      !canAccessLesson(session.user, attachment.lesson) &&
      !(await canReadSharedLesson(session.user, attachment.lesson))
    ) {
      return NextResponse.json({
        error: 'Not authorized to access this attachment'
      }, { status: 403 });
    }

    // Generate signed URL for secure download
    const signedUrl = await getSignedDownloadUrl(attachment.fileUrl);

    return NextResponse.json({
      success: true,
      signedUrl
    });

  } catch (error) {
    apiLog.error('Attachment download error:', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    });
    return NextResponse.json({
      error: 'Failed to generate download URL'
    }, { status: 500 });
  }
}
