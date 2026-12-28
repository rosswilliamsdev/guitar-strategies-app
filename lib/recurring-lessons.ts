import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { SafePrismaClient } from "@/lib/prisma-omit";
import { schedulerLog } from "@/lib/logger";
import { holdStudentAssignment } from "@/lib/ownership";
import {
  addCalendarDays,
  getLocalDay,
  getWeeklyOccurrences,
  rangesOverlap,
} from "@/lib/schedule-time";

/** The shared client or a transaction. */
type ScheduleDb = Pick<
  SafePrismaClient,
  "teacherProfile" | "recurringSlot" | "lesson"
>;

/** Lessons in these states take up time on the teacher's schedule. */
export const OCCUPYING_STATUSES = ["SCHEDULED", "COMPLETED"] as const;

/**
 * Serializes schedule writes for one teacher until the transaction ends, so
 * two bookings (or a booking and lesson generation) can't both see a time as
 * free. NO KEY UPDATE doesn't block unrelated inserts that reference the row.
 */
export async function lockTeacherSchedule(
  tx: Pick<SafePrismaClient, "$queryRaw">,
  teacherId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "TeacherProfile" WHERE "id" = ${teacherId} FOR NO KEY UPDATE`;
}

/**
 * Active weekly slots with the calendar day each one starts. A series can be
 * booked to begin weeks from now, so its first lesson marks the start.
 * Slots of inactive students don't hold time.
 */
export async function getActiveSlotsWithStart(
  db: ScheduleDb,
  teacherId: string,
  timezone: string,
) {
  const slots = await db.recurringSlot.findMany({
    where: { teacherId, status: "ACTIVE", student: { isActive: true } },
    include: {
      lessons: { orderBy: { date: "asc" }, take: 1, select: { date: true } },
    },
    orderBy: { bookedAt: "asc" },
  });

  return slots.map(({ lessons, ...slot }) => ({
    ...slot,
    startDay: getLocalDay(lessons[0]?.date ?? slot.bookedAt, timezone),
  }));
}

/** Works out which weekly lessons are missing, without writing anything. */
async function findMissingLessons(
  db: ScheduleDb,
  teacherId: string,
  startDate: Date,
  endDate: Date,
): Promise<Prisma.LessonCreateManyInput[]> {
  const teacher = await db.teacherProfile.findUnique({
    where: { id: teacherId },
    select: { timezone: true },
  });
  if (!teacher) return [];
  const { timezone } = teacher;

  // Never create lessons in the past: they would show up as missed
  const now = new Date();
  const from = startDate > now ? startDate : now;
  if (from > endDate) return [];

  const slots = await getActiveSlotsWithStart(db, teacherId, timezone);
  if (slots.length === 0) return [];

  const fromDay = getLocalDay(from, timezone);
  const toDay = getLocalDay(endDate, timezone);

  // Cancelled lessons are included so a cancelled week isn't created again
  const existing = await db.lesson.findMany({
    where: {
      teacherId,
      date: {
        gte: new Date(`${addCalendarDays(fromDay, -1)}T00:00:00Z`),
        lte: new Date(`${addCalendarDays(toDay, 2)}T00:00:00Z`),
      },
    },
    select: {
      date: true,
      duration: true,
      status: true,
      studentId: true,
      recurringSlotId: true,
    },
  });

  const handledDays = new Set(
    existing.map((l) => `${l.recurringSlotId}|${getLocalDay(l.date, timezone)}`),
  );
  const occupied = existing.filter((l) =>
    OCCUPYING_STATUSES.some((status) => status === l.status),
  );
  const missing: Prisma.LessonCreateManyInput[] = [];

  for (const slot of slots) {
    const firstDay = slot.startDay > fromDay ? slot.startDay : fromDay;

    for (const { day, date } of getWeeklyOccurrences(
      slot,
      firstDay,
      toDay,
      timezone,
    )) {
      if (date < from || date > endDate) continue;
      // One lesson per slot per day, even if its time was stored differently
      if (handledDays.has(`${slot.id}|${day}`)) continue;
      if (
        existing.some(
          (l) =>
            l.studentId === slot.studentId &&
            l.date.getTime() === date.getTime(),
        )
      ) {
        continue;
      }

      const time = { date, duration: slot.duration };
      if (occupied.some((l) => rangesOverlap(l, time))) {
        schedulerLog.warn("Skipped a weekly lesson: time already booked", {
          teacherId,
          recurringSlotId: slot.id,
          date: date.toISOString(),
        });
        continue;
      }

      missing.push({
        teacherId,
        studentId: slot.studentId,
        date,
        duration: slot.duration,
        timezone,
        price: slot.perLessonPrice,
        status: "SCHEDULED",
        isRecurring: true,
        recurringSlotId: slot.id,
      });
      occupied.push({
        ...time,
        status: "SCHEDULED",
        studentId: slot.studentId,
        recurringSlotId: slot.id,
      });
    }
  }

  return missing;
}

/**
 * Generates lessons from active recurring slots for a given date range
 * This ensures that recurring lessons appear on the schedule even if they haven't been created yet
 */
export async function generateRecurringLessons(
  teacherId: string,
  startDate: Date,
  endDate: Date,
): Promise<number> {
  // This runs on every schedule view, so only take the lock when needed
  const missing = await findMissingLessons(
    prisma,
    teacherId,
    startDate,
    endDate,
  );
  if (missing.length === 0) return 0;

  return prisma.$transaction(async (tx) => {
    await lockTeacherSchedule(tx, teacherId);

    // Skip students who are moving to another teacher. Sorted, like transfers,
    // so the two can't deadlock.
    const held = new Set<string>();
    for (const id of [...new Set(missing.map((l) => l.studentId))].sort()) {
      if (await holdStudentAssignment(tx, id, teacherId)) held.add(id);
    }

    const data = (
      await findMissingLessons(tx, teacherId, startDate, endDate)
    ).filter((lesson) => held.has(lesson.studentId));
    if (data.length === 0) return 0;
    const { count } = await tx.lesson.createMany({ data });
    return count;
  });
}

/**
 * Gets all lessons for a teacher including auto-generated recurring lessons
 */
export async function getLessonsWithRecurring(
  teacherId: string,
  startDate: Date,
  endDate: Date,
) {
  // First, generate any missing recurring lessons
  await generateRecurringLessons(teacherId, startDate, endDate);

  // Then fetch all lessons for the date range (excluding cancelled lessons)
  const lessons = await prisma.lesson.findMany({
    where: {
      teacherId,
      date: {
        gte: startDate,
        lte: endDate,
      },
      status: {
        in: [...OCCUPYING_STATUSES],
      },
    },
    include: {
      student: {
        include: {
          user: true,
        },
      },
    },
    orderBy: {
      date: "asc",
    },
  });

  return lessons;
}
