import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));

import { createInvoiceEmail, createStudentInvitationEmail } from "@/lib/email";
import { getLessonPrice } from "@/lib/invoice-billing";
import { invoiceSchema, markInvoicePaidSchema } from "@/lib/validations";

describe("getLessonPrice", () => {
  const settings = { price30Min: 3500, price60Min: 6500 };
  const recurringSlot = { duration: 30, perLessonPrice: 3000 };

  it("keeps the agreed price for weekly lessons", () => {
    expect(getLessonPrice({ duration: 30, recurringSlot }, settings)).toBe(3000);
    expect(getLessonPrice({ duration: 30, recurringSlot }, null)).toBe(3000);
  });

  it("uses current prices for other lessons", () => {
    expect(getLessonPrice({ duration: 30 }, settings)).toBe(3500);
    expect(getLessonPrice({ duration: 60, recurringSlot: null }, settings)).toBe(6500);
    expect(getLessonPrice({ duration: 45 }, settings)).toBe(4875);
  });

  it("uses current prices when a weekly lesson's length was changed", () => {
    expect(getLessonPrice({ duration: 60, recurringSlot }, settings)).toBe(6500);
  });
});

describe("invoiceSchema", () => {
  const item = { description: "Lesson", quantity: 1, rate: 3000 };
  const invoice = {
    studentId: "student",
    month: "2026-12",
    dueDate: "2026-12-31T06:00:00.000Z",
    items: [item],
  };
  const accepts = (change: object) =>
    invoiceSchema.safeParse({ ...invoice, ...change }).success;

  it("accepts a student or a named recipient", () => {
    expect(accepts({})).toBe(true);
    const custom = { studentId: null, customFullName: "Sam", customEmail: "sam@example.com" };
    expect(accepts(custom)).toBe(true);
    expect(accepts({ ...custom, customEmail: "nope" })).toBe(false);
    expect(accepts({ studentId: "" })).toBe(false);
  });

  it.each([
    [{ month: "2026-13" }],
    [{ dueDate: "soon" }],
    [{ items: [] }],
    [{ items: [{ ...item, rate: -1 }] }],
    [{ items: [{ ...item, rate: 10.5 }] }],
    [{ items: [{ ...item, quantity: 0 }] }],
    // Would overflow the database's integer columns
    [{ items: Array(100).fill({ ...item, quantity: 100, rate: 1_000_000 }) }],
  ])("rejects %j", (change) => {
    expect(accepts(change)).toBe(false);
  });

  it("only lets the status become paid", () => {
    const paid = { status: "PAID", paymentMethod: "Venmo" };
    expect(markInvoicePaidSchema.safeParse(paid).success).toBe(true);
    expect(markInvoicePaidSchema.safeParse({ ...paid, status: "PENDING" }).success).toBe(false);
  });
});

describe("email templates", () => {
  const attack = '<a href="https://evil.example">Pay</a>';

  it("escape what users typed", () => {
    const invoice = createInvoiceEmail(attack, "INV-1", 100, "Dec 31", attack, "December", 1, {
      venmoHandle: attack,
      paypalEmail: attack,
      zelleEmail: attack,
    });
    const invitation = createStudentInvitationEmail(attack, attack, null, "https://app.example");
    for (const html of [invoice, invitation]) {
      expect(html).not.toContain('<a href="https://evil');
      expect(html).toContain("&lt;a href=");
    }
  });
});
