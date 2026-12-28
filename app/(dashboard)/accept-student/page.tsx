import { Card } from "@/components/ui/card";
import { RespondForm } from "@/components/transfers/respond-form";
import { requireTeacherPage, resultOrMessage } from "@/lib/teacher-page";
import { getOfferForRecipient } from "@/lib/transfer-offers";

export const metadata = { title: "Student transfer" };

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function AcceptStudentPage({ searchParams }: PageProps) {
  const { token = "" } = await searchParams;
  const { teacherId } = await requireTeacherPage();
  const { result: offer, message } = await resultOrMessage(
    getOfferForRecipient(token, teacherId),
  );

  return (
    <div className="mx-auto max-w-xl p-6">
      <Card className="p-6">
        <h1 className="text-2xl font-semibold">Student transfer</h1>
        {offer ? (
          <>
            <p className="mt-3">
              <strong>{offer.fromTeacher.user.name}</strong> would like you to
              take over teaching <strong>{offer.student.user.name}</strong> (
              {offer.student.instrument}).
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              If you accept, they become your student and their current schedule
              ends, so you&apos;ll need to book new times.{" "}
              {offer.sharesHistory
                ? "You'll be able to read their past lesson notes."
                : "Their past lesson notes aren't being shared."}
            </p>
            <RespondForm
              url="/api/student-transfers/offers/respond"
              token={token}
              acceptLabel="Accept student"
              successMessage={`${offer.student.user.name} is now your student`}
              acceptedPath="/students"
            />
          </>
        ) : (
          <p className="mt-3">{message}</p>
        )}
      </Card>
    </div>
  );
}
