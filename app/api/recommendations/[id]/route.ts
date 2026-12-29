import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { deleteFileFromBlob } from '@/lib/blob-storage';
import { prisma } from '@/lib/db';
import { apiLog } from '@/lib/logger';
import { createBadRequestResponse } from '@/lib/api-responses';
import { recommendationSchema } from '@/lib/validations';
import { revalidatePath } from 'next/cache';

// Disable caching for this route
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== 'TEACHER') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const recommendation = await prisma.recommendation.findUnique({
      where: { id },
      include: {
        teacher: {
          include: { user: true }
        }
      }
    });

    if (!recommendation) {
      return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
    }

    // Check if the teacher owns this recommendation
    if (recommendation.teacher.userId !== session.user.id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    return NextResponse.json({ recommendation });

  } catch (error) {
    apiLog.error('Recommendation fetch error:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json({ 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== 'TEACHER') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const validation = recommendationSchema.safeParse(
      await request.json().catch(() => null)
    );
    if (!validation.success) {
      return createBadRequestResponse(
        validation.error.issues[0].message,
        validation.error.flatten().fieldErrors
      );
    }
    const { title, description, link, category, price, priority } = validation.data;

    // Check if recommendation exists and belongs to teacher
    const existingRecommendation = await prisma.recommendation.findUnique({
      where: { id },
      include: {
        teacher: true
      }
    });

    if (!existingRecommendation) {
      return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
    }

    if (existingRecommendation.teacher.userId !== session.user.id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Update recommendation
    const recommendation = await prisma.recommendation.update({
      where: { id },
      data: {
        title,
        description,
        link: link || null,
        category,
        price: price || null,
        priority,
      }
    });

    return NextResponse.json({ 
      success: true, 
      recommendation 
    });

  } catch (error) {
    apiLog.error('Recommendation update error:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json({ 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== 'TEACHER') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    // Check if recommendation exists and belongs to teacher
    const existingRecommendation = await prisma.recommendation.findUnique({
      where: { id },
      include: {
        teacher: true
      }
    });

    if (!existingRecommendation) {
      return NextResponse.json({ error: 'Recommendation not found' }, { status: 404 });
    }

    if (existingRecommendation.teacher.userId !== session.user.id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Delete recommendation
    await prisma.recommendation.delete({
      where: { id }
    });
    if (existingRecommendation.imageUrl) {
      await deleteFileFromBlob(existingRecommendation.imageUrl);
    }

    // Invalidate Next.js router & route caches for soft navigation
    revalidatePath('/recommendations');
    revalidatePath('/dashboard');

    return NextResponse.json({ success: true });

  } catch (error) {
    apiLog.error('Recommendation deletion error:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    return NextResponse.json({ 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}