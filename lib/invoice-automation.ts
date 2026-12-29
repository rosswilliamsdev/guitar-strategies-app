import { prisma } from "@/lib/db";
import { addDays, format, startOfMonth, endOfMonth } from "date-fns";
import { sendEmail, createInvoiceEmail } from "@/lib/email";
import { getSystemSettings, isEmailTypeEnabled } from "@/lib/admin-settings";
import { getLessonPrice } from "@/lib/invoice-billing";
import { invoiceLog, emailLog } from "@/lib/logger";
import type { SafeTeacherProfile } from "@/types";

export interface InvoiceItem {
  description: string;
  quantity: number;
  rate: number;
  amount: number;
  lessonDate?: Date;
  lessonId?: string;
}

export interface CreateInvoiceData {
  teacherId: string;
  studentId: string;
  month: string;
  dueDate: Date;
  items: InvoiceItem[];
}

/**
 * Takes the teacher's next invoice number. Numbers restart each year and are
 * never reused. Call it in the transaction that saves the invoice: the update
 * locks the teacher's row, so two invoices can't get the same number.
 */
export async function takeInvoiceNumber(
  tx: Pick<typeof prisma, "teacherProfile" | "invoice">,
  teacherId: string,
): Promise<string> {
  const year = new Date().getFullYear();
  await tx.teacherProfile.updateMany({
    where: { id: teacherId, lastInvoiceYear: { lt: year } },
    data: { lastInvoiceYear: year, lastInvoiceNumber: 0 },
  });

  // Skip numbers the counter doesn't know about, such as one saved by the
  // previous version of the app while this one was being deployed
  for (;;) {
    const last = await tx.teacherProfile.update({
      where: { id: teacherId },
      data: { lastInvoiceNumber: { increment: 1 } },
      select: { lastInvoiceNumber: true, lastInvoiceYear: true },
    });
    const invoiceNumber = `INV-${last.lastInvoiceYear}-${String(last.lastInvoiceNumber).padStart(3, "0")}`;
    const taken = await tx.invoice.count({ where: { teacherId, invoiceNumber } });
    if (!taken) return invoiceNumber;
  }
}

/**
 * Create an invoice automatically
 */
export async function createAutomaticInvoice(data: CreateInvoiceData) {
  // Calculate totals
  const subtotal = data.items.reduce((sum, item) => sum + item.amount, 0);
  const total = subtotal;

  const invoice = await prisma.$transaction(async (tx) =>
    tx.invoice.create({
      data: {
        teacherId: data.teacherId,
        studentId: data.studentId,
        invoiceNumber: await takeInvoiceNumber(tx, data.teacherId),
        month: data.month,
        dueDate: data.dueDate,
        subtotal,
        total,
        items: {
          create: data.items.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            rate: item.rate,
            amount: item.amount,
            lessonDate: item.lessonDate,
            lessonId: item.lessonId,
          })),
        },
      },
      include: {
        teacher: {
          include: {
            user: true,
            lessonSettings: true,
          },
        },
        student: {
          include: {
            user: true,
          },
        },
        items: true,
      },
    }),
  );

  return invoice;
}

/**
 * Create invoice for a single lesson immediately after booking
 */
export async function createSingleLessonInvoice(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      teacher: {
        include: {
          user: true,
          lessonSettings: true,
        },
      },
      student: {
        include: {
          user: true,
        },
      },
      recurringSlot: true,
    },
  });

  if (!lesson || !lesson.teacher.lessonSettings) {
    throw new Error("Lesson or teacher settings not found");
  }

  // Get system settings for due date calculation
  const systemSettings = await getSystemSettings();

  const rate = getLessonPrice(lesson, lesson.teacher.lessonSettings);

  const items: InvoiceItem[] = [
    {
      description: `Guitar Lesson - ${format(lesson.date, "MMM dd, yyyy")}`,
      quantity: 1,
      rate,
      amount: rate,
      lessonDate: lesson.date,
      lessonId: lesson.id,
    },
  ];

  const dueDate = addDays(new Date(), systemSettings.defaultInvoiceDueDays);

  const invoice = await createAutomaticInvoice({
    teacherId: lesson.teacherId,
    studentId: lesson.studentId,
    month: format(lesson.date, "yyyy-MM"),
    dueDate,
    items,
  });

  // Send invoice email to student (only if enabled)
  if (await isEmailTypeEnabled("invoice")) {
    try {
      const paymentInfo = buildPaymentInfo(lesson.teacher);

      const emailContent = createInvoiceEmail(
        lesson.student.user.name || "Student",
        invoice.invoiceNumber,
        invoice.total,
        format(invoice.dueDate, "MMM dd, yyyy"),
        lesson.teacher.user.name || "Teacher",
        invoice.month,
        items.length,
        paymentInfo,
      );

      await sendEmail({
        to: lesson.student.user.email,
        subject: `Invoice ${invoice.invoiceNumber} - Guitar Lesson Payment`,
        html: emailContent,
      });
    } catch (error) {
      emailLog.error("Failed to send single lesson invoice email", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        invoiceId: invoice.id,
        studentEmail: lesson.student.user.email,
      });
    }
  }

  return invoice;
}

/**
 * Generate monthly invoices for all recurring lessons
 * This should be run on the 1st of each month
 */
export async function generateMonthlyRecurringInvoices(
  targetMonth: Date = new Date(),
) {
  const monthString = format(targetMonth, "yyyy-MM");
  const startDate = startOfMonth(targetMonth);
  const endDate = endOfMonth(targetMonth);

  invoiceLog.info("Starting monthly invoice generation", {
    monthString,
    year: targetMonth.getFullYear(),
    month: targetMonth.getMonth() + 1,
  });

  // Get all active recurring slots
  const recurringSlots = await prisma.recurringSlot.findMany({
    where: {
      status: "ACTIVE",
    },
    include: {
      teacher: {
        include: {
          user: true,
          lessonSettings: true,
        },
      },
      student: {
        include: {
          user: true,
        },
      },
      lessons: {
        where: {
          date: {
            gte: startDate,
            lte: endDate,
          },
          status: {
            in: ["SCHEDULED", "COMPLETED"],
          },
        },
        orderBy: {
          date: "asc",
        },
      },
    },
  });

  const results = {
    invoicesCreated: 0,
    errors: [] as string[],
  };

  for (const slot of recurringSlots) {
    try {
      // Check if invoice already exists for this month
      const existingInvoice = await prisma.invoice.findFirst({
        where: {
          teacherId: slot.teacherId,
          studentId: slot.studentId,
          month: monthString,
        },
      });

      if (existingInvoice) {
        invoiceLog.debug("Invoice already exists", {
          studentName: slot.student.user.name,
          month: monthString,
          studentId: slot.student.id,
        });
        continue;
      }

      if (slot.lessons.length === 0) {
        invoiceLog.debug("No lessons found for student in month", {
          studentName: slot.student.user.name,
          month: monthString,
          studentId: slot.student.id,
        });
        continue;
      }

      if (!slot.teacher.lessonSettings) {
        invoiceLog.warn("No lesson settings for teacher", {
          teacherName: slot.teacher.user.name,
          teacherId: slot.teacher.id,
        });
        continue;
      }

      const { lessonSettings } = slot.teacher;

      // Create invoice items for each lesson in the month
      const items: InvoiceItem[] = slot.lessons.map((lesson) => {
        const rate = getLessonPrice(
          { duration: lesson.duration, recurringSlot: slot },
          lessonSettings,
        );
        return {
          description: `Guitar Lesson - ${format(lesson.date, "MMM dd, yyyy")}`,
          quantity: 1,
          rate,
          amount: rate,
          lessonDate: lesson.date,
          lessonId: lesson.id,
        };
      });

      // Get system settings for due date calculation
      const systemSettings = await getSystemSettings();
      const dueDate = addDays(new Date(), systemSettings.defaultInvoiceDueDays);

      const invoice = await createAutomaticInvoice({
        teacherId: slot.teacherId,
        studentId: slot.studentId,
        month: monthString,
        dueDate,
        items,
      });

      // Send invoice email to student (only if enabled)
      if (await isEmailTypeEnabled("invoice")) {
        try {
          const paymentInfo = buildPaymentInfo(slot.teacher);

          const emailContent = createInvoiceEmail(
            slot.student.user.name || "Student",
            invoice.invoiceNumber,
            invoice.total,
            format(invoice.dueDate, "MMM dd, yyyy"),
            slot.teacher.user.name || "Teacher",
            invoice.month,
            items.length,
            paymentInfo,
          );

          await sendEmail({
            to: slot.student.user.email,
            subject: `Monthly Invoice ${invoice.invoiceNumber} - Guitar Lessons`,
            html: emailContent,
          });

          invoiceLog.info("Invoice created and sent", {
            invoiceNumber: invoice.invoiceNumber,
            studentName: slot.student.user.name,
            studentId: slot.student.id,
            total: invoice.total,
          });
        } catch (emailError) {
          emailLog.error("Failed to send monthly invoice email", {
            studentName: slot.student.user.name,
            studentId: slot.student.id,
            error:
              emailError instanceof Error
                ? emailError.message
                : String(emailError),
            stack: emailError instanceof Error ? emailError.stack : undefined,
            invoiceNumber: invoice.invoiceNumber,
          });
          results.errors.push(
            `Failed to send email for ${slot.student.user.name}: ${emailError instanceof Error ? emailError.message : "Unknown error"}`,
          );
        }
      } else {
        invoiceLog.info("Invoice created (email disabled)", {
          invoiceNumber: invoice.invoiceNumber,
          studentName: slot.student.user.name,
          studentId: slot.student.id,
          total: invoice.total,
        });
      }

      results.invoicesCreated++;
    } catch (error) {
      const errorMessage = `Failed to create invoice for ${slot.student.user.name}: ${error instanceof Error ? error.message : "Unknown error"}`;
      invoiceLog.error("Failed to create invoice", {
        studentName: slot.student.user.name,
        studentId: slot.student.id,
        error: errorMessage,
        stack: error instanceof Error ? error.stack : undefined,
      });
      results.errors.push(errorMessage);
    }
  }

  invoiceLog.info("Monthly invoice generation completed", {
    invoicesCreated: results.invoicesCreated,
    errorsCount: results.errors.length,
    success: results.errors.length === 0,
    month: monthString,
  });
  return results;
}

/**
 * Build payment information string from teacher profile
 */
function buildPaymentInfo(teacher: SafeTeacherProfile): {
  venmoHandle?: string;
  paypalEmail?: string;
  zelleEmail?: string;
} {
  return {
    venmoHandle: teacher.venmoHandle ?? undefined,
    paypalEmail: teacher.paypalEmail ?? undefined,
    zelleEmail: teacher.zelleEmail ?? undefined,
  };
}
