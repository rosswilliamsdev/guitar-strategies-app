/**
 * @fileoverview Moving students between teachers. Handovers between teachers and
 * transfers by a store owner both end in transferStudents().
 */

import { Prisma } from "@prisma/client";
import { format } from "date-fns";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";

type Db = Prisma.TransactionClient;

/** Conflicting transfers and departures fail instead of interleaving. */
export const SERIALIZABLE = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};

export interface TransferInput {
  students: { studentId: string; fromTeacherId: string }[];
  toTeacherId: string;
  /** The students' store, or null for private students */
  storeId: string | null;
  transferredByUserId: string;
  sharesHistory?: boolean;
}

/**
 * Moves students and ends their schedule with the previous teacher. Call it in a
 * SERIALIZABLE transaction: an error for one student undoes all of them.
 */
export async function transferStudents(tx: Db, input: TransferInput) {
  const { toTeacherId, storeId } = input;

  const toTeacher = await tx.teacherProfile.findUnique({
    where: { id: toTeacherId },
    select: { isActive: true, storeMembership: true },
  });
  const membership = toTeacher?.storeMembership;
  const canReceive =
    toTeacher?.isActive &&
    (storeId === null ||
      (membership?.storeId === storeId && membership.status === "ACTIVE"));
  if (!canReceive) {
    throw new RouteError(400, "This teacher can't receive these students");
  }

  const now = new Date();
  // Sorted so that overlapping transfers and lesson generation can't deadlock
  const students = [...input.students].sort((a, b) =>
    a.studentId < b.studentId ? -1 : 1,
  );
  for (const { studentId, fromTeacherId } of students) {
    if (fromTeacherId === toTeacherId) {
      throw new RouteError(400, "The student already has this teacher");
    }

    const moved = await tx.studentProfile.updateMany({
      where: { id: studentId, teacherId: fromTeacherId, storeId },
      data: { teacherId: toTeacherId },
    });
    if (moved.count !== 1) {
      throw new RouteError(
        409,
        "A student has moved since this page loaded. Refresh and try again.",
      );
    }

    // Lesson generation and invoicing run from active slots, so they must end here
    await tx.recurringSlot.updateMany({
      where: {
        studentId,
        teacherId: fromTeacherId,
        status: { in: ["ACTIVE", "SUSPENDED"] },
      },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    await tx.slotSubscription.updateMany({
      where: {
        studentId,
        slot: { teacherId: fromTeacherId },
        status: { in: ["ACTIVE", "PAUSED"] },
      },
      data: { status: "CANCELLED", endMonth: format(now, "yyyy-MM") },
    });
    await tx.lesson.updateMany({
      where: futureLessons(studentId, fromTeacherId, now),
      data: { status: "CANCELLED", version: { increment: 1 } },
    });
    await tx.studentInvitation.deleteMany({ where: { studentId } });
    await tx.studentTransferOffer.deleteMany({ where: { studentId } });
    await tx.studentTransfer.create({
      data: {
        studentId,
        fromTeacherId,
        toTeacherId,
        transferredByUserId: input.transferredByUserId,
        sharesHistory: input.sharesHistory ?? false,
      },
    });
  }
}

const futureLessons = (studentId: string, teacherId: string, now: Date) =>
  ({
    studentId,
    teacherId,
    status: "SCHEDULED",
    date: { gte: now },
  }) satisfies Prisma.LessonWhereInput;

/** Future lessons a transfer would cancel that the student was already billed for. */
export async function getInvoicedFutureLessons(
  studentId: string,
  teacherId: string,
): Promise<Date[]> {
  const lessons = await prisma.lesson.findMany({
    where: {
      ...futureLessons(studentId, teacherId, new Date()),
      invoiceItems: { some: { invoice: { status: { not: "CANCELLED" } } } },
    },
    select: { date: true },
    orderBy: { date: "asc" },
  });
  return lessons.map((lesson) => lesson.date);
}

/**
 * The transfer that lets this teacher read a student's earlier lessons, or null.
 * Only the student's latest transfer counts, so access ends when they move again.
 */
export async function getSharedHistory(studentId: string, teacherId: string) {
  const transfer = await prisma.studentTransfer.findFirst({
    where: { studentId, student: { teacherId } },
    orderBy: { createdAt: "desc" },
  });
  return transfer?.sharesHistory && transfer.toTeacherId === teacherId
    ? { fromTeacherId: transfer.fromTeacherId, until: transfer.createdAt }
    : null;
}

/** Everyone who should hear about a transfer. */
export function getTransferContacts(studentIds: string[]) {
  const teacher = { select: { user: { select: { name: true, email: true } } } };
  return prisma.studentProfile.findMany({
    where: { id: { in: studentIds } },
    select: {
      user: { select: { name: true, email: true } },
      transfers: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { fromTeacher: teacher, toTeacher: teacher },
      },
    },
  });
}
