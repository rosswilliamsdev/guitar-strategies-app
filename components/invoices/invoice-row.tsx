'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { format } from 'date-fns';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { ActionMenu, positionBelow, type MenuPosition } from '@/components/ui/action-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { isUnpaid } from '@/lib/invoice-status';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import { MarkPaidModal } from './mark-paid-modal';
import { DeleteInvoiceModal } from './delete-invoice-modal';
import type { InvoiceStatus } from '@/types';

const STATUS: Record<InvoiceStatus, { label: string; className: string }> = {
  PENDING: { label: 'Pending', className: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
  SENT: { label: 'Sent', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  VIEWED: { label: 'Viewed', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  PAID: { label: 'Paid', className: 'bg-green-50 text-green-700 border-green-200' },
  OVERDUE: { label: 'Overdue', className: 'bg-red-50 text-red-700 border-red-200' },
  CANCELLED: { label: 'Cancelled', className: 'bg-neutral-50 text-neutral-700 border-neutral-200' },
};

const formatMonth = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return format(new Date(year, monthNumber - 1, 1), 'MMM yyyy');
};

interface InvoiceRowProps {
  invoice: {
    id: string;
    invoiceNumber: string;
    month: string;
    dueDate: Date;
    status: InvoiceStatus;
    total: number;
    paidAt: Date | null;
    paymentMethod: string | null;
    paymentNotes: string | null;
    customFullName?: string | null;
    customEmail?: string | null;
    student?: {
      user: {
        name: string | null;
      };
    } | null;
    items: Array<{ id: string }>;
  };
  /** Past its due date, whatever its saved status says */
  isOverdue: boolean;
}

export function InvoiceRow({ invoice, isOverdue }: InvoiceRowProps) {
  const router = useRouter();
  const [showPayModal, setShowPayModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const name = invoice.student?.user.name || invoice.customFullName || 'Unknown';
  const status = STATUS[isOverdue ? 'OVERDUE' : invoice.status];

  const handleMarkAsPaid = async (paymentMethod: string, paymentNotes?: string) => {
    try {
      const response = await fetch(`/api/invoices/${invoice.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: 'PAID',
          paymentMethod,
          paymentNotes: paymentNotes || undefined,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update invoice');
      }

      router.refresh();
    } catch (error) {
      console.error('Error marking invoice as paid:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
      throw error;
    }
  };

  const handleDelete = async () => {
    try {
      const response = await fetch(`/api/invoices/${invoice.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete invoice');
      }

      router.refresh();
    } catch (error) {
      console.error('Error deleting invoice:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
      throw error;
    }
  };

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 sm:flex sm:gap-x-4 sm:px-6">
      <div className="row-span-2 min-w-0 self-start sm:flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={`/invoices/${invoice.id}`}
            className="min-w-0 break-words font-medium hover:underline"
          >
            {name}
          </Link>
          <Badge className={cn('shadow-none', status.className)}>{status.label}</Badge>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {formatMonth(invoice.month)} • {invoice.invoiceNumber}
        </p>
        <p className="text-sm text-muted-foreground">
          {invoice.paidAt
            ? `Paid ${format(invoice.paidAt, 'MMM d, yyyy')}${invoice.paymentMethod ? ` with ${invoice.paymentMethod}` : ''}`
            : `Due ${format(invoice.dueDate, 'MMM d, yyyy')}`}
        </p>
      </div>

      <p className="self-start justify-self-end font-semibold tabular-nums sm:self-center">
        {formatCents(invoice.total)}
      </p>

      <div className="-mr-2 flex items-center justify-end gap-1 sm:mr-0 sm:w-40">
        {isUnpaid(invoice.status) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPayModal(true)}
            aria-label={`Mark ${invoice.invoiceNumber} paid`}
          >
            Mark Paid
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`More actions for ${invoice.invoiceNumber}`}
          aria-haspopup="menu"
          aria-expanded={menuPosition !== null}
          onClick={(event) => setMenuPosition(positionBelow(event.currentTarget))}
        >
          <MoreHorizontal />
        </Button>
      </div>

      {menuPosition && (
        <ActionMenu
          label={`Actions for ${invoice.invoiceNumber}`}
          position={menuPosition}
          onClose={() => setMenuPosition(null)}
          items={[
            ...(invoice.status === 'PENDING'
              ? [
                  {
                    label: 'Edit',
                    icon: <Pencil />,
                    onSelect: () => router.push(`/invoices/${invoice.id}/edit`),
                  },
                ]
              : []),
            {
              label: 'Delete',
              icon: <Trash2 />,
              destructive: true,
              onSelect: () => setShowDeleteModal(true),
            },
          ]}
        />
      )}

      <MarkPaidModal
        isOpen={showPayModal}
        onClose={() => setShowPayModal(false)}
        onConfirm={handleMarkAsPaid}
        invoiceNumber={invoice.invoiceNumber}
        studentName={name}
        amount={invoice.total}
      />

      <DeleteInvoiceModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        invoiceNumber={invoice.invoiceNumber}
        studentName={name}
        isPaid={invoice.status === 'PAID'}
      />
    </li>
  );
}
