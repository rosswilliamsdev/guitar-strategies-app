"use client";

import { WeeklyLessonDisplay } from "@/components/scheduling/WeeklyLessonDisplay";
import { LessonCancellationCard } from "@/components/scheduling/LessonCancellationCard";
import { SlotWithDetails } from "@/types";

interface SchedulingClientProps {
  teacherName: string;
  recurringSlots: SlotWithDetails[];
  studentId: string;
  timezone: string;
}

export function SchedulingClient({
  teacherName,
  recurringSlots,
  studentId,
  timezone,
}: SchedulingClientProps) {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Scheduling</h1>
          <p className="text-muted-foreground mt-2">
            View your schedule and cancel lessons
          </p>
        </div>

        {/* Weekly Lesson Time Display and Cancellation */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <WeeklyLessonDisplay
            recurringSlots={recurringSlots}
            teacherName={teacherName}
          />
          <LessonCancellationCard
            // Reload the list when weekly slots change
            key={recurringSlots.map((slot) => slot.id).join()}
            studentId={studentId}
            timezone={timezone}
          />
        </div>
      </div>
    </div>
  );
}
