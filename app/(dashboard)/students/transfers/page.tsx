import Link from "next/link";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ShareHistorySwitch } from "@/components/transfers/share-history-switch";
import { prisma } from "@/lib/db";
import { requireTeacherPage } from "@/lib/teacher-page";

export const metadata = { title: "Past transfers" };

export default async function TransfersPage() {
  const { teacherId } = await requireTeacherPage();
  const transfers = await prisma.studentTransfer.findMany({
    where: { fromTeacherId: teacherId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      sharesHistory: true,
      toTeacher: { select: { user: { select: { name: true } } } },
      student: {
        select: {
          user: { select: { name: true } },
          transfers: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="mb-2 text-3xl font-bold">Past transfers</h1>
          <p className="text-muted-foreground">
            Students who moved from you to another teacher. You decide whether
            their new teacher can read your lesson notes.
          </p>
        </div>
        <Link href="/students">
          <Button variant="outline">Back to students</Button>
        </Link>
      </div>

      {transfers.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          You haven&apos;t transferred any students.
        </Card>
      ) : (
        <ul className="space-y-3">
          {transfers.map((transfer) => (
            <li key={transfer.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">{transfer.student.user.name}</p>
                  <p className="text-sm text-muted-foreground">
                    To {transfer.toTeacher.user.name} on{" "}
                    {format(transfer.createdAt, "MMMM d, yyyy")}
                  </p>
                </div>
                {transfer.student.transfers[0].id === transfer.id ? (
                  <ShareHistorySwitch
                    transferId={transfer.id}
                    initialValue={transfer.sharesHistory}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Has since moved again. Notes aren&apos;t shared.
                  </p>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
