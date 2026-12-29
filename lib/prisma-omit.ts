/**
 * @fileoverview Columns that Prisma leaves out of query results by default.
 *
 * `include: { user: true }` loads every User column, and those records reach
 * the browser through API responses and Client Component props. Code that
 * verifies a password must ask for the hash with `omit: { password: false }`.
 */

import type { Prisma, PrismaClient } from "@prisma/client";

export const globalOmit = {
  user: { password: true },
  // Students and stores load teacher profiles, and these reveal how much a teacher bills
  teacherProfile: { lastInvoiceNumber: true, lastInvoiceYear: true },
} as const satisfies Prisma.GlobalOmitConfig;

/** A Prisma client whose results exclude the columns in `globalOmit`. */
export type SafePrismaClient = PrismaClient<{ omit: typeof globalOmit }>;
