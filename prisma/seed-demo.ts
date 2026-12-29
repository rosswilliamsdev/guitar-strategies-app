// ========================================
// FILE: prisma/seed-demo.ts (Demo Data for Design Work)
// ========================================
/**
 * Fills a local database with a realistic teaching studio, on top of the users
 * that `npm run seed` creates. Every person here is invented.
 *
 * Safe to run again: each run deletes the demo records and creates them with
 * new dates. Demo records have an ID starting with "cdemo", so anything added
 * by hand is kept, except what belongs to a demo student.
 *
 * Only runs against a database on this computer.
 */
import type { InvoiceStatus, LessonStatus, Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import { log } from "@/lib/logger";
import { assertLocalDatabase } from "@/scripts/local-database";
import {
  addCalendarDays,
  getDayOfWeek,
  getLocalDay,
  toInstant,
} from "@/lib/schedule-time";
import {
  CHECKLISTS,
  CURRICULUMS,
  GOALS,
  LIBRARY,
  LONG_NOTES,
  NOTES,
  RECOMMENDATIONS,
  SARAH_SLOT,
  STUDENTS,
} from "./demo-content";

const DEMO = "cdemo";
const PASSWORD = "Admin123!";
const WEEKS_BACK = 10;
/** As far ahead as the schedule page creates weekly lessons */
const WEEKS_AHEAD = 12;
const PRICES: Record<number, number> = { 30: 3500, 60: 6500 };

const pad = (value: number) => String(value).padStart(2, "0");
const id = (kind: string, ...parts: number[]) =>
  `${DEMO}${kind}${parts.map(pad).join("x")}`;
const isDemo = { startsWith: DEMO };

async function main() {
  // Before anything can open a connection
  assertLocalDatabase();
  const { prisma } = await import("@/lib/db");

  try {
    await seed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

async function seed(prisma: (typeof import("@/lib/db"))["prisma"]) {
  const { ensureFolders } = await import("@/lib/library-folders");
  const { holdStudentAssignment } = await import("@/lib/ownership");
  const { lockTeacherSchedule } = await import("@/lib/recurring-lessons");

  const teacher = await prisma.teacherProfile.findFirst({
    where: { user: { email: "teacher@guitarstrategies.com" } },
    omit: { lastInvoiceNumber: false, lastInvoiceYear: false },
  });
  const sarah = await prisma.studentProfile.findFirst({
    where: { user: { email: "student@guitarstrategies.com" } },
  });
  if (!teacher || !sarah || sarah.teacherId !== teacher.id) {
    throw new Error("Run `npm run seed` first: the test users are missing.");
  }

  const { timezone } = teacher;
  const now = new Date();
  const today = getLocalDay(now, timezone);
  const password = await bcrypt.hash(PASSWORD, 12);

  // ---------- Remove the last run ----------
  // Invoices go first, because their items point at lessons
  const lessonsToRemove = {
    OR: [
      { id: isDemo },
      { studentId: isDemo },
      { recurringSlotId: isDemo },
    ],
  };
  await prisma.$transaction([
    prisma.invoice.deleteMany({
      where: { OR: [{ id: isDemo }, { studentId: isDemo }] },
    }),
    prisma.lesson.deleteMany({ where: lessonsToRemove }),
    prisma.recurringSlot.deleteMany({ where: { id: isDemo } }),
    prisma.libraryItem.deleteMany({ where: { id: isDemo } }),
    prisma.recommendation.deleteMany({ where: { id: isDemo } }),
    prisma.curriculum.deleteMany({ where: { id: isDemo } }),
    prisma.studentChecklist.deleteMany({ where: { id: isDemo } }),
    prisma.teacherAvailability.deleteMany({ where: { id: isDemo } }),
    prisma.user.deleteMany({ where: { id: isDemo } }),
  ]);

  // ---------- Teacher settings ----------
  await prisma.teacherProfile.update({
    where: { id: teacher.id },
    data: {
      phoneNumber: teacher.phoneNumber ?? "+1-555-0142",
      venmoHandle: teacher.venmoHandle ?? "john-smith-guitar",
      paypalEmail: teacher.paypalEmail ?? "payments@example.com",
      zelleEmail: teacher.zelleEmail ?? "payments@example.com",
    },
  });
  await prisma.teacherLessonSettings.upsert({
    where: { teacherId: teacher.id },
    update: {},
    create: {
      teacherId: teacher.id,
      price30Min: PRICES[30],
      price60Min: PRICES[60],
    },
  });
  // Every day but one, so the schedule also has a day off
  await prisma.teacherAvailability.createMany({
    data: [0, 1, 2, 3, 4, 5].flatMap((offset) =>
      [
        ["09:00", "12:00"],
        ["15:00", "20:00"],
      ].map(([startTime, endTime], i) => ({
        id: id("avail", offset, i),
        teacherId: teacher.id,
        dayOfWeek: getDayOfWeek(addCalendarDays(today, offset)),
        startTime,
        endTime,
      })),
    ),
    skipDuplicates: true,
  });

  // ---------- Students ----------
  for (const [i, student] of STUDENTS.entries()) {
    await prisma.user.create({
      data: {
        id: id("user", i + 1),
        email: student.email,
        password,
        name: student.name,
        role: "STUDENT",
        studentProfile: {
          create: {
            id: id("student", i + 1),
            teacherId: teacher.id,
            instrument: student.instrument ?? "guitar",
            goals: GOALS[i % GOALS.length],
            phoneNumber: `+1-555-01${pad(i + 50)}`,
            parentEmail: student.parentEmail,
            joinedAt: toInstant(
              addCalendarDays(today, -7 * (WEEKS_BACK + 2 + i * 5)),
              "12:00",
              timezone,
            ),
          },
        },
      },
    });
  }

  // ---------- Weekly times and lessons ----------
  const roster = [
    { id: sarah.id, ...SARAH_SLOT },
    ...STUDENTS.map((student, i) => ({ id: id("student", i + 1), ...student })),
  ];
  const lessons: Prisma.LessonCreateManyInput[] = [];
  const slots: Prisma.RecurringSlotCreateManyInput[] = [];

  for (const [s, student] of roster.entries()) {
    const firstDay = addCalendarDays(today, student.day);
    const price = PRICES[student.duration];
    slots.push({
      id: id("slot", s),
      teacherId: teacher.id,
      studentId: student.id,
      dayOfWeek: getDayOfWeek(firstDay),
      startTime: student.time,
      duration: student.duration,
      perLessonPrice: price,
      bookedAt: toInstant(
        addCalendarDays(firstDay, -7 * WEEKS_BACK - 3),
        "12:00",
        timezone,
      ),
    });

    for (let week = -WEEKS_BACK; week < WEEKS_AHEAD; week++) {
      const day = addCalendarDays(firstDay, week * 7);
      const date = toInstant(day, student.time, timezone);
      const ended = date.getTime() + student.duration * 60_000 < now.getTime();

      let status: LessonStatus = "SCHEDULED";
      if (week === -1) {
        // Everyone has a recent lesson to look back at
        status = "COMPLETED";
      } else if (week < 0) {
        const roll = (s * 5 + week + WEEKS_BACK) % 17;
        status =
          roll === 3
            ? "CANCELLED"
            : roll === 9
              ? "MISSED"
              : roll === 14
                ? "NO_SHOW"
                : "COMPLETED";
      } else if (ended && student.loggedToday) {
        status = "COMPLETED";
      }

      const completed = status === "COMPLETED";
      const n = s * 3 + week + WEEKS_BACK;
      lessons.push({
        id: id("lesson", s, week + WEEKS_BACK),
        teacherId: teacher.id,
        studentId: student.id,
        date,
        duration: student.duration,
        timezone,
        price,
        status,
        isRecurring: true,
        recurringSlotId: id("slot", s),
        // Some lessons have no notes, and a few recent ones are long
        notes: !completed
          ? null
          : week === -1 && s % 4 === 0
            ? LONG_NOTES
            : n % 9 === 8
              ? null
              : NOTES[n % NOTES.length],
        homework:
          completed && n % 2 === 0
            ? "Fifteen minutes a day: slow metronome work first, then the song."
            : null,
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    await lockTeacherSchedule(tx, teacher.id);
    for (const studentId of roster.map((s) => s.id).sort()) {
      if (!(await holdStudentAssignment(tx, studentId, teacher.id))) {
        throw new Error("A demo student no longer belongs to the teacher.");
      }
    }
    await tx.recurringSlot.createMany({ data: slots });
    await tx.lesson.createMany({ data: lessons });
  });

  // ---------- Links, files and practice items on Sarah's last lesson ----------
  const lastLesson = id("lesson", 0, WEEKS_BACK - 1);
  await prisma.lessonLink.createMany({
    data: [
      {
        id: id("link", 1),
        lessonId: lastLesson,
        title: "Play-along video at three tempos",
        url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        linkType: "YOUTUBE",
      },
      {
        id: id("link", 2),
        lessonId: lastLesson,
        title: "Online metronome",
        url: "https://example.com/tools/metronome?bpm=72&subdivision=triplets",
        description: "Start at 72 and only move up after three clean passes.",
      },
    ],
  });
  await prisma.lessonAttachment.createMany({
    data: [
      ["Travis picking pattern - bars 1 to 16.pdf", "application/pdf", 482_113],
      ["Slow practice recording.mp3", "audio/mpeg", 3_902_771],
    ].map(([originalName, mimeType, fileSize], i) => ({
      id: id("attachment", i + 1),
      lessonId: lastLesson,
      fileName: `demo/${i + 1}`,
      originalName: String(originalName),
      mimeType: String(mimeType),
      fileSize: Number(fileSize),
      fileUrl: `https://example.com/demo/${i + 1}`,
    })),
  });

  // ---------- Checklists ----------
  for (const [c, curriculum] of CURRICULUMS.entries()) {
    const items = curriculum.sections.flatMap((section, x) =>
      section.items.map((_, y) => id("item", c, x, y)),
    );
    await prisma.curriculum.create({
      data: {
        id: id("curriculum", c),
        teacherId: teacher.id,
        title: curriculum.title,
        description: curriculum.description,
        isPublished: true,
        sections: {
          create: curriculum.sections.map((section, x) => ({
            id: id("section", c, x),
            title: section.title,
            category: section.category,
            sortOrder: x,
            items: {
              create: section.items.map((title, y) => ({
                id: id("item", c, x, y),
                title,
                sortOrder: y,
              })),
            },
          })),
        },
      },
    });

    const done = Math.round(items.length * curriculum.sarahsProgress);
    if (done === 0) continue;
    await prisma.studentCurriculumProgress.create({
      data: {
        id: id("progress", c),
        studentId: sarah.id,
        curriculumId: id("curriculum", c),
        totalItems: items.length,
        completedItems: done,
        progressPercent: Math.round((done / items.length) * 100),
        completedAt: done === items.length ? now : null,
        itemProgress: {
          create: items.slice(0, done).map((itemId, i) => ({
            id: id("itemprogress", c, i),
            itemId,
            status: "COMPLETED" as const,
            completedAt: now,
          })),
        },
      },
    });
  }

  for (const [c, checklist] of CHECKLISTS.entries()) {
    await prisma.studentChecklist.create({
      data: {
        id: id("checklist", c),
        studentId: sarah.id,
        title: checklist.title,
        createdBy: checklist.byTeacher ? teacher.userId : sarah.userId,
        createdByRole: checklist.byTeacher ? "TEACHER" : "STUDENT",
        items: {
          create: checklist.items.map((title, i) => ({
            id: id("checkitem", c, i),
            title,
            sortOrder: i,
            isCompleted: i < checklist.done,
            completedAt: i < checklist.done ? now : null,
          })),
        },
      },
    });
  }
  await prisma.lesson.update({
    where: { id: lastLesson },
    data: {
      checklistItems: JSON.stringify([
        id("checkitem", 0, 0),
        id("checkitem", 0, 1),
      ]),
    },
  });

  // ---------- Library ----------
  // Folders are found by path, so a second run reuses them
  const folderIds = await ensureFolders(teacher.id, {
    paths: LIBRARY.map(({ folder }) => folder).filter((f) => f.length > 0),
  });
  let folderIndex = 0;
  let fileIndex = 0;
  for (const { folder, files } of LIBRARY) {
    const folderId = folder.length > 0 ? folderIds[folderIndex++] : null;
    await prisma.libraryItem.createMany({
      data: files.map((file) => {
        const n = ++fileIndex;
        return {
          id: id("file", n),
          teacherId: teacher.id,
          folderId,
          title: file.title,
          description: file.description,
          category: file.category,
          instrument: file.instrument,
          fileName: `${file.title}.${file.type ?? "pdf"}`,
          fileSize: 60_000 + ((n * 387_421) % 4_800_000),
          fileUrl: `https://example.com/demo/library/${n}`,
        };
      }),
    });
  }

  await prisma.recommendation.createMany({
    data: RECOMMENDATIONS.map((recommendation, n) => ({
      id: id("recommendation", n),
      teacherId: teacher.id,
      ...recommendation,
    })),
  });

  await seedInvoices(prisma, { teacher, roster, lessons, today, now });
  await seedEmptyAccounts(prisma, password);

  const count = { where: { id: isDemo } };
  log.info("Demo data ready", {
    today,
    students: await prisma.studentProfile.count(count),
    lessons: await prisma.lesson.count(count),
    lessonsToday: lessons.filter(
      ({ date }) => getLocalDay(new Date(date), timezone) === today,
    ).length,
    invoices: await prisma.invoice.count(count),
    checklists: await prisma.curriculum.count(count),
    personalChecklists: await prisma.studentChecklist.count(count),
    libraryFolders: await prisma.libraryFolder.count({
      where: { teacherId: teacher.id },
    }),
    recommendations: await prisma.recommendation.count(count),
    libraryFiles: await prisma.libraryItem.count(count),
    users: await prisma.user.count(),
  });
}

async function seedInvoices(
  prisma: (typeof import("@/lib/db"))["prisma"],
  {
    teacher,
    roster,
    lessons,
    today,
    now,
  }: {
    teacher: {
      id: string;
      timezone: string;
      lastInvoiceNumber: number;
      lastInvoiceYear: number;
    };
    roster: { id: string }[];
    lessons: Prisma.LessonCreateManyInput[];
    today: string;
    now: Date;
  },
) {
  /** Student (null for someone without an account), status, months ago */
  const plan: [number | null, InvoiceStatus, number][] = [
    [4, "PENDING", 0],
    [0, "PENDING", 0],
    [1, "SENT", 0],
    [10, "SENT", 0],
    [3, "VIEWED", 0],
    [null, "SENT", 0],
    [2, "OVERDUE", 1],
    [7, "OVERDUE", 1],
    [0, "PAID", 1],
    [1, "PAID", 1],
    [4, "PAID", 1],
    [5, "CANCELLED", 1],
    [6, "PAID", 2],
    [0, "PAID", 2],
  ];
  const year = Number(today.slice(0, 4));
  const monthsAgo = (count: number) => {
    const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    first.setUTCMonth(first.getUTCMonth() - count);
    return first.toISOString().slice(0, 7);
  };

  // Skip the numbers of invoices that were created by hand
  const taken = new Set(
    (
      await prisma.invoice.findMany({
        where: { teacherId: teacher.id },
        select: { invoiceNumber: true },
      })
    ).map(({ invoiceNumber }) => invoiceNumber),
  );
  let number = 0;
  const nextNumber = () => {
    let text: string;
    do text = `INV-${year}-${String(++number).padStart(3, "0")}`;
    while (taken.has(text));
    return text;
  };

  // Oldest first, so the numbers go up with the dates
  for (const [i, [student, status, ago]] of [...plan].reverse().entries()) {
    const month = monthsAgo(ago);
    const studentId = student === null ? null : roster[student].id;
    const billed = lessons.filter(
      (lesson) =>
        lesson.studentId === studentId &&
        lesson.status === "COMPLETED" &&
        getLocalDay(new Date(lesson.date), teacher.timezone).startsWith(month),
    );
    const items: Prisma.InvoiceItemCreateWithoutInvoiceInput[] =
      billed.length > 0
        ? billed.map((lesson) => ({
            description: `Guitar Lesson (${lesson.duration} min)`,
            rate: lesson.price ?? 0,
            amount: lesson.price ?? 0,
            lessonDate: lesson.date,
            lesson: { connect: { id: lesson.id } },
          }))
        : [
            {
              description:
                "Two-hour songwriting workshop for four players, including printed chord charts",
              quantity: 2,
              rate: 9000,
              amount: 18000,
              lessonDate: toInstant(`${month}-01`, "12:00", teacher.timezone),
            },
          ];
    const total = items.reduce((sum, item) => sum + item.amount, 0);
    const createdAt = new Date(
      now.getTime() - (ago * 30 + 1) * 86_400_000 + i * 60_000,
    );
    const paid = status === "PAID";

    await prisma.invoice.create({
      data: {
        id: id("invoice", i + 1),
        teacherId: teacher.id,
        studentId,
        customFullName:
          studentId === null ? "Riverbend Community Arts Collective" : null,
        customEmail: studentId === null ? "bookings@example.com" : null,
        invoiceNumber: nextNumber(),
        month,
        createdAt,
        dueDate: new Date(createdAt.getTime() + 14 * 86_400_000),
        status,
        subtotal: total,
        total,
        paidAt: paid ? new Date(createdAt.getTime() + 5 * 86_400_000) : null,
        paymentMethod: paid ? ["Venmo", "Zelle", "PayPal"][i % 3] : null,
        items: { create: items },
      },
    });
  }

  // So the next invoice made in the app doesn't reuse a demo number
  await prisma.teacherProfile.update({
    where: { id: teacher.id },
    data: {
      lastInvoiceYear: Math.max(teacher.lastInvoiceYear, year),
      lastInvoiceNumber:
        teacher.lastInvoiceYear > year
          ? teacher.lastInvoiceNumber
          : teacher.lastInvoiceYear === year
            ? Math.max(teacher.lastInvoiceNumber, number)
            : number,
    },
  });
}

/**
 * A teacher with no students, and a student with no lessons, for empty states.
 * The student needs a teacher of their own, or the first one would have a student.
 */
async function seedEmptyAccounts(
  prisma: (typeof import("@/lib/db"))["prisma"],
  password: string,
) {
  for (const [n, name, email] of [
    [91, "Dana Whitlock", "demo.new.teacher@example.com"],
    [92, "Ravi Castellan", "demo.other.teacher@example.com"],
  ] as const) {
    await prisma.user.create({
      data: {
        id: id("user", n),
        email,
        password,
        name,
        role: "TEACHER",
        teacherProfile: { create: { id: id("teacher", n) } },
      },
    });
  }
  await prisma.user.create({
    data: {
      id: id("user", 93),
      email: "demo.new.student@example.com",
      password,
      name: "Iris Calloway",
      role: "STUDENT",
      studentProfile: {
        create: { id: id("student", 93), teacherId: id("teacher", 92) },
      },
    },
  });
}

main().catch((error: unknown) => {
  log.error("Demo seed failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
});
