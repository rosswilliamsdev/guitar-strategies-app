/**
 * @fileoverview What a lesson costs, which lessons can still be billed, and the
 * checks on an invoice's items before it's saved.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import type { InvoiceInput } from "@/lib/validations";
import type { BillableLesson } from "@/types";

/** A cancelled invoice doesn't count: its lessons can be billed again. */
const onAnInvoice = {
  invoice: { status: { not: "CANCELLED" } },
} satisfies Prisma.InvoiceItemWhereInput;

/**
 * A lesson's price in cents. Weekly lessons keep the price agreed when they were
 * booked, so raising prices doesn't change them. Everything else, including a
 * weekly lesson whose length was changed, uses the teacher's current prices.
 */
export function getLessonPrice(
  lesson: {
    duration: number;
    recurringSlot?: { duration: number; perLessonPrice: number } | null;
  },
  settings: { price30Min: number; price60Min: number } | null,
): number {
  const slot = lesson.recurringSlot;
  if (slot && slot.duration === lesson.duration) return slot.perLessonPrice;
  if (!settings) return 0;
  if (lesson.duration === 30) return settings.price30Min;
  // Logged lessons can be any length, so work those out from the hourly price
  return Math.round((settings.price60Min * lesson.duration) / 60);
}

/** The student's lessons in a period that aren't on an invoice yet. */
export async function getBillableLessons(
  teacherId: string,
  studentId: string,
  period: { from: Date; to: Date },
): Promise<BillableLesson[]> {
  const [lessons, settings] = await Promise.all([
    prisma.lesson.findMany({
      where: {
        teacherId,
        studentId,
        date: { gte: period.from, lte: period.to },
        status: { not: "CANCELLED" },
        invoiceItems: { none: onAnInvoice },
      },
      select: {
        id: true,
        date: true,
        duration: true,
        status: true,
        recurringSlot: { select: { duration: true, perLessonPrice: true } },
      },
      orderBy: { date: "asc" },
    }),
    prisma.teacherLessonSettings.findUnique({ where: { teacherId } }),
  ]);
  return lessons.map((lesson) => ({
    id: lesson.id,
    date: lesson.date.toISOString(),
    duration: lesson.duration,
    status: lesson.status,
    price: getLessonPrice(lesson, settings),
  }));
}

/**
 * Checks an invoice's lessons and works out its amounts. Call it in the
 * SERIALIZABLE transaction that saves the invoice, or two invoices created at
 * once could bill the same lesson.
 *
 * @param invoiceId - The invoice being edited, which may keep its own lessons
 */
export async function prepareInvoiceItems(
  tx: Pick<typeof prisma, "lesson">,
  invoice: { teacherId: string; studentId: string | null; invoiceId?: string },
  items: InvoiceInput["items"],
) {
  const lessonIds = items.flatMap((item) => item.lessonId ?? []);
  if (new Set(lessonIds).size !== lessonIds.length) {
    throw new RouteError(400, "A lesson can only be on an invoice once");
  }

  const lessons =
    lessonIds.length > 0 && invoice.studentId
      ? await tx.lesson.findMany({
          where: {
            id: { in: lessonIds },
            teacherId: invoice.teacherId,
            studentId: invoice.studentId,
          },
          select: {
            id: true,
            date: true,
            invoiceItems: {
              where: onAnInvoice,
              select: {
                invoiceId: true,
                invoice: { select: { invoiceNumber: true } },
              },
            },
          },
        })
      : [];
  if (lessons.length !== lessonIds.length) {
    throw new RouteError(
      400,
      "Some of these lessons aren't with this student. Remove them and try again.",
    );
  }
  for (const { invoiceItems } of lessons) {
    const isOnThisInvoice = invoiceItems.some(
      (item) => item.invoiceId === invoice.invoiceId,
    );
    if (invoiceItems.length > 0 && !isOnThisInvoice) {
      throw new RouteError(
        409,
        `One of these lessons is already on invoice ${invoiceItems[0].invoice.invoiceNumber}`,
      );
    }
  }

  const dates = new Map(lessons.map((lesson) => [lesson.id, lesson.date]));
  const rows = items.map(({ description, quantity, rate, lessonId, lessonDate }) => ({
    description,
    quantity,
    rate,
    amount: quantity * rate,
    lessonId: lessonId ?? null,
    lessonDate:
      (lessonId && dates.get(lessonId)) ||
      (lessonDate ? new Date(lessonDate) : null),
  }));
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  return { rows, subtotal: total, total };
}
