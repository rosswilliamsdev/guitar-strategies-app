import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { ZodError } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { updateCurriculumSchema } from "@/lib/validations";
import { apiLog } from "@/lib/logger";
import { planItemChanges, withCurrentProgress } from "@/lib/checklist-items";
import { canAccessTeacherContent } from "@/lib/ownership";
import { sanitizePlainText, sanitizeRichText } from "@/lib/sanitize";

// Disable caching for this route
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Fetch curriculum with all relations
    const curriculum = await prisma.curriculum.findUnique({
      where: { id },
      include: {
        sections: {
          include: {
            items: {
              orderBy: { sortOrder: "asc" },
            },
          },
          orderBy: { sortOrder: "asc" },
        },
        studentProgress: {
          // Students must not see their classmates' progress or contact details
          ...(session.user.role === "STUDENT" && {
            where: { student: { userId: session.user.id } },
          }),
          include: {
            student: {
              include: {
                user: {
                  select: {
                    name: true,
                    email: true,
                  },
                },
              },
            },
            itemProgress: true,  // Include item-level progress
          },
        },
        // Students receive this, so leave out the rest of the teacher's profile
        teacher: { select: { user: { select: { name: true } } } },
      },
    });

    if (!curriculum) {
      return NextResponse.json(
        { error: "Curriculum not found" },
        { status: 404 }
      );
    }

    // Teachers can view their own curriculums; students can view their teacher's
    if (!(await canAccessTeacherContent(session.user, curriculum.teacherId))) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    if (session.user.role === "STUDENT" && !curriculum.isPublished) {
      return NextResponse.json(
        { error: "Curriculum not found" },
        { status: 404 }
      );
    }

    apiLog.info("Fetched curriculum", {
      curriculumId: id,
      userId: session.user.id,
      sectionCount: curriculum.sections?.length || 0,
      itemCount: curriculum.sections?.reduce((sum, s) => sum + (s.items?.length || 0), 0) || 0,
    });

    return NextResponse.json({ curriculum: withCurrentProgress(curriculum) }, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0',
      },
    });
  } catch (error) {
    apiLog.error("Error fetching curriculum", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user || session.user.role !== "TEACHER") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const validatedData = updateCurriculumSchema.parse(body);

    // Verify the curriculum belongs to this teacher
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId: session.user.id },
    });

    const curriculum = await prisma.curriculum.findFirst({
      where: {
        id,
        teacherId: teacherProfile?.id,
      },
    });

    if (!curriculum) {
      return NextResponse.json(
        { error: "Curriculum not found or access denied" },
        { status: 404 }
      );
    }

    // Sanitize inputs
    const sanitizedTitle = validatedData.title
      ? sanitizePlainText(validatedData.title)
      : undefined;
    const sanitizedDescription = validatedData.description
      ? sanitizeRichText(validatedData.description)
      : undefined;

    const { removedItemIds } = validatedData;
    const editedItems = validatedData.items?.map((item) => ({
      ...item,
      title: sanitizePlainText(item.title),
    }));

    // Update the curriculum and its items together
    const updatedCurriculum = await prisma.$transaction(async (tx) => {
      if (removedItemIds?.length) {
        await tx.curriculumItem.deleteMany({
          where: { id: { in: removedItemIds }, section: { curriculumId: id } },
        });
      }

      if (editedItems) {
        const saved = await tx.curriculumItem.findMany({
          where: { section: { curriculumId: id } },
          select: { id: true, title: true, sortOrder: true },
        });
        const { updates, additions } = planItemChanges(saved, editedItems);

        for (const { id: itemId, ...data } of updates) {
          await tx.curriculumItem.updateMany({
            where: { id: itemId, section: { curriculumId: id } },
            data,
          });
        }

        if (additions.length > 0) {
          const section =
            (await tx.curriculumSection.findFirst({
              where: { curriculumId: id },
              // New items go at the end
              orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
              select: { id: true },
            })) ??
            (await tx.curriculumSection.create({
              data: { curriculumId: id, title: "Checklist Items" },
              select: { id: true },
            }));
          await tx.curriculumItem.createMany({
            data: additions.map((item) => ({ ...item, sectionId: section.id })),
          });
        }
      }

      return tx.curriculum.update({
        where: { id },
        data: {
          ...(sanitizedTitle && { title: sanitizedTitle }),
          ...(sanitizedDescription !== undefined && {
            description: sanitizedDescription,
          }),
          ...(validatedData.isPublished !== undefined && {
            isPublished: validatedData.isPublished,
          }),
        },
        include: {
          sections: {
            include: {
              items: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
      });
    }, { timeout: 15000 });

    apiLog.info("Updated curriculum", {
      curriculumId: id,
    });

    return NextResponse.json({ curriculum: updatedCurriculum });
  } catch (error) {
    apiLog.error("Error updating curriculum", {
      error: error instanceof Error ? error.message : String(error),
    });

    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user || session.user.role !== "TEACHER") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Verify the curriculum belongs to this teacher
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId: session.user.id },
    });

    const curriculum = await prisma.curriculum.findFirst({
      where: {
        id,
        teacherId: teacherProfile?.id,
      },
    });

    if (!curriculum) {
      return NextResponse.json(
        { error: "Curriculum not found or access denied" },
        { status: 404 }
      );
    }

    // Delete curriculum (cascade will delete sections, items, and progress)
    await prisma.curriculum.delete({
      where: { id },
    });

    apiLog.info("Deleted curriculum", {
      curriculumId: id,
      teacherId: teacherProfile?.id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    apiLog.error("Error deleting curriculum", {
      error: error instanceof Error ? error.message : String(error),
    });

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}