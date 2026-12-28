import { format } from "date-fns";

interface InvoicedLessonsWarningProps {
  lessons: { studentName?: string; dates: string[] }[];
}

/** Warns that a transfer cancels lessons that are already on an invoice. */
export function InvoicedLessonsWarning({ lessons }: InvoicedLessonsWarningProps) {
  if (lessons.every(({ dates }) => dates.length === 0)) return null;
  return (
    <div
      role="alert"
      className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
    >
      <p className="font-medium">These cancelled lessons were already invoiced:</p>
      <ul className="mt-1 list-disc pl-5">
        {lessons.map(({ studentName, dates }, index) => (
          <li key={index}>
            {studentName && `${studentName}: `}
            {dates.map((date) => format(new Date(date), "MMM d")).join(", ")}
          </li>
        ))}
      </ul>
      <p className="mt-1">
        If they were paid for, the current teacher must settle any refund with
        the student.
      </p>
    </div>
  );
}
