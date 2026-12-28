/**
 * @fileoverview Student deletion, transfers, stores and store billing, tested
 * against a real database because most of the rules live in transactions.
 *
 * Skipped unless TEST_DATABASE_URL points to a migrated, disposable database on
 * this machine: every test starts by deleting all users and stores.
 */

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import type { Session } from "next-auth";
import { addDays, format, subDays } from "date-fns";

const testUrl = vi.hoisted(() => {
  const url = process.env.TEST_DATABASE_URL;
  if (url && !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("TEST_DATABASE_URL must be local: these tests delete all users");
  }
  // Prisma needs a URL to load, even when the tests are skipped
  process.env.DATABASE_URL = url ?? "postgresql://unused@localhost:1/unused";
  return url;
});

const auth = vi.hoisted(() => ({ getServerSession: vi.fn() }));
vi.mock("next-auth", () => auth);
vi.mock("next-auth/next", () => auth); // some routes import it from here
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => unknown) => task(),
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue(null),
  withRateLimit: (handler: unknown) => handler,
  RATE_LIMITS: {},
}));
vi.mock("@/lib/blob-storage", () => ({
  getSignedDownloadUrl: vi.fn().mockResolvedValue("https://signed.example/file"),
  deleteFileFromBlob: vi.fn().mockResolvedValue(undefined),
}));
const outbox = vi.hoisted(() => [] as { to: string; subject: string; html: string }[]);
vi.mock("@/lib/email", async (original) => {
  const sendEmail = vi.fn(async (email: (typeof outbox)[number]) => {
    outbox.push(email);
    return true;
  });
  return {
    ...(await original<typeof import("@/lib/email")>()),
    sendEmail,
    sendEmailFast: sendEmail,
    sendBatchEmails: async (emails: typeof outbox) => {
      await Promise.all(emails.map(sendEmail));
    },
  };
});

import { deleteFileFromBlob } from "@/lib/blob-storage";
import { prisma } from "@/lib/db";
import { generateMonthlyRecurringInvoices } from "@/lib/invoice-automation";
import { holdStudentAssignment } from "@/lib/ownership";
import { generateRecurringLessons } from "@/lib/recurring-lessons";
import { bookLesson } from "@/lib/scheduler";
import { getInvoiceFromStore, getStoreOverview } from "@/lib/store-data";
import { getStoreOwnership } from "@/lib/store-access";
import { DELETE as adminDeleteStudent } from "@/app/api/admin/students/[id]/route";
import { DELETE as adminDeleteTeacher } from "@/app/api/admin/teachers/[id]/route";
import { POST as createStore } from "@/app/api/admin/stores/route";
import { PATCH as updateStore } from "@/app/api/admin/stores/[id]/route";
import { POST as logLesson } from "@/app/api/lessons/route";
import { POST as bookForStudent } from "@/app/api/lessons/book-for-student/route";
import { GET as getLesson, PUT as updateLesson } from "@/app/api/lessons/[id]/route";
import { GET as downloadAttachment } from "@/app/api/lessons/[id]/attachments/[attachmentId]/download/route";
import { PUT as updateSlot } from "@/app/api/slots/[id]/route";
import { PATCH as shareHistory } from "@/app/api/student-transfers/[id]/route";
import { POST as sendOffer } from "@/app/api/student-transfers/offers/route";
import { DELETE as withdrawOffer } from "@/app/api/student-transfers/offers/[id]/route";
import { POST as respondToOffer } from "@/app/api/student-transfers/offers/respond/route";
import { DELETE as deleteStudent, GET as getStudent } from "@/app/api/students/[id]/route";
import { GET as previewHandover } from "@/app/api/students/[id]/transfer-preview/route";
import { POST as shareWithStore } from "@/app/api/students/[id]/share-with-store/route";
import { POST as addStudent } from "@/app/api/students/invite/route";
import { POST as leaveStore } from "@/app/api/store-membership/leave/route";
import { POST as respondToInvitation } from "@/app/api/store-membership/respond/route";
import { POST as inviteTeacher } from "@/app/api/store/invitations/route";
import { DELETE as revokeInvitation } from "@/app/api/store/invitations/[id]/route";
import { POST as createInvoice } from "@/app/api/store/invoices/route";
import { PATCH as updateInvoice } from "@/app/api/store/invoices/[id]/route";
import { DELETE as storeDeleteStudent, PATCH as storeToggleStudent } from "@/app/api/store/students/[id]/route";
import { DELETE as finishDeparture, PATCH as startRemoval } from "@/app/api/store/teachers/[id]/route";
import { POST as storeTransfer } from "@/app/api/store/transfers/route";
import { POST as previewTransfer } from "@/app/api/store/transfers/preview/route";

let count = 0;
const nextWeek = () => addDays(new Date(), 7);

async function makeTeacher(name: string, isAdmin = false) {
  const user = await prisma.user.create({
    data: {
      name,
      email: `${name.toLowerCase()}${++count}@example.com`,
      password: "secret-hash",
      role: "TEACHER",
      teacherProfile: {
        create: {
          isAdmin,
          lessonSettings: { create: { price30Min: 3000, price60Min: 6000 } },
          availability: {
            create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
              dayOfWeek,
              startTime: "00:00",
              endTime: "23:30",
            })),
          },
        },
      },
    },
    include: { teacherProfile: true },
  });
  return { ...user, id: user.teacherProfile!.id, userId: user.id, user };
}
type Teacher = Awaited<ReturnType<typeof makeTeacher>>;

async function makeStudent(name: string, teacher: Teacher, storeId?: string) {
  const user = await prisma.user.create({
    data: {
      name,
      email: `${name.toLowerCase()}${++count}@example.com`,
      role: "STUDENT",
      studentProfile: { create: { teacherId: teacher.id, storeId } },
    },
    include: { studentProfile: true },
  });
  return { id: user.studentProfile!.id, userId: user.id, name, email: user.email };
}

/** A weekly slot with a subscription, a past lesson and an invoiced future one. */
async function giveSchedule(teacher: Teacher, studentId: string) {
  const slot = await prisma.recurringSlot.create({
    data: {
      teacherId: teacher.id,
      studentId,
      dayOfWeek: 1,
      startTime: "10:00",
      duration: 30,
      perLessonPrice: 3000,
      subscriptions: {
        create: { studentId, startMonth: "2026-01", monthlyRate: 12000 },
      },
    },
  });
  const base = { teacherId: teacher.id, studentId, duration: 30 };
  const past = await prisma.lesson.create({
    data: {
      ...base,
      date: subDays(new Date(), 7),
      status: "COMPLETED",
      notes: "private note",
      attachments: {
        create: {
          fileName: "f",
          originalName: "f",
          fileSize: 1,
          mimeType: "application/pdf",
          fileUrl: "f",
        },
      },
    },
    include: { attachments: true },
  });
  const future = await prisma.lesson.create({
    data: { ...base, date: nextWeek(), recurringSlotId: slot.id },
  });
  const invoice = await prisma.invoice.create({
    data: {
      teacherId: teacher.id,
      studentId,
      invoiceNumber: "INV-1",
      month: "2026-01",
      dueDate: nextWeek(),
      subtotal: 3000,
      total: 3000,
      items: {
        create: { description: "Lesson", rate: 3000, amount: 3000, lessonId: future.id },
      },
    },
  });
  return { slot, past, future, invoice };
}

async function makeStore(name = "Shop") {
  const owner = await makeTeacher("Owner");
  const store = await prisma.store.create({
    data: { name, memberships: { create: { teacherId: owner.id, role: "OWNER" } } },
  });
  return { store, owner };
}
async function makeMember(name: string, storeId: string) {
  const teacher = await makeTeacher(name);
  await prisma.storeMembership.create({ data: { storeId, teacherId: teacher.id } });
  return teacher;
}

const signIn = (teacher: Teacher) =>
  vi.mocked(getServerSession).mockResolvedValue({
    user: {
      id: teacher.userId,
      name: teacher.name,
      email: teacher.email,
      role: "TEACHER",
      teacherProfile: teacher.teacherProfile,
    },
    expires: "",
  } as Session);

type Handler = (request: NextRequest, context: never) => Promise<Response>;
async function call(handler: unknown, body?: unknown, params: object = {}) {
  const response = await (handler as Handler)(
    new NextRequest("http://localhost/api", {
      method: body === undefined ? "DELETE" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve(params) } as never,
  );
  return { status: response.status, body: await response.json() };
}
/** For handlers whose HTTP method matters */
async function put(handler: unknown, body: unknown, params: object) {
  const response = await (handler as Handler)(
    new NextRequest("http://localhost/api", { method: "PUT", body: JSON.stringify(body) }),
    { params: Promise.resolve(params) } as never,
  );
  return response.status;
}
const tokenFor = (email: string) =>
  outbox.findLast((mail) => mail.to === email)!.html.match(/token=([0-9a-f]+)/)![1];

async function offerAndAccept(
  from: Teacher,
  to: Teacher,
  studentId: string,
  sharesHistory = false,
) {
  signIn(from);
  expect((await call(sendOffer, { studentId, toEmail: to.email, sharesHistory })).status).toBe(200);
  signIn(to);
  return call(respondToOffer, { token: tokenFor(to.email), action: "accept" });
}
const teacherOf = async (id: string) =>
  (await prisma.studentProfile.findUniqueOrThrow({ where: { id } })).teacherId;

describe.skipIf(!testUrl)("admin levels", () => {
  beforeEach(async () => {
    outbox.length = 0;
    await prisma.storeInvoice.deleteMany();
    await prisma.monthlyBilling.deleteMany();
    await prisma.user.deleteMany();
    await prisma.store.deleteMany();
  });
  afterAll(() => prisma.$disconnect());

  describe("deleting people", () => {
    it("deletes a private student but keeps their invoices", async () => {
      const ana = await makeTeacher("Ana");
      const sam = await makeStudent("Sam", ana);
      const { invoice, slot } = await giveSchedule(ana, sam.id);
      const subscription = await prisma.slotSubscription.findFirstOrThrow({ where: { slotId: slot.id } });
      await prisma.monthlyBilling.create({
        data: {
          subscriptionId: subscription.id, studentId: sam.id, teacherId: ana.id,
          month: "2026-01", expectedLessons: 4, ratePerLesson: 3000, totalAmount: 12000,
        },
      });

      signIn(ana);
      expect((await call(deleteStudent, undefined, { id: sam.id })).status).toBe(200);

      expect(await prisma.user.findUnique({ where: { id: sam.userId } })).toBeNull();
      expect(await prisma.lesson.count()).toBe(0);
      expect(deleteFileFromBlob).toHaveBeenCalledWith("f");
      expect(await prisma.invoice.findUnique({ where: { id: invoice.id } })).toMatchObject({
        total: 3000, studentId: null, customFullName: "Sam", customEmail: sam.email,
      });
    });

    it("keeps invoices when the platform owner deletes a student", async () => {
      const admin = await makeTeacher("Admin", true);
      const sam = await makeStudent("Sam", admin);
      const { invoice } = await giveSchedule(admin, sam.id);
      signIn(admin);
      expect((await call(adminDeleteStudent, undefined, { id: sam.userId })).status).toBe(200);
      expect(await prisma.invoice.findUnique({ where: { id: invoice.id } })).toMatchObject({
        customFullName: "Sam",
      });
    });

    it("blocks other teachers' students and store students", async () => {
      const { store } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const kit = await makeStudent("Kit", ana, store.id);
      signIn(ben);
      expect((await call(deleteStudent, undefined, { id: sam.id })).status).toBe(404);
      signIn(ana);
      expect((await call(deleteStudent, undefined, { id: kit.id })).status).toBe(403);
      expect(await prisma.studentProfile.count()).toBe(2);
    });

    it("won't delete a teacher whose former students still have their records", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const { past, invoice } = await giveSchedule(ana, sam.id);
      await offerAndAccept(ana, ben, sam.id);
      vi.mocked(getServerSession).mockResolvedValue({ user: { id: "x", role: "ADMIN" }, expires: "" } as Session);
      expect((await call(adminDeleteTeacher, undefined, { id: ana.userId })).status).toBe(400);
      expect(await prisma.lesson.count({ where: { id: past.id } })).toBe(1);
      expect(await prisma.invoice.count({ where: { id: invoice.id } })).toBe(1);
    });

    it("won't delete a teacher with inactive students, or a store owner", async () => {
      const ana = await makeTeacher("Ana");
      const sam = await makeStudent("Sam", ana);
      await prisma.studentProfile.update({ where: { id: sam.id }, data: { isActive: false } });
      const { owner } = await makeStore();
      vi.mocked(getServerSession).mockResolvedValue({ user: { id: "x", role: "ADMIN" }, expires: "" } as Session);
      expect((await call(adminDeleteTeacher, undefined, { id: ana.userId })).status).toBe(400);
      expect((await call(adminDeleteTeacher, undefined, { id: owner.userId })).status).toBe(400);
      expect(await prisma.studentProfile.count()).toBe(1);
    });
  });

  describe("teacher handovers", () => {
    it("changes nothing until accepted, then moves the student and ends the schedule", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const { slot, past, future, invoice } = await giveSchedule(ana, sam.id);

      signIn(ana);
      await call(sendOffer, { studentId: sam.id, toEmail: ben.email.toUpperCase() });
      expect(await teacherOf(sam.id)).toBe(ana.id);
      expect((await prisma.recurringSlot.findUniqueOrThrow({ where: { id: slot.id } })).status).toBe("ACTIVE");

      signIn(ben);
      const token = tokenFor(ben.email);
      const accepted = await call(respondToOffer, { token, action: "accept" });
      expect(accepted.status).toBe(200);
      expect(await teacherOf(sam.id)).toBe(ben.id);
      expect((await prisma.recurringSlot.findUniqueOrThrow({ where: { id: slot.id } })).status).toBe("CANCELLED");
      expect((await prisma.slotSubscription.findFirstOrThrow()).status).toBe("CANCELLED");
      expect((await prisma.lesson.findUniqueOrThrow({ where: { id: future.id } })).status).toBe("CANCELLED");
      expect((await prisma.lesson.findUniqueOrThrow({ where: { id: past.id } })).status).toBe("COMPLETED");
      expect((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).teacherId).toBe(ana.id);
      expect(new Set(outbox.slice(1).map((mail) => mail.to))).toEqual(new Set([sam.email, ana.email, ben.email]));

      // The link works once
      expect((await call(respondToOffer, { token, action: "accept" })).status).toBe(410);
    });

    it("reports success when only the emails fail", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const lookup = vi.spyOn(prisma.studentProfile, "findMany").mockRejectedValueOnce(new Error("offline"));
      expect((await offerAndAccept(ana, ben, sam.id)).status).toBe(200);
      lookup.mockRestore();
      expect(await teacherOf(sam.id)).toBe(ben.id);
    });

    it("leaves nothing for lesson generation or invoicing to pick up", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      await giveSchedule(ana, sam.id);

      // Without a transfer, the slot does generate lessons
      expect(await generateRecurringLessons(ana.id, new Date(), addDays(new Date(), 28))).toBeGreaterThan(0);
      await offerAndAccept(ana, ben, sam.id);

      const before = await prisma.invoice.count();
      expect(await generateRecurringLessons(ana.id, new Date(), addDays(new Date(), 60))).toBe(0);
      await generateMonthlyRecurringInvoices(nextWeek());
      expect(await prisma.invoice.count()).toBe(before);
    });

    it("stops the previous teacher from restarting the schedule or booking", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const { slot, future } = await giveSchedule(ana, sam.id);
      await offerAndAccept(ana, ben, sam.id);
      const { version } = await prisma.lesson.findUniqueOrThrow({ where: { id: future.id } });

      signIn(ana);
      expect(await put(updateSlot, { status: "ACTIVE" }, { id: slot.id })).toBe(409);
      expect(await put(updateLesson, { status: "SCHEDULED", version }, { id: future.id })).toBe(409);
      const booking = await call(bookForStudent, {
        teacherId: ana.id, studentId: sam.id, date: nextWeek().toISOString(), duration: 30, type: "single",
      });
      expect(booking.status).toBeGreaterThanOrEqual(400);
      expect(await prisma.lesson.count({ where: { status: "SCHEDULED" } })).toBe(0);
    });

    describe("at the same moment as another change", () => {
      /** Leaves a transfer or booking waiting on a lock before continuing. */
      const pause = () => new Promise((resolve) => setTimeout(resolve, 300));

      async function setup() {
        const ana = await makeTeacher("Ana");
        const ben = await makeTeacher("Ben");
        const sam = await makeStudent("Sam", ana);
        signIn(ana);
        await call(sendOffer, { studentId: sam.id, toEmail: ben.email });
        const token = tokenFor(ben.email);
        signIn(ben);
        const accept = () => call(respondToOffer, { token, action: "accept" });
        const book = (type: "single" | "recurring") => {
          const date = nextWeek();
          date.setUTCHours(18, 0, 0, 0);
          return bookLesson({ teacherId: ana.id, studentId: sam.id, date, duration: 30, type });
        };
        const liveUnder = async (teacher: Teacher) =>
          (await prisma.recurringSlot.count({ where: { teacherId: teacher.id, status: "ACTIVE" } })) +
          (await prisma.lesson.count({ where: { teacherId: teacher.id, status: "SCHEDULED" } }));
        return { ana, ben, sam, accept, book, liveUnder };
      }

      it("rejects the transfer when a booking commits first, then allows a retry", async () => {
        const { ana, ben, sam, accept, liveUnder } = await setup();
        let accepting: ReturnType<typeof accept>;
        await prisma.$transaction(async (tx) => {
          expect(await holdStudentAssignment(tx, sam.id, ana.id)).toBe(true);
          accepting = accept(); // starts before the booking below is visible
          await pause();
          await tx.recurringSlot.create({
            data: { teacherId: ana.id, studentId: sam.id, dayOfWeek: 1, startTime: "10:00", duration: 30, perLessonPrice: 3000 },
          });
        });
        expect((await accepting!).status).toBe(409);
        expect(await teacherOf(sam.id)).toBe(ana.id);

        expect((await accept()).status).toBe(200);
        expect(await teacherOf(sam.id)).toBe(ben.id);
        expect(await liveUnder(ana)).toBe(0);
      });

      it.each(["single", "recurring"] as const)("rejects a %s booking when the transfer commits first", async (type) => {
        const { ana, ben, sam, book, liveUnder } = await setup();
        let booking: Promise<unknown>;
        await prisma.$transaction(async (tx) => {
          await tx.studentProfile.update({ where: { id: sam.id }, data: { teacherId: ben.id } });
          booking = book(type).catch((error: unknown) => error); // waits for the row
          await pause();
        });
        expect(await booking!).toMatchObject({ name: "BookingError", status: 409 });
        expect(await liveUnder(ana)).toBe(0);
      });

      it("never leaves a schedule behind, whichever finishes first", async () => {
        for (let round = 0; round < 15; round++) {
          const { ana, sam, accept, book, liveUnder } = await setup();
          await Promise.allSettled([accept(), book("recurring")]);
          const moved = (await teacherOf(sam.id)) !== ana.id;
          if (moved) expect(await liveUnder(ana)).toBe(0);
          else expect(await liveUnder(ana)).toBeGreaterThan(0);
        }
      });

      it("generates no weekly lessons for a student who is moving", async () => {
        const { ana, ben, sam } = await setup();
        const { slot } = await giveSchedule(ana, sam.id);
        let generating: Promise<number>;
        await prisma.$transaction(async (tx) => {
          await tx.studentProfile.update({ where: { id: sam.id }, data: { teacherId: ben.id } });
          generating = generateRecurringLessons(ana.id, new Date(), addDays(new Date(), 60));
          await pause();
          await tx.recurringSlot.update({ where: { id: slot.id }, data: { status: "CANCELLED" } });
        });
        expect(await generating!).toBe(0);
      });
    });

    it("answers the same for known and unknown emails", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const kit = await makeStudent("Kit", ana);
      signIn(ana);
      const known = await call(sendOffer, { studentId: sam.id, toEmail: ben.email });
      const unknown = await call(sendOffer, { studentId: kit.id, toEmail: "nobody@example.com" });
      expect(unknown).toEqual(known);
    });

    it("rejects other people's students, duplicate offers and the wrong recipient", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const cat = await makeTeacher("Cat");
      const sam = await makeStudent("Sam", ana);
      signIn(ben);
      expect((await call(sendOffer, { studentId: sam.id, toEmail: cat.email })).status).toBe(404);
      expect((await call(previewHandover, undefined, { id: sam.id })).status).toBe(404);
      signIn(ana);
      expect((await call(sendOffer, { studentId: sam.id, toEmail: ana.email })).status).toBe(400);
      expect((await call(sendOffer, { studentId: sam.id, toEmail: ben.email })).status).toBe(200);
      expect((await call(sendOffer, { studentId: sam.id, toEmail: cat.email })).status).toBe(409);
      signIn(cat);
      const wrong = await call(respondToOffer, { token: tokenFor(ben.email), action: "accept" });
      expect(wrong.status).toBe(403);
      expect(wrong.body.error).not.toContain(ben.email);
      expect(await teacherOf(sam.id)).toBe(ana.id);
    });

    it("goes by the recipient's current email, not the one in their session", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const email = "ben-new@example.com";
      await prisma.user.update({ where: { id: ben.userId }, data: { email } });
      signIn(ana);
      await call(sendOffer, { studentId: sam.id, toEmail: email });
      signIn(ben); // still signed in with the old email
      expect((await call(respondToOffer, { token: tokenFor(email), action: "accept" })).status).toBe(200);
      expect(await teacherOf(sam.id)).toBe(ben.id);
    });

    it("rejects withdrawn, declined and expired offers", async () => {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const offer = async () => {
        signIn(ana);
        await call(sendOffer, { studentId: sam.id, toEmail: ben.email });
        return tokenFor(ben.email);
      };
      const respond = async (token: string, action: string) => {
        signIn(ben);
        return (await call(respondToOffer, { token, action })).status;
      };

      const withdrawn = await offer();
      const { id } = await prisma.studentTransferOffer.findFirstOrThrow();
      signIn(ben);
      expect((await call(withdrawOffer, undefined, { id })).status).toBe(404);
      signIn(ana);
      expect((await call(withdrawOffer, undefined, { id })).status).toBe(200);
      expect(await respond(withdrawn, "accept")).toBe(410);

      const declined = await offer();
      expect(await respond(declined, "decline")).toBe(200);
      expect(await respond(declined, "accept")).toBe(410);

      const expired = await offer();
      await prisma.studentTransferOffer.updateMany({ data: { expires: subDays(new Date(), 1) } });
      expect(await respond(expired, "accept")).toBe(410);
      expect(await teacherOf(sam.id)).toBe(ana.id);
    });
  });

  describe("retrying a lesson that was already saved", () => {
    const log = (studentId: string, requestKey?: string, notes = "<p>Scales</p>") =>
      call(logLesson, {
        studentId,
        notes,
        date: new Date().toISOString(),
        requestKey,
      });

    it("updates the same lesson, keeping notes that weren't sent again", async () => {
      const teacher = await makeTeacher("Ann");
      const student = await makeStudent("Sam", teacher);
      signIn(teacher);
      const key = crypto.randomUUID();
      const first = await log(student.id, key);
      const second = await log(student.id, key, "<p>Arpeggios</p>");
      const third = await log(student.id, key, "");
      expect([first.status, second.status, third.status]).toEqual([201, 201, 201]);
      const lessons = await prisma.lesson.findMany();
      expect(lessons).toHaveLength(1);
      expect(lessons[0].notes).toContain("Arpeggios");
    });

    it("creates one lesson when attempts overlap", async () => {
      const teacher = await makeTeacher("Ann");
      const student = await makeStudent("Sam", teacher);
      signIn(teacher);
      const key = crypto.randomUUID();
      const results = await Promise.all([1, 2, 3, 4].map(() => log(student.id, key)));
      expect(results.map((result) => result.status)).toEqual([201, 201, 201, 201]);
      expect(await prisma.lesson.count()).toBe(1);
    });

    it("completes one booked lesson, not the next one too", async () => {
      const teacher = await makeTeacher("Ann");
      const student = await makeStudent("Sam", teacher);
      const booked = { teacherId: teacher.id, studentId: student.id, duration: 30 };
      await prisma.lesson.createMany({
        data: [
          { ...booked, date: new Date() },
          { ...booked, date: new Date(Date.now() + 60_000) },
        ],
      });
      signIn(teacher);
      const key = crypto.randomUUID();
      await log(student.id, key);
      await log(student.id, key);
      expect(await prisma.lesson.count({ where: { status: "COMPLETED" } })).toBe(1);
      expect(await prisma.lesson.count()).toBe(2);
    });

    it("refuses a different student, and keeps teachers' keys apart", async () => {
      const [ann, bob] = [await makeTeacher("Ann"), await makeTeacher("Bob")];
      const [sam, sue] = [await makeStudent("Sam", ann), await makeStudent("Sue", ann)];
      const tim = await makeStudent("Tim", bob);
      const key = crypto.randomUUID();
      signIn(ann);
      await log(sam.id, key);
      expect((await log(sue.id, key)).status).toBe(409);
      signIn(bob);
      expect((await log(tim.id, key)).status).toBe(201);
      expect(await prisma.lesson.count()).toBe(2);
    });

    it("still logs separate lessons without a key or with different ones", async () => {
      const teacher = await makeTeacher("Ann");
      const student = await makeStudent("Sam", teacher);
      signIn(teacher);
      await log(student.id);
      await log(student.id);
      await log(student.id, crypto.randomUUID());
      await log(student.id, crypto.randomUUID());
      expect(await prisma.lesson.count()).toBe(4);
    });
  });

  describe("shared lesson notes", () => {
    async function setup(sharesHistory: boolean) {
      const ana = await makeTeacher("Ana");
      const ben = await makeTeacher("Ben");
      const sam = await makeStudent("Sam", ana);
      const { past } = await giveSchedule(ana, sam.id);
      await offerAndAccept(ana, ben, sam.id, sharesHistory);
      const transfer = await prisma.studentTransfer.findFirstOrThrow();
      const canRead = async (teacher: Teacher) => {
        signIn(teacher);
        const lesson = await call(getLesson, undefined, { id: past.id });
        const file = await call(downloadAttachment, undefined, {
          id: past.id, attachmentId: past.attachments[0].id,
        });
        expect(file.status === 200).toBe(lesson.status === 200);
        return lesson.status === 200;
      };
      return { ana, ben, sam, past, transfer, canRead };
    }

    it("keeps notes, invoices and lesson counts private by default", async () => {
      const { ben, sam, canRead } = await setup(false);
      expect(await canRead(ben)).toBe(false);
      const { body } = await call(getStudent, undefined, { id: sam.id });
      expect(body.recentLessons).toEqual([]);
      expect(body.sharedLessons).toEqual([]);
      expect(body.invoices).toEqual([]);
      expect(body.paymentSummary).toEqual({ totalPaid: 0, totalOwed: 0 });
      expect(body.student._count.lessons).toBe(0);
    });

    it("lets the new teacher read shared notes but not change them", async () => {
      const { ben, sam, past, canRead } = await setup(true);
      expect(await canRead(ben)).toBe(true);
      const lesson = await call(getLesson, undefined, { id: past.id });
      expect(lesson.body.readOnly).toBe(true);
      expect(lesson.body.lesson).not.toHaveProperty("price");
      expect(JSON.stringify(lesson.body)).not.toContain("secret-hash");
      const { body } = await call(getStudent, undefined, { id: sam.id });
      expect(body.sharedLessons).toHaveLength(1);
      expect(body.invoices).toEqual([]);
      expect(await put(updateLesson, { notes: "changed", version: 1 }, { id: past.id })).toBe(404);
    });

    it("lists every shared lesson, without the previous teacher's account details", async () => {
      const { ana, ben, sam } = await setup(true);
      await prisma.teacherProfile.update({
        where: { id: ana.id },
        data: { paypalEmail: "ana-paypal@example.com", phoneNumber: "555-0100" },
      });
      await prisma.lesson.createMany({
        data: Array.from({ length: 7 }, (_, i) => ({
          teacherId: i < 1 ? ana.id : ben.id, studentId: sam.id, duration: 30, price: 4321,
          status: "COMPLETED" as const, date: subDays(new Date(), i < 1 ? 14 : i),
        })),
      });
      signIn(ben);
      const { body } = await call(getStudent, undefined, { id: sam.id });
      expect(body.recentLessons).toHaveLength(5);
      expect(body.sharedLessons).toHaveLength(2);
      expect(body.sharedLessons[0].teacher).toEqual({ user: { name: "Ana" } });
      expect(JSON.stringify(body)).not.toContain("ana-paypal");
      expect(JSON.stringify(body.sharedLessons)).not.toContain("4321");
    });

    it("lets only the previous teacher change sharing", async () => {
      const { ana, ben, transfer, canRead } = await setup(true);
      signIn(ben);
      expect((await call(shareHistory, { sharesHistory: true }, { id: transfer.id })).status).toBe(404);
      signIn(ana);
      expect((await call(shareHistory, { sharesHistory: false }, { id: transfer.id })).status).toBe(200);
      expect(await canRead(ben)).toBe(false);
      expect(await canRead(ana)).toBe(true);
    });

    it("ends access when the student moves again", async () => {
      const { ben, sam, canRead } = await setup(true);
      const cat = await makeTeacher("Cat");
      await offerAndAccept(ben, cat, sam.id, true);
      expect(await canRead(ben)).toBe(false);
      expect(await canRead(cat)).toBe(false);
    });
  });

  describe("platform owner", () => {
    it("creates stores without granting admin access", async () => {
      const admin = await makeTeacher("Admin", true);
      const ana = await makeTeacher("Ana");
      signIn(ana);
      expect((await call(createStore, { name: "Shop", ownerEmail: ana.email })).status).toBe(403);
      signIn(admin);
      expect((await call(createStore, { name: "Shop", ownerEmail: ana.email })).status).toBe(200);
      expect((await call(createStore, { name: "Two", ownerEmail: ana.email })).status).toBe(409);
      expect(await prisma.store.count()).toBe(1);
      expect(await prisma.teacherProfile.findUnique({ where: { id: ana.id } })).toMatchObject({ isAdmin: false });
      expect(await getStoreOwnership(ana.id)).toMatchObject({ name: "Shop" });
    });

    it("doesn't treat an underscore in the owner's email as a wildcard", async () => {
      const admin = await makeTeacher("Admin", true);
      const wrong = await makeTeacher("Wrong");
      const right = await makeTeacher("Right");
      await prisma.user.update({ where: { id: wrong.userId }, data: { email: "annaXlee@example.com" } });
      await prisma.user.update({ where: { id: right.userId }, data: { email: "Anna_Lee@example.com" } });
      signIn(admin);
      expect((await call(createStore, { name: "Shop", ownerEmail: "anna_lee@example.com" })).status).toBe(200);
      expect(await getStoreOwnership(wrong.id)).toBeNull();
      expect(await getStoreOwnership(right.id)).not.toBeNull();
    });

    it("changes owners and deactivates stores", async () => {
      const admin = await makeTeacher("Admin", true);
      const { store, owner } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const outsider = await makeTeacher("Out");
      signIn(owner);
      expect((await call(updateStore, { isActive: false }, { id: store.id })).status).toBe(403);
      signIn(admin);
      expect((await call(updateStore, { ownerTeacherId: outsider.id }, { id: store.id })).status).toBe(400);
      expect(await getStoreOwnership(owner.id)).not.toBeNull();
      expect((await call(updateStore, { ownerTeacherId: ana.id }, { id: store.id })).status).toBe(200);
      expect(await getStoreOwnership(owner.id)).toBeNull();
      expect(await getStoreOwnership(ana.id)).not.toBeNull();
      expect((await call(updateStore, { isActive: false }, { id: store.id })).status).toBe(200);
      expect(await getStoreOwnership(ana.id)).toBeNull();
    });
  });

  describe("store membership", () => {
    it("adds a teacher by invitation and keeps their students private", async () => {
      const { store, owner } = await makeStore();
      const ana = await makeTeacher("Ana");
      const sam = await makeStudent("Sam", ana);
      signIn(owner);
      await call(inviteTeacher, { email: ana.email });
      const first = tokenFor(ana.email);
      await call(inviteTeacher, { email: ana.email });
      const second = tokenFor(ana.email);

      signIn(await makeTeacher("Eve"));
      expect((await call(respondToInvitation, { token: second, action: "accept" })).status).toBe(403);
      signIn(ana);
      expect((await call(respondToInvitation, { token: first, action: "accept" })).status).toBe(410);
      expect((await call(respondToInvitation, { token: second, action: "accept" })).status).toBe(200);
      expect((await call(respondToInvitation, { token: second, action: "accept" })).status).toBe(410);

      const overview = await getStoreOverview(store.id);
      expect(overview.teachers).toHaveLength(2);
      expect(JSON.stringify(overview)).not.toContain(sam.name);
    });

    it("rejects expired and revoked invitations, and teachers already in a store", async () => {
      const { owner } = await makeStore();
      const other = await makeStore("Other");
      const ana = await makeMember("Ana", other.store.id);
      const ben = await makeTeacher("Ben");
      signIn(owner);
      await call(inviteTeacher, { email: ana.email });
      await call(inviteTeacher, { email: ben.email });
      signIn(ana);
      expect((await call(respondToInvitation, { token: tokenFor(ana.email), action: "accept" })).status).toBe(409);

      const invitation = await prisma.storeInvitation.findFirstOrThrow({ where: { email: ben.email } });
      signIn(other.owner);
      expect((await call(revokeInvitation, undefined, { id: invitation.id })).status).toBe(404);
      await prisma.storeInvitation.updateMany({ data: { expires: subDays(new Date(), 1) } });
      signIn(ben);
      expect((await call(respondToInvitation, { token: tokenFor(ben.email), action: "accept" })).status).toBe(410);
    });

    it("lets members add store or private students, and share private ones", async () => {
      const { store } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const solo = await makeTeacher("Solo");
      const add = (teacher: Teacher, name: string, isStoreStudent?: boolean) => {
        signIn(teacher);
        return call(addStudent, {
          name, email: `${name}@new.example`, password: "password123", teacherId: teacher.id, isStoreStudent,
        });
      };
      expect((await add(ana, "Kit", true)).status).toBe(201);
      expect((await add(ana, "Lee", false)).status).toBe(201);
      expect((await add(solo, "Max", true)).status).toBe(400);
      expect((await add(solo, "Moe")).status).toBe(201);
      expect((await getStoreOverview(store.id)).students.map((s) => s.name)).toEqual(["Kit"]);

      const lee = await prisma.studentProfile.findFirstOrThrow({ where: { user: { name: "Lee" } } });
      expect((await call(shareWithStore, {}, { id: lee.id })).status).toBe(400);
      signIn(ana);
      expect((await call(shareWithStore, {}, { id: lee.id })).status).toBe(200);
      expect((await getStoreOverview(store.id)).students).toHaveLength(2);
    });

    it("adds private students at the same moment without conflicts", async () => {
      const solo = await makeTeacher("Solo");
      signIn(solo);
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          call(addStudent, {
            name: "New", email: `new${i}@new.example`, password: "password123", teacherId: solo.id,
          }),
        ),
      );
      expect(results.map(({ status, body }) => body.error ?? status)).toEqual(Array(6).fill(201));
    });

    it("shows owners only the agreed fields", async () => {
      const { store, owner } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const kit = await makeStudent("Kit", ana, store.id);
      const { past } = await giveSchedule(ana, kit.id);
      const overview = await getStoreOverview(store.id);
      expect(Object.keys(overview.students[0]).sort()).toEqual([
        "completedLessons", "email", "id", "isActive", "name", "parentEmail", "phoneNumber", "teacherId",
      ]);
      expect(Object.keys(overview.teachers[0]).sort()).toEqual([
        "email", "isActive", "name", "phoneNumber", "role", "status", "studentCount", "teacherId",
      ]);
      signIn(owner);
      expect((await call(getLesson, undefined, { id: past.id })).status).toBe(404);
      expect((await call(getStudent, undefined, { id: kit.id })).status).toBe(403);
    });

    it("limits every store route to the owner, and to their own store", async () => {
      const { store } = await makeStore();
      const other = await makeStore("Other");
      const ana = await makeMember("Ana", store.id);
      const kit = await makeStudent("Kit", ana, store.id);
      const secret = await makeStudent("Secret", ana);
      const transfer = {
        students: [{ studentId: kit.id, fromTeacherId: ana.id }], toTeacherId: other.owner.id,
      };
      const invoice = { teacherId: ana.id, month: "2027-01", dueDate: "2027-01-31", items: [{ description: "Rent", amount: 100 }] };
      const attempts = (id: string) => [
        call(storeToggleStudent, { isActive: false }, { id }),
        call(storeDeleteStudent, undefined, { id }),
        call(startRemoval, {}, { id: ana.id }),
        call(finishDeparture, undefined, { id: ana.id }),
        call(createInvoice, invoice),
      ];

      signIn(ana);
      for (const { status } of await Promise.all([
        ...attempts(kit.id), call(inviteTeacher, { email: "a@b.co" }),
        call(storeTransfer, transfer), call(previewTransfer, transfer),
      ])) expect(status).toBe(403);

      signIn(other.owner);
      for (const { status } of await Promise.all(attempts(kit.id))) expect(status).toBe(404);
      expect((await call(storeTransfer, transfer)).status).toBe(409);
      expect((await call(previewTransfer, transfer)).body.data.invoicedLessons).toEqual([]);

      // A private student is out of reach even for the teacher's own store
      signIn(await prisma.storeMembership.findFirstOrThrow({
        where: { storeId: store.id, role: "OWNER" },
        include: { teacher: { include: { user: true } } },
      }).then(({ teacher }) => ({
        ...teacher.user, id: teacher.id, userId: teacher.userId, teacherProfile: teacher, user: teacher.user,
      }) as unknown as Teacher));
      expect((await call(storeDeleteStudent, undefined, { id: secret.id })).status).toBe(404);
      expect(await prisma.studentProfile.count()).toBe(2);
    });
  });

  describe("store transfers and departures", () => {
    it("moves every student or none", async () => {
      const { store, owner } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const ben = await makeMember("Ben", store.id);
      const kit = await makeStudent("Kit", ana, store.id);
      const lee = await makeStudent("Lee", ana, store.id);
      const secret = await makeStudent("Secret", ana);
      const { slot, future } = await giveSchedule(ana, kit.id);
      const move = (ids: string[], toTeacherId = ben.id) =>
        call(storeTransfer, {
          students: ids.map((studentId) => ({ studentId, fromTeacherId: ana.id })), toTeacherId,
        });

      signIn(owner);
      expect((await move([kit.id, secret.id])).status).toBe(409);
      expect(await teacherOf(kit.id)).toBe(ana.id);
      expect((await prisma.recurringSlot.findUniqueOrThrow({ where: { id: slot.id } })).status).toBe("ACTIVE");

      const preview = await call(previewTransfer, { students: [{ studentId: kit.id, fromTeacherId: ana.id }] });
      expect(preview.body.data.invoicedLessons).toEqual([{ studentName: "Kit", dates: [future.date.toISOString()] }]);

      expect((await move([kit.id, lee.id])).status).toBe(200);
      expect(await prisma.studentTransfer.count({ where: { sharesHistory: false } })).toBe(2);
      expect(outbox.filter((mail) => mail.to === ana.email)).toHaveLength(1);
      expect((await move([kit.id])).status).toBe(409); // already moved
    });

    it("rejects teachers who can't take students", async () => {
      const { store, owner } = await makeStore();
      const other = await makeStore("Other");
      const ana = await makeMember("Ana", store.id);
      const leaving = await makeMember("Leaving", store.id);
      const inactive = await makeMember("Inactive", store.id);
      await prisma.storeMembership.update({ where: { teacherId: leaving.id }, data: { status: "LEAVING" } });
      await prisma.teacherProfile.update({ where: { id: inactive.id }, data: { isActive: false } });
      const kit = await makeStudent("Kit", ana, store.id);
      signIn(owner);
      for (const toTeacherId of [other.owner.id, leaving.id, inactive.id]) {
        const result = await call(storeTransfer, {
          students: [{ studentId: kit.id, fromTeacherId: ana.id }], toTeacherId,
        });
        expect(result.status).toBe(400);
      }
    });

    it("keeps store students in the store when a teacher hands them over", async () => {
      const { store, owner } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const ben = await makeMember("Ben", store.id);
      const outsider = await makeTeacher("Out");
      const kit = await makeStudent("Kit", ana, store.id);
      signIn(ana);
      expect((await call(sendOffer, { studentId: kit.id, toEmail: outsider.email })).status).toBe(400);
      expect((await call(sendOffer, { studentId: kit.id, toEmail: ben.email })).status).toBe(200);
      const token = tokenFor(ben.email);

      await prisma.storeMembership.update({ where: { teacherId: ben.id }, data: { status: "LEAVING" } });
      signIn(ben);
      expect((await call(respondToOffer, { token, action: "accept" })).status).toBe(400);
      expect(await teacherOf(kit.id)).toBe(ana.id);

      await prisma.storeMembership.update({ where: { teacherId: ben.id }, data: { status: "ACTIVE" } });
      expect((await call(respondToOffer, { token, action: "accept" })).status).toBe(200);
      expect(outbox.some((mail) => mail.to === owner.email)).toBe(true);
    });

    it("finishes a departure only when no store students remain", async () => {
      const { store, owner } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      const kit = await makeStudent("Kit", ana, store.id);
      const secret = await makeStudent("Secret", ana);
      await prisma.studentProfile.update({ where: { id: kit.id }, data: { isActive: false } });

      signIn(owner);
      expect((await call(leaveStore, {})).status).toBe(400);
      expect((await call(finishDeparture, undefined, { id: ana.id })).status).toBe(404);
      signIn(ana);
      expect((await call(leaveStore, {})).status).toBe(200);

      signIn(owner);
      const blocked = await call(finishDeparture, undefined, { id: ana.id });
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toContain("Kit");
      expect(await prisma.storeMembership.count({ where: { teacherId: ana.id } })).toBe(1);

      await call(storeTransfer, {
        students: [{ studentId: kit.id, fromTeacherId: ana.id }], toTeacherId: owner.id,
      });
      expect((await call(finishDeparture, undefined, { id: ana.id })).status).toBe(200);
      expect(await prisma.storeMembership.count({ where: { teacherId: ana.id } })).toBe(0);
      expect(await teacherOf(secret.id)).toBe(ana.id);
    });
  });

  describe("store billing", () => {
    const month = format(new Date(), "yyyy-MM");
    const draft = (teacherId: string) => ({
      teacherId, month, dueDate: "2027-01-31",
      items: [{ description: "Rent", amount: 15000 }, { description: "Strings", amount: 2500 }],
    });

    it("totals and numbers invoices on the server, and emails the teacher", async () => {
      const { store, owner } = await makeStore();
      const ana = await makeMember("Ana", store.id);
      signIn(owner);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => call(createInvoice, { ...draft(ana.id), total: 1 })),
      );
      expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      const invoices = await prisma.storeInvoice.findMany();
      expect(new Set(invoices.map((i) => i.invoiceNumber)).size).toBe(5);
      expect(invoices.every((i) => i.total === 17500)).toBe(true);
      expect(outbox.filter((mail) => mail.to === ana.email)).toHaveLength(5);
      expect(await prisma.invoice.count()).toBe(0); // separate from earnings
      expect((await call(createInvoice, { ...draft(ana.id), items: [{ description: "x", amount: -5 }] })).status).toBe(400);
    });

    it("locks paid invoices and keeps them after the teacher leaves", async () => {
      const { store, owner } = await makeStore();
      const other = await makeStore("Other");
      const ana = await makeMember("Ana", store.id);
      const ben = await makeMember("Ben", store.id);
      signIn(owner);
      const { id } = (await call(createInvoice, draft(ana.id))).body.data;
      const { month: m, dueDate } = draft(ana.id);
      const edit = { action: "edit", month: m, dueDate, items: [{ description: "Rent", amount: 9900 }] };
      expect((await call(updateInvoice, edit, { id })).status).toBe(200);
      expect(await getInvoiceFromStore(id, ana.id)).toMatchObject({ total: 9900, items: [{ amount: 9900 }] });
      expect(await getInvoiceFromStore(id, ben.id)).toBeNull();

      await prisma.storeMembership.delete({ where: { teacherId: ana.id } });
      const pay = { action: "pay", paymentMethod: "Cash" };
      signIn(other.owner);
      expect((await call(updateInvoice, pay, { id })).status).toBe(404);
      signIn(owner);
      expect((await call(updateInvoice, pay, { id })).status).toBe(200);
      expect(await getInvoiceFromStore(id, ana.id)).toMatchObject({ status: "PAID" });
      expect((await call(updateInvoice, edit, { id })).status).toBe(409);
      expect((await call(updateInvoice, { action: "cancel" }, { id })).status).toBe(409);

      await prisma.user.delete({ where: { id: ana.userId } });
      expect(await prisma.storeInvoice.findUnique({ where: { id } })).toMatchObject({ teacherName: "Ana", total: 9900 });
    });
  });
});
