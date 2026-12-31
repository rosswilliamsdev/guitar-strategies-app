import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessInvoice, isOwnTeacherProfile } from "@/lib/ownership";
import { InvoiceTemplate } from "@/components/invoices/invoice-template";
import { InvoiceItem } from "@/types";
interface InvoicePageProps {
  params: Promise<{ id: string }>;
}

export default async function InvoicePage({ params }: InvoicePageProps) {
  const { id } = await params;
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    notFound();
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      teacher: {
        include: {
          user: true,
        },
      },
      student: {
        include: {
          user: true,
        },
      },
      items: true,
    },
  });

  if (!invoice) {
    notFound();
  }

  if (!canAccessInvoice(session.user, invoice)) {
    notFound();
  }

  // Convert null values to undefined for compatibility with InvoiceData interface
  const invoiceData = {
    ...invoice,
    paidAt: invoice.paidAt ?? undefined,
    paymentMethod: invoice.paymentMethod ?? undefined,
    paymentNotes: invoice.paymentNotes ?? undefined,
    customFullName: invoice.customFullName ?? undefined,
    customEmail: invoice.customEmail ?? undefined,
    items: invoice.items.map((item: InvoiceItem) => ({
      id: item.id,
      description: item.description,
      lessonDate: item.lessonDate ?? undefined,
      quantity: item.quantity,
      rate: item.rate,
      amount: item.amount,
    })),
    teacher: {
      ...invoice.teacher,
      phoneNumber: invoice.teacher.phoneNumber ?? undefined,
      venmoHandle: invoice.teacher.venmoHandle ?? undefined,
      paypalEmail: invoice.teacher.paypalEmail ?? undefined,
      zelleEmail: invoice.teacher.zelleEmail ?? undefined,
    },
    student: invoice.student
      ? {
          ...invoice.student,
          phoneNumber: invoice.student.phoneNumber ?? undefined,
          parentEmail: invoice.student.parentEmail ?? undefined,
        }
      : undefined,
  };

  return (
    <div className="container mx-auto py-8 px-4 max-w-4xl print:py-0">
      <InvoiceTemplate invoice={invoiceData} showActions={isOwnTeacherProfile(session.user, invoice.teacherId)} />
    </div>
  );
}

export async function generateMetadata({ params }: InvoicePageProps) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    select: {
      teacherId: true,
      studentId: true,
      invoiceNumber: true,
      customFullName: true,
      student: { select: { user: { select: { name: true } } } },
    },
  });

  // The title is sent even when the page is refused, so it needs its own check
  if (!session?.user || !invoice || !canAccessInvoice(session.user, invoice)) {
    return { title: "Invoice Not Found" };
  }

  const name = invoice.student?.user.name ?? invoice.customFullName;
  return {
    title: `${invoice.invoiceNumber} - ${name}`,
    description: `Invoice ${invoice.invoiceNumber} for ${name}`,
  };
}
