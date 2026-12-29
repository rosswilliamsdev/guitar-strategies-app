import { redirect } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, FileText } from "lucide-react";
import { InvoiceFilters } from "@/components/invoices/invoice-filters";
import { InvoiceRow } from "@/components/invoices/invoice-row";
import { InvoicesFromStores } from "@/components/stores/invoices-from-stores";
import { getOverdueWhere, isOverdue, unpaidWhere } from "@/lib/invoice-status";
import { formatCents } from "@/lib/money";
import type { InvoiceStatus } from "@/types";

interface InvoicesPageProps {
  searchParams: Promise<{
    student?: string;
    status?: InvoiceStatus;
    month?: string;
    page?: string;
  }>;
}

export default async function InvoicesPage({
  searchParams,
}: InvoicesPageProps) {
  const params = await searchParams;
  const session = await getServerSession(authOptions);

  if (!session?.user || session.user.role !== "TEACHER") {
    redirect("/login");
  }

  if (!session.user.teacherProfile?.id) {
    redirect("/settings");
  }

  const page = parseInt(params.page || "1");
  const limit = 10;

  const now = new Date();
  const overdueWhere = getOverdueWhere(now);

  // Build where clause for invoices
  const invoiceWhere: Prisma.InvoiceWhereInput = {
    teacherId: session.user.teacherProfile.id,
  };

  if (params.student) {
    invoiceWhere.studentId = params.student;
  }

  if (params.status === "OVERDUE") {
    Object.assign(invoiceWhere, overdueWhere);
  } else if (params.status) {
    invoiceWhere.status = params.status;
  }

  if (params.month) {
    invoiceWhere.month = params.month;
  }

  const allInvoices = { teacherId: session.user.teacherProfile.id };

  // Overdue invoices come first, then the rest, continuing across pages
  const skip = (page - 1) * limit;
  const [total, overdueCount] = await Promise.all([
    prisma.invoice.count({ where: invoiceWhere }),
    prisma.invoice.count({ where: { AND: [invoiceWhere, overdueWhere] } }),
  ]);
  const findInvoices = (
    where: Prisma.InvoiceWhereInput,
    orderBy: Prisma.InvoiceOrderByWithRelationInput,
    skip: number,
    take: number,
  ) =>
    prisma.invoice.findMany({
      where: { AND: [invoiceWhere, where] },
      include: {
        student: { include: { user: true } },
        items: { select: { id: true } },
      },
      orderBy,
      skip,
      take,
    });

  const overdueOnPage = Math.min(limit, Math.max(0, overdueCount - skip));
  const [overdue, others, unpaidTotal, overdueTotal, students] = await Promise.all([
    findInvoices(overdueWhere, { dueDate: "asc" }, skip, overdueOnPage),
    findInvoices(
      { NOT: overdueWhere },
      { createdAt: "desc" },
      Math.max(0, skip - overdueCount),
      limit - overdueOnPage,
    ),
    prisma.invoice.aggregate({
      where: { ...allInvoices, ...unpaidWhere },
      _sum: { total: true },
      _count: true,
    }),
    prisma.invoice.aggregate({
      where: { ...allInvoices, ...overdueWhere },
      _sum: { total: true },
      _count: true,
    }),
    // Get students for filter dropdown
    prisma.studentProfile.findMany({
      where: {
        teacherId: session.user.teacherProfile.id,
        isActive: true,
      },
      include: {
        user: true,
      },
      orderBy: {
        user: {
          name: "asc",
        },
      },
    }),
  ]);

  const invoices = [...overdue, ...others];
  const hasFilters = Boolean(params.student || params.month || params.status);
  const summary = [
    { label: "Unpaid", ...unpaidTotal, isUrgent: false },
    { label: "Overdue", ...overdueTotal, isUrgent: overdueTotal._count > 0 },
  ];
  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Invoices</h1>
          <p className="text-muted-foreground mt-2">
            Manage and track all invoices
          </p>
        </div>
        <Button asChild>
          <Link href="/invoices/new">
            <Plus />
            Create Invoice
          </Link>
        </Button>
      </div>

      {unpaidTotal._count > 0 && (
        <Card>
          <dl className="grid grid-cols-2 divide-x">
            {summary.map(({ label, _sum, _count, isUrgent }) => (
              <div key={label} className="p-4 sm:px-6">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd
                  className={cn(
                    "text-xl font-semibold tabular-nums",
                    isUrgent && "text-red-700",
                  )}
                >
                  {formatCents(_sum.total ?? 0)}
                </dd>
                <dd className="text-xs text-muted-foreground">
                  {_count} {_count === 1 ? "invoice" : "invoices"}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {/* Filters */}
      <InvoiceFilters students={students} />

      {/* Invoices List */}
      {invoices.length > 0 ? (
        <Card>
          <ul className="divide-y">
            {invoices.map((invoice) => (
              <InvoiceRow
                key={invoice.id}
                invoice={invoice}
                isOverdue={isOverdue(invoice, now)}
              />
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="p-8 text-center">
          <FileText className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="mb-2 font-medium text-foreground">
            {hasFilters ? "No invoices match your filters" : "No invoices yet"}
          </h3>
          <p className="mb-4 text-muted-foreground">
            {hasFilters
              ? "Try another student, status or month."
              : "Create an invoice from a student's completed lessons."}
          </p>
          <Button asChild variant={hasFilters ? "outline" : "primary"}>
            {hasFilters ? (
              <Link href="/invoices">Clear Filters</Link>
            ) : (
              <Link href="/invoices/new">
                <Plus />
                Create Your First Invoice
              </Link>
            )}
          </Button>
        </Card>
      )}

      <InvoicesFromStores teacherId={session.user.teacherProfile.id} />

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(
            (pageNum) => (
              <Link
                key={pageNum}
                href={`/invoices?page=${pageNum}${params.student ? `&student=${params.student}` : ""}${params.status ? `&status=${params.status}` : ""}${params.month ? `&month=${params.month}` : ""}`}
              >
                <Button
                  variant={page === pageNum ? "primary" : "secondary"}
                  size="sm"
                >
                  {pageNum}
                </Button>
              </Link>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export const metadata = {
  title: "Invoices | Guitar Strategies",
  description: "Manage and track student invoices",
};
