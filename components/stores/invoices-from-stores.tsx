import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { getInvoicesFromStores } from "@/lib/store-data";
import { formatDueDate, getStoreInvoiceLabel } from "@/lib/store-invoice-display";

/** What a teacher owes their store. Shows nothing if they've never been billed. */
export async function InvoicesFromStores({ teacherId }: { teacherId: string }) {
  const invoices = await getInvoicesFromStores(teacherId);
  if (invoices.length === 0) return null;

  return (
    <section aria-labelledby="store-invoices-heading">
      <h2 id="store-invoices-heading" className="text-xl font-semibold">
        From your store
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        What you owe. These don&apos;t count towards your earnings.
      </p>
      <ul className="space-y-2">
        {invoices.map((invoice) => (
          <li key={invoice.id}>
            <Link href={`/invoices/store/${invoice.id}`} className="block">
              <Card className="flex flex-wrap items-center justify-between gap-2 p-4 hover:shadow-md">
                <span>
                  <span className="font-medium">{invoice.store.name}</span>{" "}
                  <span className="text-sm text-muted-foreground">
                    {invoice.invoiceNumber} · Due {formatDueDate(invoice.dueDate)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold">{formatCents(invoice.total)}</span>
                  <Badge variant="outline">{getStoreInvoiceLabel(invoice)}</Badge>
                </span>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
