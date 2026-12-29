/**
 * @fileoverview Student invoices, tested against a real database because the
 * billing rules live in queries and transactions.
 *
 * Skipped unless TEST_DATABASE_URL points to a migrated, disposable database on
 * this machine: every test starts by deleting all users.
 */

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getServerSession, type Session } from "next-auth";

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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("@/lib/email", async (original) => ({
  ...(await original<typeof import("@/lib/email")>()),
  sendEmail,
}));

import { prisma } from "@/lib/db";
import {
  createAutomaticInvoice,
  generateMonthlyRecurringInvoices,
} from "@/lib/invoice-automation";
import { POST as createInvoice } from "@/app/api/invoices/route";
import { DELETE as deleteInvoice, PUT as updateInvoice } from "@/app/api/invoices/[id]/route";
import { GET as billableLessons } from "@/app/api/invoices/billable-lessons/route";
import { POST as sendInvoice } from "@/app/api/invoices/[id]/send/route";

let count = 0;
async function makeTeacher() {
  const user = await prisma.user.create({
    data: {
      name: "Teacher",
      email: `teacher${++count}@example.com`,
      role: "TEACHER",
      teacherProfile: {
        create: { lessonSettings: { create: { price30Min: 3500, price60Min: 6500 } } },
      },
    },
    include: { teacherProfile: true },
  });
  return { user, id: user.teacherProfile!.id };
}
type Teacher = Awaited<ReturnType<typeof makeTeacher>>;

async function makeStudent(teacher: Teacher) {
  const user = await prisma.user.create({
    data: {
      name: "Student",
      email: `student${++count}@example.com`,
      studentProfile: { create: { teacherId: teacher.id } },
    },
    include: { studentProfile: true },
  });
  return user.studentProfile!.id;
}

const signIn = ({ user }: Teacher) =>
  vi.mocked(getServerSession).mockResolvedValue({
    user: { ...user, role: "TEACHER" },
    expires: "",
  } as unknown as Session);

type Handler = (request: NextRequest, context: never) => Promise<Response>;
async function call(handler: unknown, method: string, body?: unknown, id = "", query = "") {
  const response = await (handler as Handler)(
    new NextRequest(`http://localhost/api${query}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) } as never,
  );
  return { status: response.status, body: await response.json() };
}

const date = new Date("2026-12-10T18:00:00.000Z");
const item = { description: "Lesson", quantity: 1, rate: 3000 };
const draft = (studentId: string, items: object[] = [item]) => ({
  studentId,
  month: "2026-12",
  dueDate: "2026-12-31T06:00:00.000Z",
  items,
});
const create = (body: unknown) => call(createInvoice, "POST", body);
const saved = (id: string) =>
  prisma.invoice.findUniqueOrThrow({ where: { id }, include: { items: true } });

describe.skipIf(!testUrl)("student invoices", () => {
  let teacher: Teacher;
  let studentId: string;
  const makeLesson = (data: object = {}) =>
    prisma.lesson.create({
      data: {
        teacherId: teacher.id,
        studentId,
        date,
        duration: 30,
        status: "COMPLETED",
        ...data,
      },
    });
  const makeSlot = () =>
    prisma.recurringSlot.create({
      data: {
        teacherId: teacher.id,
        studentId,
        dayOfWeek: 4,
        startTime: "12:00",
        duration: 30,
        perLessonPrice: 3000,
      },
    });
  const listBillable = async () => {
    const query = new URLSearchParams({
      studentId,
      from: "2026-12-01T06:00:00.000Z",
      to: "2027-01-01T05:59:59.999Z",
    });
    const { body } = await call(billableLessons, "GET", undefined, "", `?${query}`);
    return body.data as { id: string; price: number }[];
  };

  beforeEach(async () => {
    sendEmail.mockReset().mockResolvedValue(true);
    await prisma.user.deleteMany();
    teacher = await makeTeacher();
    studentId = await makeStudent(teacher);
    signIn(teacher);
  });
  afterAll(() => prisma.$disconnect());

  it("offers unbilled lessons at the right price", async () => {
    const slot = await makeSlot();
    const weekly = await makeLesson({ recurringSlotId: slot.id });
    const single = await makeLesson({ status: "SCHEDULED" });
    await makeLesson({ status: "CANCELLED" });
    await makeLesson({ date: new Date("2026-11-10T18:00:00.000Z") });

    const prices = Object.fromEntries((await listBillable()).map((l) => [l.id, l.price]));
    expect(prices).toEqual({ [weekly.id]: 3000, [single.id]: 3500 });

    signIn(await makeTeacher());
    expect(await listBillable()).toEqual([]);
  });

  it("bills each lesson once, until its invoice is cancelled", async () => {
    const lesson = await makeLesson();
    const body = draft(studentId, [{ ...item, lessonId: lesson.id }]);
    const first = await create(body);
    expect(first.status).toBe(200);
    expect(await listBillable()).toEqual([]);
    expect((await create(body)).status).toBe(409);

    await prisma.invoice.update({
      where: { id: first.body.data.id },
      data: { status: "CANCELLED" },
    });
    expect((await create(body)).status).toBe(200);
  });

  it("bills a lesson once when two invoices are created together", async () => {
    const lesson = await makeLesson();
    const body = draft(studentId, [{ ...item, lessonId: lesson.id }]);
    const results = await Promise.all(Array.from({ length: 5 }, () => create(body)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
    expect(await prisma.invoice.count()).toBe(1);
  });

  it("works out amounts itself", async () => {
    const { body } = await create({
      ...draft(studentId, [{ ...item, quantity: 2, amount: 1 }]),
      total: 1,
    });
    expect(await saved(body.data.id)).toMatchObject({
      subtotal: 6000,
      total: 6000,
      items: [{ amount: 6000 }],
    });
    expect((await create(draft(studentId, [{ ...item, rate: -1 }]))).status).toBe(400);
  });

  it("refuses other teachers' students and lessons", async () => {
    const lesson = await makeLesson();
    const other = await makeTeacher();
    const otherStudent = await makeStudent(other);
    signIn(other);
    expect((await create(draft(studentId))).status).toBe(404);
    const stolen = draft(otherStudent, [{ ...item, lessonId: lesson.id }]);
    expect((await create(stolen)).status).toBe(400);
    expect(await prisma.invoice.count()).toBe(0);
  });

  it("replaces an invoice's items, or changes nothing", async () => {
    const lesson = await makeLesson();
    const billed = { ...item, lessonId: lesson.id };
    const { id } = (await create(draft(studentId, [billed]))).body.data;
    const edit = (items: object[]) =>
      call(updateInvoice, "PUT", draft(studentId, items), id);

    // Its own lesson doesn't count as already billed
    expect((await edit([billed, { ...item, rate: 500 }])).status).toBe(200);
    expect(await saved(id)).toMatchObject({ total: 3500, items: { length: 2 } });

    expect((await edit([{ ...item, lessonId: "missing" }])).status).toBe(400);
    expect(await saved(id)).toMatchObject({ total: 3500, items: { length: 2 } });

    signIn(await makeTeacher());
    expect((await edit([item])).status).toBe(404);
  });

  it("keeps paid invoices paid", async () => {
    const { id } = (await create(draft(studentId))).body.data;
    const pay = (method: string) =>
      call(updateInvoice, "PUT", { status: "PAID", paymentMethod: method }, id);
    expect((await call(sendInvoice, "POST", undefined, id)).status).toBe(200);
    expect((await saved(id)).status).toBe("SENT");
    expect((await pay("Venmo")).status).toBe(200);

    sendEmail.mockClear();
    expect((await call(sendInvoice, "POST", undefined, id)).status).toBe(409);
    expect(sendEmail).not.toHaveBeenCalled();
    expect((await pay("Zelle")).status).toBe(409);
    expect((await call(updateInvoice, "PUT", { status: "PENDING" }, id)).status).toBe(400);
    expect((await call(updateInvoice, "PUT", draft(studentId), id)).status).toBe(409);
    expect(await saved(id)).toMatchObject({ status: "PAID", paymentMethod: "Venmo" });
  });

  it("keeps a payment recorded while the email was sending", async () => {
    const { id } = (await create(draft(studentId))).body.data;
    sendEmail.mockImplementation(async () => {
      await prisma.invoice.update({ where: { id }, data: { status: "PAID" } });
      return true;
    });
    expect((await call(sendInvoice, "POST", undefined, id)).status).toBe(200);
    expect((await saved(id)).status).toBe("PAID");
  });

  it("generates monthly invoices at the agreed price", async () => {
    const slot = await makeSlot();
    await makeLesson({ recurringSlotId: slot.id });
    expect(await generateMonthlyRecurringInvoices(date)).toMatchObject({ invoicesCreated: 1 });
    expect(await prisma.invoice.findFirst()).toMatchObject({ total: 3000 });
  });

  describe("numbers", () => {
    const year = new Date().getFullYear();
    const createNumbered = async () => {
      const { status, body } = await create(draft(studentId));
      expect(status).toBe(200);
      const { id, invoiceNumber } = await saved(body.data.id);
      return { id, invoiceNumber };
    };
    const setCounter = (lastInvoiceYear: number, lastInvoiceNumber: number) =>
      prisma.teacherProfile.update({
        where: { id: teacher.id },
        data: { lastInvoiceYear, lastInvoiceNumber },
      });

    it("don't come back after an invoice is deleted", async () => {
      const first = await createNumbered();
      expect(first.invoiceNumber).toBe(`INV-${year}-001`);
      expect((await call(deleteInvoice, "DELETE", undefined, first.id)).status).toBe(200);
      expect((await createNumbered()).invoiceNumber).toBe(`INV-${year}-002`);
    });

    it("keep counting past 999 and restart each year", async () => {
      await setCounter(year, 999);
      expect((await createNumbered()).invoiceNumber).toBe(`INV-${year}-1000`);
      expect((await createNumbered()).invoiceNumber).toBe(`INV-${year}-1001`);
      await setCounter(year - 1, 57);
      await prisma.invoice.deleteMany();
      expect((await createNumbered()).invoiceNumber).toBe(`INV-${year}-001`);
    });

    it("skip one the counter doesn't know about", async () => {
      await createNumbered();
      await setCounter(year, 0);
      expect((await createNumbered()).invoiceNumber).toBe(`INV-${year}-002`);
    });

    it("are different for invoices created together, even in a new year", async () => {
      await setCounter(year - 1, 57);
      const invoices = await Promise.all(
        Array.from({ length: 5 }, () =>
          createAutomaticInvoice({
            teacherId: teacher.id,
            studentId,
            month: "2026-12",
            dueDate: date,
            items: [{ ...item, amount: item.rate }],
          }),
        ),
      );
      expect(invoices.map((i) => i.invoiceNumber).sort()).toEqual(
        [1, 2, 3, 4, 5].map((n) => `INV-${year}-00${n}`),
      );
    });

    it("are separate for each teacher and hidden from profiles", async () => {
      await createNumbered();
      teacher = await makeTeacher();
      studentId = await makeStudent(teacher);
      signIn(teacher);
      const { id, invoiceNumber } = await createNumbered();
      expect(invoiceNumber).toBe(`INV-${year}-001`);
      const invoice = await prisma.invoice.findUnique({
        where: { id },
        include: { teacher: true },
      });
      expect(invoice?.teacher).not.toHaveProperty("lastInvoiceNumber");
    });
  });
});
