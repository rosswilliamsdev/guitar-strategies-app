import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { dbQuery } from "@/lib/db-with-retry";
import { generateInvoiceNumber } from "@/lib/invoice-automation";
import { prepareInvoiceItems } from "@/lib/invoice-billing";
import { apiLog } from "@/lib/logger";
import {
  getPaginationParams,
  getPrismaOffsetPagination,
  createPaginatedResponse,
} from "@/lib/pagination";
import { isStudentOfTeacher } from "@/lib/ownership";
import { RouteError } from "@/lib/route-error";
import { SERIALIZABLE } from "@/lib/student-transfer";
import { teacherRoute } from "@/lib/teacher-route";
import { invoiceSchema } from "@/lib/validations";
import { Prisma, InvoiceStatus } from "@prisma/client";

async function handleGET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "TEACHER") {
      return NextResponse.json(
        { error: "Access denied. Teachers only." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const studentId = url.searchParams.get("studentId");
    const month = url.searchParams.get("month");
    const status = url.searchParams.get("status");

    // Get pagination parameters
    const paginationParams = getPaginationParams(request);
    const { skip, take } = getPrismaOffsetPagination(paginationParams);

    const where: Prisma.InvoiceWhereInput = {
      teacherId: session.user.teacherProfile?.id,
    };

    if (studentId) {
      where.studentId = studentId;
    }

    if (month) {
      where.month = month;
    }

    if (status) {
      where.status = status as InvoiceStatus;
    }

    // Use retry logic for database queries
    const [invoices, total] = await Promise.all([
      dbQuery(() =>
        prisma.invoice.findMany({
          where,
          include: {
            teacher: {
              include: {
                user: true,
              },
            },
            student: {
              include: {
                user: true,
              },
            },
            items: true,
          },
          orderBy: {
            createdAt: "desc",
          },
          skip,
          take,
        }),
      ),
      dbQuery(() => prisma.invoice.count({ where })),
    ]);

    const paginatedResponse = await createPaginatedResponse(
      invoices,
      paginationParams.page || 1,
      paginationParams.limit || 20,
      total,
    );

    return NextResponse.json(paginatedResponse);
  } catch (error) {
    apiLog.error("Error fetching invoices:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

/** Bills a student, or someone who isn't in the app. */
export const POST = teacherRoute(async ({ request, teacher }) => {
  const { studentId, customFullName, customEmail, month, dueDate, items } =
    invoiceSchema.parse(await request.json());
  const { teacherId } = teacher;

  if (studentId && !(await isStudentOfTeacher(studentId, teacherId))) {
    throw new RouteError(404, "Student not found");
  }

  const invoice = await prisma.$transaction(async (tx) => {
    const { rows, subtotal, total } = await prepareInvoiceItems(
      tx,
      { teacherId, studentId: studentId || null },
      items,
    );
    return tx.invoice.create({
      data: {
        teacherId,
        ...(studentId ? { studentId } : { customFullName, customEmail }),
        invoiceNumber: await generateInvoiceNumber(teacherId, tx),
        month,
        dueDate: new Date(dueDate),
        subtotal,
        total,
        items: { create: rows },
      },
      select: { id: true },
    });
  }, SERIALIZABLE);

  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  return invoice;
});

// Export handlers directly (rate limiting temporarily disabled for Next.js 15 compatibility)
export const GET = handleGET;
