import type { ReactNode } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";

export function ChecklistRows({ children }: { children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <ul className="divide-y">{children}</ul>
    </Card>
  );
}

interface ChecklistRowProps {
  href: string;
  title: string;
  description?: string | null;
  /** A short fact, such as "9 items" */
  detail?: string;
  /** Leave out when there's no progress to show */
  progress?: { completed: number; total: number };
  /** Shown after the link, such as a menu button */
  action?: ReactNode;
}

/** One checklist in a list, for teachers and students. */
export function ChecklistRow({
  href,
  title,
  description,
  detail,
  progress,
  action,
}: ChecklistRowProps) {
  return (
    <li className="flex items-center pr-2 transition-colors focus-within:bg-muted hover:bg-muted">
      <Link
        href={href}
        className="flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-x-6 gap-y-2 py-3 pl-4 pr-2 sm:flex-row sm:items-center sm:justify-between sm:pl-6"
      >
        <span className="min-w-0 sm:flex-1">
          <span className="block break-words font-medium text-foreground">
            {title}
          </span>
          {description && (
            <span className="block truncate text-sm text-muted-foreground">
              {description}
            </span>
          )}
        </span>
        {detail && (
          <span className="shrink-0 text-sm text-muted-foreground">{detail}</span>
        )}
        {progress && <Progress {...progress} />}
      </Link>
      {action ?? (
        <ChevronRight
          className="h-4 w-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      )}
    </li>
  );
}

export const isFinished = ({ completed, total }: { completed: number; total: number }) =>
  total > 0 && completed >= total;

function Progress({ completed, total }: { completed: number; total: number }) {
  if (isFinished({ completed, total })) {
    return (
      <span className="flex shrink-0 items-center gap-1.5 text-sm text-turquoise-700 sm:w-56">
        <Check className="h-4 w-4" aria-hidden="true" />
        Complete
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-3 sm:w-56">
      <span
        className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-200"
        aria-hidden="true"
      >
        <span
          className="block h-full rounded-full bg-turquoise-500"
          style={{ width: `${total > 0 ? (completed / total) * 100 : 0}%` }}
        />
      </span>
      <span className="w-14 text-right text-sm tabular-nums text-muted-foreground">
        {completed} of {total}
      </span>
    </span>
  );
}
