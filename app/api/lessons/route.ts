/**
 * @fileoverview API routes for lesson management.
 *
 * Handles CRUD operations for guitar lessons including:
 * - GET: Retrieve lessons with filtering and role-based access
 * - POST: Create new lessons (teachers only)
 *
 * Security:
 * - Session-based authentication required
 * - Role-based authorization (teachers can create/view their lessons, students can view their own)
 * - Teacher-student relationship verification
 */

import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createLessonSchema } from "@/lib/validations";
import { validateJsonSize } from "@/lib/request-validation";
import { sanitizeRichText, sanitizePlainText } from "@/lib/sanitize";
import { apiLog } from "@/lib/logger";
import {
  createCachedResponse,
  generateETag,
  isCacheValid,
  createNotModifiedResponse,
  CacheKeys,
  getCachedData,
  CACHE_DURATIONS,
  invalidateLessonCache,
} from "@/lib/cache";
import {
  getPaginationParams,
  getPrismaOffsetPagination,
  createPaginatedResponse,
  addPaginationHeaders,
} from "@/lib/pagination";
import { holdStudentAssignment } from "@/lib/ownership";
import { RouteError } from "@/lib/route-error";
import { findBookedLessonToComplete } from "@/lib/scheduler";
import { Prisma, LessonStatus, type Lesson } from "@prisma/client";

/**
 * GET /api/lessons
 *
 * Retrieves lessons based on user role and query parameters.
 *
 * Query Parameters:
 * - studentId: Filter lessons for specific student (teachers only)
 * - teacherId: Filter lessons for specific teacher (admin only)
 * - status: Filter by lesson status (SCHEDULED, COMPLETED, CANCELLED, MISSED)
 * - future: If 'true', only return future lessons
 * - dateFrom: Filter lessons from this date (ISO string)
 * - dateTo: Filter lessons up to this date (ISO string)
 *
 * Authorization:
 * - TEACHER: Can view all their lessons, optionally filtered by student
 * - STUDENT: Can only view their own lessons
 * - ADMIN: Has full access (implementation pending)
 *
 * @param request - Next.js request object with query parameters
 * @returns JSON response with lessons array or error
 */
async function handleGET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get("studentId") || undefined;
    const status = searchParams.get("status") || undefined;
    const future = searchParams.get("future") || undefined;
    const dateFrom = searchParams.get("dateFrom") || undefined;
    const dateTo = searchParams.get("dateTo") || undefined;

    // Get pagination parameters
    const paginationParams = getPaginationParams(request);
    const { skip, take } = getPrismaOffsetPagination(paginationParams);

    const whereClause: Prisma.LessonWhereInput = {};

    // Add status filter if provided (validate against LessonStatus enum)
    if (status && Object.values(LessonStatus).includes(status as LessonStatus)) {
      whereClause.status = status as LessonStatus;
    }

    // Add future filter - only lessons after current date
    if (future === "true") {
      whereClause.date = { gte: new Date() };
    }

    // Add date range filter if provided
    if (dateFrom || dateTo) {
      const existingDateFilter = whereClause.date as Prisma.DateTimeFilter | undefined;
      whereClause.date = {
        ...(existingDateFilter || {}),
        ...(dateFrom && { gte: new Date(dateFrom) }),
        ...(dateTo && { lte: new Date(dateTo) }),
      };
    }

    if (session.user.role === "TEACHER") {
      // Get teacher's profile to find associated lessons
      const teacherProfile = await prisma.teacherProfile.findUnique({
        where: { userId: session.user.id },
      });

      if (!teacherProfile) {
        return NextResponse.json(
          { error: "Teacher profile not found" },
          { status: 404 },
        );
      }

      whereClause.teacherId = teacherProfile.id;

      // Optional student filter for teachers
      if (studentId) {
        whereClause.studentId = studentId;
      }
    } else if (session.user.role === "STUDENT") {
      // Get student's profile to find their lessons
      const studentProfile = await prisma.studentProfile.findUnique({
        where: { userId: session.user.id },
      });

      if (!studentProfile) {
        return NextResponse.json(
          { error: "Student profile not found" },
          { status: 404 },
        );
      }

      whereClause.studentId = studentProfile.id;
    } else {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Skip caching for "last lesson" lookups (limit=1 + status + studentId)
    // These need real-time data for lesson form summaries
    const isLastLessonLookup =
      paginationParams.limit === 1 &&
      status === 'COMPLETED' &&
      studentId !== undefined;

    apiLog.info('[GET /api/lessons] Cache decision', {
      limit: paginationParams.limit,
      status,
      studentId,
      isLastLessonLookup,
    });

    let lessons, total;

    if (isLastLessonLookup) {
      // Direct database query without caching for last lesson lookups
      [lessons, total] = await Promise.all([
        prisma.lesson.findMany({
          where: whereClause,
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
          orderBy: {
            date: future === "true" ? "asc" : "desc",
          },
          skip,
          take,
        }),
        prisma.lesson.count({ where: whereClause }),
      ]);
    } else {
      // Use caching for normal lesson list queries
      const profileId =
        session.user.role === "TEACHER"
          ? (
              await prisma.teacherProfile.findUnique({
                where: { userId: session.user.id },
              })
            )?.id
          : (
              await prisma.studentProfile.findUnique({
                where: { userId: session.user.id },
              })
            )?.id;

      if (!profileId) {
        return NextResponse.json({ error: "Profile not found" }, { status: 404 });
      }

      const baseKey =
        session.user.role === "TEACHER"
          ? CacheKeys.teacherLessons(profileId, paginationParams.page)
          : CacheKeys.studentLessons(profileId, paginationParams.page);

      // Include the filters, or one query is answered with another's lessons
      const cacheKey = `${baseKey}:${JSON.stringify([
        paginationParams.limit,
        status,
        studentId,
        future,
        dateFrom,
        dateTo,
      ])}`;

      // Use Redis cache with automatic fallback
      const cachedData = await getCachedData(
        cacheKey,
        async () => {
          const [lessons, total] = await Promise.all([
            prisma.lesson.findMany({
              where: whereClause,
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
              orderBy: {
                date: future === "true" ? "asc" : "desc",
              },
              skip,
              take,
            }),
            prisma.lesson.count({ where: whereClause }),
          ]);

          return { lessons, total };
        },
        CACHE_DURATIONS.DYNAMIC_SHORT, // Cache for 1 minute since lessons change frequently
      );

      lessons = cachedData.lessons;
      total = cachedData.total;
    }

    // Generate ETag for HTTP cache validation
    const etag = generateETag({ lessons, timestamp: Date.now() });
    const lastModified =
      lessons.length > 0
        ? new Date(
            Math.max(
              ...lessons.map((l) =>
                new Date(l.updatedAt || l.createdAt).getTime(),
              ),
            ),
          )
        : new Date();

    // Check if client has valid HTTP cache
    if (isCacheValid(request, etag, lastModified)) {
      return createNotModifiedResponse();
    }

    // Create paginated response
    const paginatedResponse = await createPaginatedResponse(
      lessons,
      paginationParams.page || 1,
      paginationParams.limit || 20,
      total,
    );

    // Create response with cache headers
    const response = createCachedResponse(paginatedResponse, "LESSONS", {
      etag,
      lastModified,
    });

    // Add pagination headers
    addPaginationHeaders(response, paginatedResponse.pagination);

    return response;
  } catch (error) {
    apiLog.error("Error fetching lessons:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/lessons
 *
 * Creates a new lesson record. Only accessible to teachers.
 *
 * Request Body:
 * - studentId: ID of the student (required)
 * - date: Lesson date (required)
 * - duration: Lesson duration in minutes (optional, defaults to 30)
 * - notes: Rich text lesson notes (optional)
 * - homework: Homework assignments (optional)
 * - progress: Student progress notes (optional)
 * - focusAreas: Array of focus areas (optional)
 * - songsPracticed: Array of songs practiced (optional)
 * - nextSteps: Next steps for student (optional)
 * - status: Lesson status (optional, defaults to 'COMPLETED')
 * - requestKey: UUID that stays the same when saving is retried (optional)
 *
 * Validation:
 * - Uses Zod schema validation for request body
 * - Verifies teacher-student relationship
 * - Ensures student belongs to the requesting teacher
 *
 * @param request - Next.js request object with lesson data
 * @returns JSON response with created lesson or error
 */
async function handlePOST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "TEACHER") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // Validate request size (rich text content can be large)
    const sizeValidation = validateJsonSize(body, "RICH_TEXT");
    if (sizeValidation) {
      return sizeValidation;
    }

    const validatedData = createLessonSchema.parse(body);

    // Get teacher's profile
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId: session.user.id },
    });

    if (!teacherProfile) {
      return NextResponse.json(
        { error: "Teacher profile not found" },
        { status: 404 },
      );
    }

    // Verify student belongs to this teacher (security check)
    const studentProfile = await prisma.studentProfile.findUnique({
      where: {
        id: validatedData.studentId,
        teacherId: teacherProfile.id,
      },
    });

    if (!studentProfile) {
      return NextResponse.json(
        { error: "Student not found or not assigned to you" },
        { status: 404 },
      );
    }

    // Sanitize rich text fields before saving
    const sanitizedNotes = validatedData.notes
      ? sanitizeRichText(validatedData.notes)
      : null;
    const sanitizedHomework = validatedData.homework
      ? sanitizeRichText(validatedData.homework)
      : null;
    const sanitizedProgress = validatedData.progress
      ? sanitizeRichText(validatedData.progress)
      : null;
    const sanitizedNextSteps = validatedData.nextSteps
      ? sanitizeRichText(validatedData.nextSteps)
      : null;

    // Sanitize plain text fields
    const sanitizedFocusAreas = validatedData.focusAreas?.map((area) =>
      sanitizePlainText(area),
    );
    const sanitizedSongsPracticed = validatedData.songsPracticed?.map((song) =>
      sanitizePlainText(song),
    );

    const lessonStatus = validatedData.status || "COMPLETED";
    const lessonData = {
      notes: sanitizedNotes,
      homework: sanitizedHomework,
      progress: sanitizedProgress,
      focusAreas: sanitizedFocusAreas?.join(",") || null,
      songsPracticed: sanitizedSongsPracticed?.join(",") || null,
      nextSteps: sanitizedNextSteps,
      status: lessonStatus,
      checklistItems: body.checklistItems || null, // Store checklist items
    };
    const include = {
      student: {
        include: { user: true },
      },
      teacher: {
        include: { user: true },
      },
      attachments: true,
      links: true,
    };

    const { studentId, requestKey } = validatedData;
    const findEarlierAttempt = async () => {
      if (!requestKey) return null;
      const earlier = await prisma.lesson.findUnique({
        where: {
          teacherId_requestKey: { teacherId: teacherProfile.id, requestKey },
        },
      });
      if (earlier && earlier.studentId !== studentId) {
        throw new RouteError(
          409,
          "This lesson was already saved for another student. Open it from your lessons to change it.",
        );
      }
      return earlier;
    };

    // Keep the lesson's time, length and price, and anything already on it that
    // wasn't filled in again
    const saveOnto = (existing: Lesson) =>
      prisma.lesson.update({
        where: { id: existing.id },
        data: {
          ...lessonData,
          notes: lessonData.notes ?? existing.notes,
          homework: lessonData.homework ?? existing.homework,
          progress: lessonData.progress ?? existing.progress,
          focusAreas: lessonData.focusAreas ?? existing.focusAreas,
          songsPracticed: lessonData.songsPracticed ?? existing.songsPracticed,
          nextSteps: lessonData.nextSteps ?? existing.nextSteps,
          checklistItems: lessonData.checklistItems ?? existing.checklistItems,
          requestKey: requestKey ?? existing.requestKey,
          version: { increment: 1 },
        },
        include,
      });

    const saveLesson = async () => {
      // An earlier attempt may have saved the lesson without the teacher's
      // browser hearing back. Otherwise, complete the booked lesson. Without
      // either, record the lesson as a new one.
      const existing =
        (await findEarlierAttempt()) ??
        (lessonStatus === "COMPLETED"
          ? await findBookedLessonToComplete(
              teacherProfile.id,
              studentId,
              validatedData.date,
              teacherProfile.timezone,
            )
          : null);
      if (existing) return saveOnto(existing);

      return prisma.$transaction(async (tx) => {
        if (!(await holdStudentAssignment(tx, studentId, teacherProfile.id))) {
          throw new RouteError(409, "This student has a different teacher now");
        }
        return tx.lesson.create({
          data: {
            ...lessonData,
            teacherId: teacherProfile.id,
            studentId,
            date: validatedData.date,
            duration: validatedData.duration || 30,
            timezone: teacherProfile.timezone,
            requestKey,
          },
          include,
        });
      });
    };

    const lesson = await saveLesson().catch((error: unknown) => {
      // Another attempt saved the lesson in the meantime, so now it's found
      if (
        requestKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return saveLesson();
      }
      throw error;
    });

    // Invalidate related caches after creating a lesson
    await invalidateLessonCache(
      lesson.id,
      teacherProfile.id,
      validatedData.studentId,
    );

    // Invalidate Next.js router & route caches so soft navigation
    // shows fresh data without requiring window.location.href
    revalidatePath('/lessons');
    revalidatePath('/dashboard');
    revalidatePath(`/lessons/${lesson.id}`);

    // Note: Email is sent separately after attachments/links are uploaded
    // See /api/lessons/[id]/send-email endpoint

    return NextResponse.json({ lesson }, { status: 201 });
  } catch (error) {
    if (error instanceof RouteError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    apiLog.error("Error creating lesson:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    // Handle validation errors from Zod
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? "Invalid lesson data" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
// Export handlers directly (rate limiting temporarily disabled for Next.js 15 compatibility)
export const GET = handleGET;
export const POST = handlePOST;
