"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TeacherSelect } from "@/components/stores/teacher-select";
import { useApiAction } from "@/hooks/use-api-action";
import { formatCents } from "@/lib/money";
import type { StoreInvoiceWithItems } from "@/lib/store-data";
import {
  formatDueDate,
  formatMonth,
  getStoreInvoiceLabel,
} from "@/lib/store-invoice-display";

interface StoreInvoicesProps {
  invoices: StoreInvoiceWithItems[];
  teachers: { teacherId: string; name: string }[];
}

interface FormState {
  teacherId: string;
  month: string;
  dueDate: string;
  /** Dollar amounts as typed */
  items: { description: string; amount: string }[];
}

type OpenDialog =
  | { type: "create" }
  | { type: "edit" | "pay" | "cancel"; invoice: StoreInvoiceWithItems };

const emptyForm = (): FormState => ({
  teacherId: "",
  month: "",
  dueDate: "",
  items: [{ description: "", amount: "" }],
});

const toCents = (dollars: string) => Math.round(Number(dollars) * 100) || 0;

/** Store owner's invoices to their teachers. */
export function StoreInvoices({ invoices, teachers }: StoreInvoicesProps) {
  const { run, pending, error, clearError } = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");

  const show = (next: OpenDialog | null) => {
    clearError();
    setPaymentMethod("");
    setPaymentNotes("");
    if (next?.type === "create") setForm(emptyForm());
    if (next?.type === "edit") {
      const { invoice } = next;
      setForm({
        teacherId: invoice.teacherId ?? "",
        month: invoice.month,
        dueDate: invoice.dueDate.toISOString().slice(0, 10),
        items: invoice.items.map((item) => ({
          description: item.description,
          amount: (item.amount / 100).toFixed(2),
        })),
      });
    }
    setDialog(next);
  };
  const onOpenChange = (open: boolean) => !open && show(null);

  const setItem = (index: number, change: Partial<FormState["items"][number]>) =>
    setForm({
      ...form,
      items: form.items.map((item, i) => (i === index ? { ...item, ...change } : item)),
    });

  const save = async () => {
    const { teacherId, month, dueDate } = form;
    const items = form.items.map((item) => ({
      description: item.description,
      amount: toCents(item.amount),
    }));
    const result =
      dialog?.type === "edit"
        ? await run(`/api/store/invoices/${dialog.invoice.id}`, {
            method: "PATCH",
            body: { action: "edit", month, dueDate, items },
            success: "Invoice updated",
          })
        : await run<{ emailSent: boolean }>("/api/store/invoices", {
            body: { teacherId, month, dueDate, items },
            success: ({ emailSent }) =>
              emailSent
                ? "Invoice sent"
                : "Invoice created, but the email couldn't be sent. The teacher can still see it in their account.",
          });
    if (result) show(null);
  };

  const update = async (invoiceId: string, body: object, success: string) => {
    if (await run(`/api/store/invoices/${invoiceId}`, { method: "PATCH", body, success })) {
      show(null);
    }
  };

  const total = form.items.reduce((sum, item) => sum + toCents(item.amount), 0);
  const isForm = dialog?.type === "create" || dialog?.type === "edit";

  return (
    <section aria-labelledby="invoices-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="invoices-heading" className="text-xl font-semibold">
          Invoices to teachers
        </h2>
        <Button onClick={() => show({ type: "create" })}>Create invoice</Button>
      </div>

      {invoices.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">
          You haven&apos;t billed any teachers yet.
        </Card>
      )}
      <ul className="space-y-3">
        {invoices.map((invoice) => {
          const label = getStoreInvoiceLabel(invoice);
          return (
            <li key={invoice.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{invoice.teacherName}</h3>
                    <p className="text-sm text-muted-foreground">
                      {invoice.invoiceNumber} · {formatMonth(invoice.month)} · Due{" "}
                      {formatDueDate(invoice.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">{formatCents(invoice.total)}</span>
                    <Badge variant="outline">{label}</Badge>
                  </div>
                </div>
                {invoice.paidAt && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Paid by {invoice.paymentMethod}
                    {invoice.paymentNotes && `: ${invoice.paymentNotes}`}
                  </p>
                )}
                {label !== "Paid" && label !== "Cancelled" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => show({ type: "pay", invoice })}>
                      Mark as paid
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => show({ type: "edit", invoice })}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => show({ type: "cancel", invoice })}
                    >
                      Cancel invoice
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={isForm}
        onOpenChange={onOpenChange}
        title={dialog?.type === "edit" ? "Edit invoice" : "Create invoice"}
        description={
          dialog?.type === "edit"
            ? `For ${dialog.invoice.teacherName}. They won't be emailed about the change.`
            : "The teacher is emailed as soon as you create it."
        }
        confirmLabel={dialog?.type === "edit" ? "Save changes" : "Create and send"}
        pending={pending}
        disabled={dialog?.type === "create" && !form.teacherId}
        error={error}
        onConfirm={save}
      >
        {dialog?.type === "create" && (
          <TeacherSelect
            label="Teacher"
            value={form.teacherId}
            onChange={(teacherId) => setForm({ ...form, teacherId })}
            teachers={teachers}
            emptyMessage="Invite a teacher to your store first."
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="invoice-month">Month</Label>
            <Input
              id="invoice-month"
              type="month"
              placeholder="YYYY-MM"
              required
              value={form.month}
              onChange={(event) => setForm({ ...form, month: event.target.value })}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="invoice-due">Due date</Label>
            <Input
              id="invoice-due"
              type="date"
              required
              value={form.dueDate}
              onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              className="mt-1"
            />
          </div>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Items</legend>
          {form.items.map((item, index) => (
            <div key={index} className="mt-2 flex items-center gap-2">
              <Input
                aria-label={`Item ${index + 1} description`}
                placeholder="Room rent"
                required
                value={item.description}
                onChange={(event) => setItem(index, { description: event.target.value })}
              />
              <Input
                aria-label={`Item ${index + 1} amount in dollars`}
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                required
                value={item.amount}
                onChange={(event) => setItem(index, { amount: event.target.value })}
                className="w-28 shrink-0"
              />
              {form.items.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Remove item ${index + 1}`}
                  onClick={() =>
                    setForm({
                      ...form,
                      items: form.items.filter((_, i) => i !== index),
                    })
                  }
                >
                  Remove
                </Button>
              )}
            </div>
          ))}
          <div className="mt-3 flex items-center justify-between">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setForm({
                  ...form,
                  items: [...form.items, { description: "", amount: "" }],
                })
              }
            >
              Add item
            </Button>
            <p className="text-sm font-semibold">Total: {formatCents(total)}</p>
          </div>
        </fieldset>
      </ConfirmDialog>

      {dialog?.type === "pay" && (
        <ConfirmDialog
          open
          onOpenChange={onOpenChange}
          title={`Mark ${dialog.invoice.invoiceNumber} as paid`}
          description={`${dialog.invoice.teacherName}, ${formatCents(dialog.invoice.total)}. You can't edit it afterwards.`}
          confirmLabel="Mark as paid"
          pending={pending}
          error={error}
          onConfirm={() =>
            update(
              dialog.invoice.id,
              { action: "pay", paymentMethod, paymentNotes: paymentNotes || undefined },
              "Invoice marked as paid",
            )
          }
        >
          <div>
            <Label htmlFor="payment-method">Payment method</Label>
            <Input
              id="payment-method"
              placeholder="Venmo, check, cash"
              required
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="payment-notes">Note (optional)</Label>
            <Input
              id="payment-notes"
              value={paymentNotes}
              onChange={(event) => setPaymentNotes(event.target.value)}
              className="mt-1"
            />
          </div>
        </ConfirmDialog>
      )}

      {dialog?.type === "cancel" && (
        <ConfirmDialog
          open
          onOpenChange={onOpenChange}
          title={`Cancel ${dialog.invoice.invoiceNumber}?`}
          description={`${dialog.invoice.teacherName} will no longer owe ${formatCents(dialog.invoice.total)}. This can't be undone.`}
          confirmLabel="Cancel invoice"
          destructive
          pending={pending}
          error={error}
          onConfirm={() =>
            update(dialog.invoice.id, { action: "cancel" }, "Invoice cancelled")
          }
        />
      )}
    </section>
  );
}
