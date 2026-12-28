/**
 * Read-only check for upcoming weekly lessons saved incorrectly by the
 * scheduling bugs fixed in fix/scheduling-bugs. Changes nothing: every query
 * runs in a transaction that Postgres itself marks READ ONLY.
 *
 * Usage: npx tsx scripts/check-weekly-lessons.ts
 * Checks the database in DATABASE_URL and prints its host first.
 */

import { prisma } from '../lib/db';
import {
  getLocalDay,
  getLocalTime,
  getDayOfWeek,
  rangesOverlap,
  timeToMinutes,
} from '../lib/schedule-time';

async function loadUpcomingLessons() {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;

      const lessons = await tx.lesson.findMany({
        where: { status: 'SCHEDULED', date: { gte: new Date() } },
        select: {
          id: true,
          date: true,
          duration: true,
          isRecurring: true,
          teacherId: true,
          teacher: { select: { timezone: true, user: { select: { name: true } } } },
          student: { select: { user: { select: { name: true } } } },
          recurringSlot: true,
        },
        orderBy: [{ teacherId: 'asc' }, { date: 'asc' }],
      });

      const slotIds = lessons.flatMap((l) => l.recurringSlot?.id ?? []);
      const slotLessons = await tx.lesson.findMany({
        where: { recurringSlotId: { in: [...new Set(slotIds)] } },
        select: { recurringSlotId: true, date: true, createdAt: true },
        orderBy: { date: 'asc' },
      });

      return { lessons, slotLessons };
    },
    { timeout: 30_000 },
  );
}

type Data = Awaited<ReturnType<typeof loadUpcomingLessons>>;
type Lesson = Data['lessons'][number];

const describe = (lesson: Lesson) => {
  const { timezone } = lesson.teacher;
  return `${getLocalDay(lesson.date, timezone)} ${getLocalTime(lesson.date, timezone)} (${lesson.duration} min)  ${lesson.student.user.name}  [${lesson.id}]`;
};

function findProblems({ lessons, slotLessons }: Data) {
  const wrongTime: string[] = [];
  const duplicates: string[] = [];
  const tooEarly: string[] = [];
  const cancelledSlot: string[] = [];
  const overlaps: string[] = [];

  // The lessons saved together with the slot show when the series really starts
  const seriesStart = new Map<string, Date>();
  const byId = new Map(
    lessons.flatMap((l) => (l.recurringSlot ? [[l.recurringSlot.id, l.recurringSlot] as const] : [])),
  );
  for (const { recurringSlotId, date, createdAt } of slotLessons) {
    const slot = recurringSlotId ? byId.get(recurringSlotId) : undefined;
    if (!slot || seriesStart.has(slot.id)) continue;
    if (Math.abs(createdAt.getTime() - slot.bookedAt.getTime()) < 60_000) {
      seriesStart.set(slot.id, date);
    }
  }

  const bySlotDay = new Map<string, Lesson[]>();

  for (const lesson of lessons) {
    const slot = lesson.recurringSlot;
    if (!slot) continue;
    const { timezone } = lesson.teacher;
    const day = getLocalDay(lesson.date, timezone);
    const time = getLocalTime(lesson.date, timezone);

    const minutesOff = timeToMinutes(time) - timeToMinutes(slot.startTime);
    if (minutesOff !== 0 || getDayOfWeek(day) !== slot.dayOfWeek) {
      const cause =
        Math.abs(minutesOff) === 60 ? 'clock change or timezone setting' : 'timezone setting';
      wrongTime.push(`${describe(lesson)}  should be ${slot.startTime}; likely ${cause}`);
    }

    const start = seriesStart.get(slot.id);
    if (start && lesson.date < start) {
      tooEarly.push(`${describe(lesson)}  series starts ${getLocalDay(start, timezone)}`);
    }

    if (slot.status !== 'ACTIVE') {
      cancelledSlot.push(`${describe(lesson)}  weekly slot is ${slot.status}`);
    }

    const key = `${slot.id}|${day}`;
    bySlotDay.set(key, [...(bySlotDay.get(key) ?? []), lesson]);
  }

  for (const group of bySlotDay.values()) {
    if (group.length > 1) duplicates.push(group.map(describe).join('\n      + '));
  }

  // Lessons are sorted by teacher, then date
  lessons.forEach((lesson, i) => {
    for (const other of lessons.slice(i + 1)) {
      if (other.teacherId !== lesson.teacherId) break;
      if (other.date.getTime() >= lesson.date.getTime() + lesson.duration * 60_000) break;
      if ((lesson.isRecurring || other.isRecurring) && rangesOverlap(lesson, other)) {
        overlaps.push(`${lesson.teacher.user.name}: ${describe(lesson)}\n      + ${describe(other)}`);
      }
    }
  });

  return {
    'Wrong time for the weekly slot': wrongTime,
    'More than one lesson for the same slot and day': duplicates,
    'Before the weekly series starts': tooEarly,
    'Weekly slot is no longer active': cancelledSlot,
    'Overlaps another lesson': overlaps,
  };
}

async function main() {
  console.log(`Database: ${new URL(process.env.DATABASE_URL ?? '').host}`);
  const data = await loadUpcomingLessons();
  console.log(
    `Checked ${data.lessons.length} upcoming scheduled lessons, ${data.lessons.filter((l) => l.recurringSlot).length} from weekly slots. Times are in each teacher's timezone.`,
  );

  let total = 0;
  for (const [title, problems] of Object.entries(findProblems(data))) {
    total += problems.length;
    console.log(`\n${title}: ${problems.length}`);
    problems.forEach((problem) => console.log(`  - ${problem}`));
  }
  console.log(
    total === 0
      ? '\nNo problems found.'
      : '\nOne lesson can appear under more than one heading. Nothing was changed.',
  );
}

main()
  .catch((error) => {
    console.error('Check failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
