"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InvoicedLessonsWarning } from "@/components/transfers/invoiced-lessons-warning";
import { useApiAction } from "@/hooks/use-api-action";
import { useInvoicedLessons } from "@/hooks/use-invoiced-lessons";

interface StudentActionsProps {
  student: { id: string; name: string; storeId: string | null };
  transferOffer: { id: string; toEmail: string } | null;
  canShareWithStore: boolean;
  /** Reloads the profile, which is fetched in the browser */
  onChange: () => void;
}

type OpenDialog = "transfer" | "share" | "delete" | null;

/** Transfer, share with store and delete, at the bottom of a student's profile. */
export function StudentActions({
  student,
  transferOffer,
  canShareWithStore,
  onChange,
}: StudentActionsProps) {
  const router = useRouter();
  const { run, pending, error, clearError } = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [toEmail, setToEmail] = useState("");
  const [sharesHistory, setSharesHistory] = useState(false);
  const invoiced = useInvoicedLessons<string>();

  const show = (next: OpenDialog) => {
    clearError();
    setDialog(next);
  };

  const openTransfer = () => {
    show("transfer");
    invoiced.load(`/api/students/${student.id}/transfer-preview`);
  };

  const sendOffer = async () => {
    const result = await run<{ emailSent: boolean }>("/api/student-transfers/offers", {
      body: { studentId: student.id, toEmail, sharesHistory },
      success: ({ emailSent }) =>
        emailSent
          ? `Request sent to ${toEmail}`
          : "The email couldn't be sent. Withdraw the request and try again.",
    });
    if (!result) return;
    show(null);
    onChange();
  };

  const withdrawOffer = async () => {
    const result = await run(`/api/student-transfers/offers/${transferOffer!.id}`, {
      method: "DELETE",
      success: "Transfer request withdrawn",
    });
    if (result) onChange();
  };

  const shareWithStore = async () => {
    const result = await run(`/api/students/${student.id}/share-with-store`, {
      success: `${student.name} is now a store student`,
    });
    if (!result) return;
    show(null);
    onChange();
  };

  const deleteStudent = async () => {
    const result = await run(`/api/students/${student.id}`, {
      method: "DELETE",
      success: `${student.name} was deleted`,
    });
    if (result) router.push("/students");
  };

  const onOpenChange = (open: boolean) => !open && show(null);

  return (
    <Card className="p-6">
      <h3 className="text-lg font-semibold">Manage student</h3>

      {transferOffer && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted p-3 text-sm">
          <p>
            Waiting for <strong className="break-all">{transferOffer.toEmail}</strong>{" "}
            to accept {student.name}.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={withdrawOffer}
          >
            Withdraw request
          </Button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!transferOffer && (
          <Button variant="outline" onClick={openTransfer}>
            Transfer to another teacher
          </Button>
        )}
        {canShareWithStore && (
          <Button variant="outline" onClick={() => show("share")}>
            Share with store
          </Button>
        )}
        {!student.storeId && (
          <Button variant="destructive" onClick={() => show("delete")}>
            Delete student
          </Button>
        )}
      </div>
      {student.storeId && (
        <p className="mt-3 text-sm text-muted-foreground">
          This is a store student. They can move to another teacher in the store,
          and only the store owner can delete them.
        </p>
      )}

      <ConfirmDialog
        open={dialog === "transfer"}
        onOpenChange={onOpenChange}
        title={`Transfer ${student.name}`}
        description="The other teacher has 7 days to accept. Nothing changes until they do. Then your future lessons and weekly times with this student are cancelled."
        confirmLabel="Send request"
        pending={pending}
        disabled={!toEmail.trim() || !invoiced.ready}
        error={error ?? invoiced.loadError}
        onConfirm={sendOffer}
      >
        <div>
          <Label htmlFor="transfer-email">Other teacher&apos;s email</Label>
          <Input
            id="transfer-email"
            type="email"
            required
            value={toEmail}
            onChange={(event) => setToEmail(event.target.value)}
            className="mt-1"
          />
        </div>
        <div className="flex items-start gap-2">
          <Checkbox
            id="share-history"
            checked={sharesHistory}
            onCheckedChange={(checked) => setSharesHistory(checked === true)}
            className="mt-0.5"
          />
          <Label htmlFor="share-history" className="leading-normal">
            Let them read my past lesson notes, files and links for this student
          </Label>
        </div>
        <InvoicedLessonsWarning lessons={[{ dates: invoiced.lessons }]} />
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "share"}
        onOpenChange={onOpenChange}
        title={`Share ${student.name} with your store`}
        description="The store owner will see their name, contact details and lesson count, and can move them to another teacher. You can't undo this yourself. Your lesson notes and invoices stay private."
        confirmLabel="Share with store"
        pending={pending}
        error={error}
        onConfirm={shareWithStore}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={onOpenChange}
        title={`Delete ${student.name}?`}
        description={`This permanently deletes ${student.name}'s account, lessons, schedule and progress. Your invoices for them are kept. This can't be undone.`}
        confirmLabel="Delete student"
        destructive
        pending={pending}
        error={error}
        onConfirm={deleteStudent}
      />
    </Card>
  );
}
