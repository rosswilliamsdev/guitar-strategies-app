import { revalidatePath } from "next/cache";
import { sendStoreInvoiceEmail } from "@/lib/admin-level-emails";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { storeOwnerRoute } from "@/lib/teacher-route";
import { storeInvoiceSchema } from "@/lib/validations";

/** Bills a teacher in the store. The server works out the total. */
export const POST = storeOwnerRoute(async ({ request, teacher, store }) => {
  const { teacherId, month, dueDate, items } = storeInvoiceSchema.parse(
    await request.json(),
  );

  const member = await prisma.storeMembership.findFirst({
    where: { storeId: store.id, teacherId, NOT: { teacherId: teacher.teacherId } },
    select: { teacher: { select: { user: { select: { name: true, email: true } } } } },
  });
  if (!member) throw new RouteError(404, "Teacher not found");
  const { name, email } = member.teacher.user;

  const invoice = await prisma.$transaction(async (tx) => {
    // Incrementing locks the store row, so two invoices can't get the same number
    const { lastInvoiceNumber } = await tx.store.update({
      where: { id: store.id },
      data: { lastInvoiceNumber: { increment: 1 } },
    });
    return tx.storeInvoice.create({
      data: {
        storeId: store.id,
        teacherId,
        teacherName: name,
        invoiceNumber: `STORE-${String(lastInvoiceNumber).padStart(4, "0")}`,
        month,
        dueDate: new Date(dueDate),
        total: items.reduce((sum, item) => sum + item.amount, 0),
        items: { create: items },
      },
    });
  });

  const emailSent = await sendStoreInvoiceEmail({
    ...invoice,
    to: email,
    storeName: store.name,
  });
  revalidatePath("/store/invoices");
  return { id: invoice.id, emailSent };
});
