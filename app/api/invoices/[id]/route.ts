import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { apiLog } from "@/lib/logger";
import { prepareInvoiceItems } from "@/lib/invoice-billing";
import { isStudentOfTeacher } from "@/lib/ownership";
import { RouteError } from "@/lib/route-error";
import { SERIALIZABLE } from "@/lib/student-transfer";
import { teacherRoute } from "@/lib/teacher-route";
import { invoiceSchema, markInvoicePaidSchema } from "@/lib/validations";

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id },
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
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // Check authorization - teachers can see their own invoices, students can see invoices for them
    const isTeacher =
      session.user.role === "TEACHER" &&
      invoice.teacherId === session.user.teacherProfile?.id;
    const isStudent =
      session.user.role === "STUDENT" &&
      invoice.studentId === session.user.studentProfile?.id;
    const isAdmin = session.user.role === "ADMIN";

    if (!isTeacher && !isStudent && !isAdmin) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    return NextResponse.json({ invoice });
  } catch (error) {
    apiLog.error("Error fetching invoice:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/** Marks an unpaid invoice as paid, or replaces the contents of a pending one. */
export const PUT = teacherRoute<{ id: string }>(
  async ({ request, teacher, params: { id } }) => {
    const { teacherId } = teacher;
    const body: unknown = await request.json();

    if (typeof body === "object" && body !== null && "status" in body) {
      const payment = markInvoicePaidSchema.parse(body);
      const { count } = await prisma.invoice.updateMany({
        where: { id, teacherId, status: { notIn: ["PAID", "CANCELLED"] } },
        data: { ...payment, paidAt: new Date() },
      });
      if (count === 0) {
        const exists = await prisma.invoice.count({ where: { id, teacherId } });
        throw exists
          ? new RouteError(409, "This invoice is already paid or cancelled")
          : new RouteError(404, "Invoice not found");
      }
    } else {
      const { studentId, customFullName, customEmail, month, dueDate, items } =
        invoiceSchema.parse(body);

      await prisma.$transaction(async (tx) => {
        const existing = await tx.invoice.findFirst({
          where: { id, teacherId },
          select: { studentId: true, status: true },
        });
        if (!existing) throw new RouteError(404, "Invoice not found");
        if (existing.status !== "PENDING") {
          throw new RouteError(409, "Only pending invoices can be edited");
        }
        // The invoice may be for a student who has since changed teachers
        if (
          studentId &&
          studentId !== existing.studentId &&
          !(await isStudentOfTeacher(studentId, teacherId))
        ) {
          throw new RouteError(404, "Student not found");
        }

        const { rows, subtotal, total } = await prepareInvoiceItems(
          tx,
          { teacherId, studentId: studentId || null, invoiceId: id },
          items,
        );
        await tx.invoice.update({
          where: { id },
          data: {
            studentId: studentId || null,
            customFullName: studentId ? null : customFullName,
            customEmail: studentId ? null : customEmail,
            month,
            dueDate: new Date(dueDate),
            subtotal,
            total,
            items: { deleteMany: {}, create: rows },
          },
        });
      }, SERIALIZABLE);
    }

    revalidatePath("/invoices");
    revalidatePath("/dashboard");
    return { id };
  },
);

async function handleDELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "TEACHER") {
      return NextResponse.json(
        { error: "Access denied. Teachers only." },
        { status: 403 }
      );
    }

    const existingInvoice = await prisma.invoice.findUnique({
      where: { id: id },
    });

    if (!existingInvoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    if (existingInvoice.teacherId !== session.user.teacherProfile?.id) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Allow deletion of any invoice that belongs to the teacher
    // No status restriction - teachers can delete any of their invoices

    await prisma.invoice.delete({
      where: { id: id },
    });

    // Invalidate Next.js router & route caches
    revalidatePath('/invoices');
    revalidatePath('/dashboard');

    return NextResponse.json({ success: true });
  } catch (error) {
    apiLog.error("Error deleting invoice:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// Export handlers directly (middleware temporarily disabled for Next.js 15 compatibility)
export const GET = handleGET;
export const DELETE = handleDELETE;
