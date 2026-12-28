import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { getInvoiceFromStore } from "@/lib/store-data";
import {
  formatDueDate,
  formatMonth,
  getStoreInvoiceLabel,
} from "@/lib/store-invoice-display";
import { requireTeacherPage } from "@/lib/teacher-page";

export const metadata = { title: "Store invoice" };

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function StoreInvoicePage({ params }: PageProps) {
  const { id } = await params;
  const { teacherId } = await requireTeacherPage();
  const invoice = await getInvoiceFromStore(id, teacherId);
  if (!invoice) notFound();

  return (
    <div className="mx-auto max-w-2xl p-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold">
              Invoice from {invoice.store.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {invoice.invoiceNumber} · {formatMonth(invoice.month)} · Due{" "}
              {formatDueDate(invoice.dueDate)}
            </p>
          </div>
          <Badge variant="outline">{getStoreInvoiceLabel(invoice)}</Badge>
        </div>
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="py-2 font-medium">Item</th>
              <th scope="col" className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.id} className="border-b">
                <td className="py-2">{item.description}</td>
                <td className="py-2 text-right">{formatCents(item.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="py-2 text-left">Total</th>
              <td className="py-2 text-right font-semibold">
                {formatCents(invoice.total)}
              </td>
            </tr>
          </tfoot>
        </table>
        {invoice.paidAt && (
          <p className="mt-4 text-sm text-muted-foreground">
            Paid by {invoice.paymentMethod}.
          </p>
        )}
      </Card>
      <Link href="/invoices" className="mt-4 inline-block">
        <Button variant="outline">Back to invoices</Button>
      </Link>
    </div>
  );
}
