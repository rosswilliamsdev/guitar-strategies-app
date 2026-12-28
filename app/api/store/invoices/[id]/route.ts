import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { RouteError } from "@/lib/route-error";
import { storeOwnerRoute } from "@/lib/teacher-route";
import { updateStoreInvoiceSchema } from "@/lib/validations";

/** Edits, cancels or marks an unpaid invoice as paid. */
export const PATCH = storeOwnerRoute<{ id: string }>(
  async ({ request, store, params }) => {
    const update = updateStoreInvoiceSchema.parse(await request.json());

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.storeInvoice.updateMany({
        where: {
          id: params.id,
          storeId: store.id,
          status: { notIn: ["PAID", "CANCELLED"] },
        },
        data:
          update.action === "pay"
            ? {
                status: "PAID",
                paidAt: new Date(),
                paymentMethod: update.paymentMethod,
                paymentNotes: update.paymentNotes,
              }
            : update.action === "cancel"
              ? { status: "CANCELLED" }
              : {
                  month: update.month,
                  dueDate: new Date(update.dueDate),
                  total: update.items.reduce((sum, item) => sum + item.amount, 0),
                },
      });
      if (count === 0) {
        const exists = await tx.storeInvoice.count({
          where: { id: params.id, storeId: store.id },
        });
        throw exists
          ? new RouteError(409, "Paid and cancelled invoices can't be changed")
          : new RouteError(404, "Invoice not found");
      }
      if (update.action === "edit") {
        await tx.storeInvoiceItem.deleteMany({ where: { invoiceId: params.id } });
        await tx.storeInvoiceItem.createMany({
          data: update.items.map((item) => ({ ...item, invoiceId: params.id })),
        });
      }
    });
    revalidatePath("/store/invoices");
  },
);
