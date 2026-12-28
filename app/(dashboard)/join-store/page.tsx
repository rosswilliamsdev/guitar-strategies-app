import { Card } from "@/components/ui/card";
import { RespondForm } from "@/components/transfers/respond-form";
import { getInvitationForTeacher } from "@/lib/store-invitations";
import { requireTeacherPage, resultOrMessage } from "@/lib/teacher-page";

export const metadata = { title: "Join a store" };

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function JoinStorePage({ searchParams }: PageProps) {
  const { token = "" } = await searchParams;
  const { teacherId } = await requireTeacherPage();
  const { result: invitation, message } = await resultOrMessage(
    getInvitationForTeacher(token, teacherId),
  );

  return (
    <div className="mx-auto max-w-xl p-6">
      <Card className="p-6">
        <h1 className="text-2xl font-semibold">Join a store</h1>
        {invitation ? (
          <>
            <p className="mt-3">
              <strong>{invitation.store.name}</strong> has invited you to join as
              a teacher.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Your current students stay private.</li>
              <li>
                The store owner sees the names, contact details and lesson counts
                of store students, and can move them to other teachers.
              </li>
              <li>
                The store owner never sees your lesson notes, student invoices or
                earnings.
              </li>
              <li>You keep billing your students. The store can bill you.</li>
            </ul>
            <RespondForm
              url="/api/store-membership/respond"
              token={token}
              acceptLabel="Join store"
              successMessage={`You joined ${invitation.store.name}`}
              acceptedPath="/settings"
            />
          </>
        ) : (
          <p className="mt-3">{message}</p>
        )}
      </Card>
    </div>
  );
}
