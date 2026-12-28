/**
 * @fileoverview Store membership checks. Always read from the database, because
 * session tokens can be days old.
 */

import type { Store } from "@prisma/client";
import { prisma } from "@/lib/db";

/** The client or a transaction */
type Db = Pick<typeof prisma, "storeMembership">;

export function getStoreMembership(teacherId: string, db: Db = prisma) {
  return db.storeMembership.findUnique({
    where: { teacherId },
    include: { store: true },
  });
}

/** The active store this teacher owns, or null. */
export async function getStoreOwnership(
  teacherId: string,
): Promise<Store | null> {
  const membership = await getStoreMembership(teacherId);
  return membership?.role === "OWNER" && membership.store.isActive
    ? membership.store
    : null;
}

/** The store a teacher can add students to, or null. */
export async function getStoreForNewStudents(
  teacherId: string,
  db: Db = prisma,
): Promise<Store | null> {
  const membership = await getStoreMembership(teacherId, db);
  return membership?.status === "ACTIVE" && membership.store.isActive
    ? membership.store
    : null;
}
