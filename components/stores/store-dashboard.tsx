"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TeacherSelect } from "@/components/stores/teacher-select";
import { InvoicedLessonsWarning } from "@/components/transfers/invoiced-lessons-warning";
import { useApiAction } from "@/hooks/use-api-action";
import { useInvoicedLessons } from "@/hooks/use-invoiced-lessons";
import type { StoreOverview } from "@/lib/store-data";

type Teacher = StoreOverview["teachers"][number];
type Student = StoreOverview["students"][number];
type InvoicedLessons = { studentName: string; dates: string[] };

type OpenDialog =
  | { type: "move" }
  | { type: "remove" | "finish"; teacher: Teacher }
  | { type: "delete"; student: Student };

/** Store owner's page for teachers, invitations and store students. */
export function StoreDashboard({ teachers, students, invitations }: StoreOverview) {
  const { run, pending, error, clearError } = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [toTeacherId, setToTeacherId] = useState("");
  const invoiced = useInvoicedLessons<InvoicedLessons>();

  const show = (next: OpenDialog | null) => {
    clearError();
    setDialog(next);
  };
  const onOpenChange = (open: boolean) => !open && show(null);

  const invite = async (email: string) => {
    const result = await run<{ emailSent: boolean }>("/api/store/invitations", {
      body: { email },
      success: ({ emailSent }) =>
        emailSent
          ? `Invitation sent to ${email}`
          : "The email couldn't be sent. Use Resend to try again.",
    });
    return result !== null;
  };

  const selected = students.filter((student) => selectedIds.includes(student.id));
  const moving = selected.map(({ id, teacherId }) => ({
    studentId: id,
    fromTeacherId: teacherId,
  }));

  const openMove = () => {
    setToTeacherId("");
    show({ type: "move" });
    invoiced.load("/api/store/transfers/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ students: moving }),
    });
  };

  const move = async () => {
    const result = await run("/api/store/transfers", {
      body: { students: moving, toTeacherId },
      success: "Students moved",
    });
    if (!result) return;
    setSelectedIds([]);
    show(null);
  };

  const act = async (url: string, method: "PATCH" | "DELETE", success: string) => {
    if (await run(url, { method, success })) show(null);
  };

  const toggle = (id: string, checked: boolean) =>
    setSelectedIds((ids) =>
      checked ? [...ids, id] : ids.filter((current) => current !== id),
    );

  return (
    <div className="space-y-8">
      <section aria-labelledby="teachers-heading">
        <h2 id="teachers-heading" className="mb-3 text-xl font-semibold">
          Teachers
        </h2>
        <ul className="grid gap-4 lg:grid-cols-2">
          {teachers.map((teacher) => (
            <li key={teacher.teacherId}>
              <Card className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">{teacher.name}</h3>
                  <Badge variant="outline">
                    {teacher.role === "OWNER"
                      ? "Owner"
                      : teacher.status === "LEAVING"
                        ? "Leaving"
                        : teacher.isActive
                          ? "Active"
                          : "Account inactive"}
                  </Badge>
                </div>
                <p className="mt-1 break-all text-sm text-muted-foreground">
                  {teacher.email}
                </p>
                {teacher.phoneNumber && (
                  <p className="text-sm text-muted-foreground">{teacher.phoneNumber}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  Store students: {teacher.studentCount}
                </p>
                {teacher.status === "LEAVING" && teacher.studentCount > 0 && (
                  <p className="mt-2 text-sm text-amber-800">
                    Move their students below before you finish their departure.
                  </p>
                )}
                {teacher.role === "TEACHER" && (
                  <div className="mt-3">
                    {teacher.status === "LEAVING" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={teacher.studentCount > 0}
                        onClick={() => show({ type: "finish", teacher })}
                      >
                        Finish departure
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => show({ type: "remove", teacher })}
                      >
                        Remove from store
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>

        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await invite(inviteEmail)) setInviteEmail("");
          }}
        >
          <div className="w-full sm:w-72">
            <Label htmlFor="invite-email">Invite a teacher by email</Label>
            <Input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              className="mt-1"
            />
          </div>
          <Button type="submit" disabled={pending}>
            Send invitation
          </Button>
        </form>

        {invitations.length > 0 && (
          <ul aria-label="Pending invitations" className="mt-4 space-y-2">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm"
              >
                <span className="break-all">
                  {invitation.email}{" "}
                  <span className="text-muted-foreground">
                    {invitation.expires < new Date()
                      ? "(expired)"
                      : "(waiting for a reply)"}
                  </span>
                </span>
                <span className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => invite(invitation.email)}
                    aria-label={`Resend invitation to ${invitation.email}`}
                  >
                    Resend
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={pending}
                    onClick={() =>
                      act(
                        `/api/store/invitations/${invitation.id}`,
                        "DELETE",
                        "Invitation withdrawn",
                      )
                    }
                    aria-label={`Withdraw invitation to ${invitation.email}`}
                  >
                    Withdraw
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="students-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="students-heading" className="text-xl font-semibold">
            Store students
          </h2>
          <Button
            variant="outline"
            disabled={selected.length === 0}
            onClick={openMove}
          >
            Move selected ({selected.length})
          </Button>
        </div>

        {students.length === 0 && (
          <Card className="p-8 text-center text-muted-foreground">
            No store students yet. Teachers add them, or share their existing ones.
          </Card>
        )}
        {teachers
          .filter((teacher) => teacher.studentCount > 0)
          .map((teacher) => (
            <div key={teacher.teacherId} className="mb-6">
              <h3 className="mb-2 text-sm font-medium text-muted-foreground">
                {teacher.name}
                {teacher.status === "LEAVING" && " (leaving)"}
              </h3>
              <ul className="space-y-2">
                {students
                  .filter((student) => student.teacherId === teacher.teacherId)
                  .map((student) => (
                    <li key={student.id}>
                      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <Checkbox
                            checked={selectedIds.includes(student.id)}
                            onCheckedChange={(checked) =>
                              toggle(student.id, checked === true)
                            }
                            aria-label={`Select ${student.name}`}
                            className="mt-1"
                          />
                          <div className="min-w-0 text-sm text-muted-foreground">
                            <p className="font-medium text-foreground">
                              {student.name}
                              {!student.isActive && " (inactive)"}
                            </p>
                            <p className="break-all">
                              {[student.email, student.phoneNumber]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            {student.parentEmail && (
                              <p className="break-all">
                                Parent: {student.parentEmail}
                              </p>
                            )}
                            <p>Completed lessons: {student.completedLessons}</p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            aria-label={`${student.isActive ? "Deactivate" : "Reactivate"} ${student.name}`}
                            onClick={() =>
                              run(`/api/store/students/${student.id}`, {
                                method: "PATCH",
                                body: { isActive: !student.isActive },
                                success: `${student.name} is now ${student.isActive ? "inactive" : "active"}`,
                              })
                            }
                          >
                            {student.isActive ? "Deactivate" : "Reactivate"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            aria-label={`Delete ${student.name}`}
                            onClick={() => show({ type: "delete", student })}
                          >
                            Delete
                          </Button>
                        </div>
                      </Card>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
      </section>

      <ConfirmDialog
        open={dialog?.type === "move"}
        onOpenChange={onOpenChange}
        title="Move students"
        description={`${selected.map((student) => student.name).join(", ")}: future lessons and weekly times with their current teacher will be cancelled. The students and teachers will be emailed.`}
        confirmLabel="Move students"
        pending={pending}
        disabled={!toTeacherId || !invoiced.ready}
        error={error ?? invoiced.loadError}
        onConfirm={move}
      >
        <TeacherSelect
          label="New teacher"
          value={toTeacherId}
          onChange={setToTeacherId}
          teachers={teachers.filter(
            (teacher) =>
              teacher.isActive &&
              teacher.status === "ACTIVE" &&
              !selected.some((student) => student.teacherId === teacher.teacherId),
          )}
          emptyMessage="No other active teacher can take all of these students."
        />
        <InvoicedLessonsWarning lessons={invoiced.lessons} />
      </ConfirmDialog>

      {(dialog?.type === "remove" || dialog?.type === "finish") && (
        <ConfirmDialog
          open
          onOpenChange={onOpenChange}
          title={
            dialog.type === "remove"
              ? `Remove ${dialog.teacher.name}?`
              : `Finish ${dialog.teacher.name}'s departure?`
          }
          description={
            dialog.type === "remove"
              ? "They'll be marked as leaving and keep teaching until you've moved all their store students. This can't be undone, but you can invite them again later."
              : "They'll leave the store. They keep their account, private students and past records."
          }
          confirmLabel={dialog.type === "remove" ? "Start removal" : "Finish departure"}
          destructive
          pending={pending}
          error={error}
          onConfirm={() =>
            act(
              `/api/store/teachers/${dialog.teacher.teacherId}`,
              dialog.type === "remove" ? "PATCH" : "DELETE",
              dialog.type === "remove"
                ? `${dialog.teacher.name} is marked as leaving`
                : `${dialog.teacher.name} has left the store`,
            )
          }
        />
      )}

      {dialog?.type === "delete" && (
        <ConfirmDialog
          open
          onOpenChange={onOpenChange}
          title={`Delete ${dialog.student.name}?`}
          description="This permanently deletes the student's account, lessons, schedule and progress. Their teacher's invoices are kept. This can't be undone."
          confirmLabel="Delete student"
          destructive
          pending={pending}
          error={error}
          onConfirm={() => {
            toggle(dialog.student.id, false);
            act(
              `/api/store/students/${dialog.student.id}`,
              "DELETE",
              `${dialog.student.name} was deleted`,
            );
          }}
        />
      )}
    </div>
  );
}
