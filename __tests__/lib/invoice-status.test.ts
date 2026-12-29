import { expect, it } from "vitest";
import { isOverdue } from "@/lib/invoice-status";

const dueDate = new Date("2027-01-11T06:00:00Z"); // midnight in Chicago

it("is overdue once the due day has ended", () => {
  const invoice = { status: "SENT" as const, dueDate };
  expect(isOverdue(invoice, new Date("2027-01-12T05:59:00Z"))).toBe(false);
  expect(isOverdue(invoice, new Date("2027-01-12T06:01:00Z"))).toBe(true);
});

it("is never overdue once paid or cancelled", () => {
  const now = new Date("2027-02-01T00:00:00Z");
  expect(isOverdue({ status: "PAID", dueDate }, now)).toBe(false);
  expect(isOverdue({ status: "CANCELLED", dueDate }, now)).toBe(false);
});

it("trusts the overdue status", () => {
  expect(isOverdue({ status: "OVERDUE", dueDate }, dueDate)).toBe(true);
});
