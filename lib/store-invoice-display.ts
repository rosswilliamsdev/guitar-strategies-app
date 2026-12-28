import type { InvoiceStatus } from "@prisma/client";

/** Due dates are stored as midnight UTC, so format them in UTC. */
export const formatDueDate = (date: Date) =>
  date.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

/** "2027-01" becomes "January 2027" */
export const formatMonth = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export function getStoreInvoiceLabel(invoice: {
  status: InvoiceStatus;
  dueDate: Date;
}) {
  if (invoice.status === "PAID") return "Paid";
  if (invoice.status === "CANCELLED") return "Cancelled";
  const today = new Date().toISOString().slice(0, 10);
  return invoice.dueDate.toISOString().slice(0, 10) < today ? "Overdue" : "Unpaid";
}
