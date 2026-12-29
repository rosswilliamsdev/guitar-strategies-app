import type { InvoiceStatus, Prisma } from "@prisma/client";

const UNPAID_STATUSES: InvoiceStatus[] = ["PENDING", "SENT", "VIEWED", "OVERDUE"];
const DAY = 24 * 60 * 60 * 1000;

/** Due dates are saved as the start of the day, so they pass a day later. */
const getOverdueCutoff = (now: Date) => new Date(now.getTime() - DAY);

export const isUnpaid = (status: InvoiceStatus): boolean =>
  UNPAID_STATUSES.includes(status);

/** Nothing sets the OVERDUE status on its own, so the due date counts too. */
export const isOverdue = (
  invoice: { status: InvoiceStatus; dueDate: Date },
  now: Date,
): boolean =>
  invoice.status === "OVERDUE" ||
  (isUnpaid(invoice.status) && invoice.dueDate < getOverdueCutoff(now));

export const unpaidWhere = {
  status: { in: UNPAID_STATUSES },
} satisfies Prisma.InvoiceWhereInput;

/** The same rule as isOverdue(), for a database query */
export const getOverdueWhere = (now: Date) =>
  ({
    OR: [
      { status: "OVERDUE" },
      { ...unpaidWhere, dueDate: { lt: getOverdueCutoff(now) } },
    ],
  }) satisfies Prisma.InvoiceWhereInput;
