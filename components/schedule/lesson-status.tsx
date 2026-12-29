import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface LessonStatusProps {
  lesson: { date: Date | string; duration: number; status: string };
  /** Null until the page knows the time */
  now: Date | null;
  className?: string;
}

/** Whether a booked lesson has been logged. Shows nothing before it starts. */
export function LessonStatus({ lesson, now, className }: LessonStatusProps) {
  const style = cn(
    "inline-flex shrink-0 items-center gap-1 text-xs font-medium",
    className,
  );

  if (lesson.status === "COMPLETED") {
    return (
      <span className={cn("text-muted-foreground", style)}>
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        Logged
      </span>
    );
  }
  if (lesson.status === "MISSED") {
    return <span className={cn("text-red-700", style)}>Missed</span>;
  }

  const start = new Date(lesson.date).getTime();
  if (!now || now.getTime() < start) return null;
  return now.getTime() < start + lesson.duration * 60_000 ? (
    <span className={cn("text-turquoise-700", style)}>In progress</span>
  ) : (
    <span className={cn("text-amber-800", style)}>Not logged</span>
  );
}
