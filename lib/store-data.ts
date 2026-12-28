/**
 * @fileoverview What store pages may show. Store owners never see lesson notes,
 * student invoices, earnings, or anything about private students, so every query
 * selects its fields explicitly and filters on the store's ID.
 */

import { prisma } from "@/lib/db";

const contact = { name: true, email: true } as const;

export async function getStoreOverview(storeId: string) {
  const [teachers, students, invitations] = await Promise.all([
    prisma.storeMembership.findMany({
      where: { storeId },
      orderBy: { teacher: { user: { name: "asc" } } },
      select: {
        teacherId: true,
        role: true,
        status: true,
        teacher: {
          select: { phoneNumber: true, isActive: true, user: { select: contact } },
        },
      },
    }),
    prisma.studentProfile.findMany({
      where: { storeId },
      orderBy: { user: { name: "asc" } },
      select: {
        id: true,
        teacherId: true,
        phoneNumber: true,
        parentEmail: true,
        isActive: true,
        user: { select: contact },
        _count: { select: { lessons: { where: { status: "COMPLETED" } } } },
      },
    }),
    prisma.storeInvitation.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, expires: true },
    }),
  ]);

  return {
    teachers: teachers.map(({ teacher, ...membership }) => ({
      ...membership,
      name: teacher.user.name,
      email: teacher.user.email,
      phoneNumber: teacher.phoneNumber,
      isActive: teacher.isActive,
      studentCount: students.filter((s) => s.teacherId === membership.teacherId)
        .length,
    })),
    students: students.map(({ user, _count, ...student }) => ({
      ...student,
      name: user.name,
      email: user.email,
      completedLessons: _count.lessons,
    })),
    invitations,
  };
}

export type StoreOverview = Awaited<ReturnType<typeof getStoreOverview>>;

export const getStoreInvoices = (storeId: string) =>
  prisma.storeInvoice.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    include: { items: true },
  });

export type StoreInvoiceWithItems = Awaited<
  ReturnType<typeof getStoreInvoices>
>[number];

/** Invoices a store has sent to this teacher, including stores they have left. */
export const getInvoicesFromStores = (teacherId: string) =>
  prisma.storeInvoice.findMany({
    where: { teacherId },
    orderBy: { createdAt: "desc" },
    include: { items: true, store: { select: { name: true } } },
  });

export const getInvoiceFromStore = (id: string, teacherId: string) =>
  prisma.storeInvoice.findFirst({
    where: { id, teacherId },
    include: { items: true, store: { select: { name: true } } },
  });
