"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { User, Calendar, Clock, AlertTriangle } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { canLogNow } from "@/lib/schedule-layout";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";

interface UpcomingLesson {
  id: string;
  date: Date | string; // Can be Date object or ISO string from serialization
  duration: number;
  status: string;
  student: {
    id: string;
    user: {
      name: string;
      email: string;
    };
  };
}

interface LessonManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  lesson: UpcomingLesson;
  onUpdate: () => void;
  timezone: string;
}

export function LessonManagementModal({
  isOpen,
  onClose,
  lesson,
  onUpdate,
  timezone,
}: LessonManagementModalProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const handleCancelLesson = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/lessons/${lesson.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: "Cancelled by teacher",
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to cancel lesson");
      }

      toast.success("Lesson cancelled successfully");
      onUpdate();
      onClose();
    } catch (error) {
      console.error("Error cancelling lesson:", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to cancel lesson. Please try again.";
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const isLessonCancelled = lesson.status === "CANCELLED";
  const isLessonCompleted = lesson.status === "COMPLETED";
  const isReadyToLog = canLogNow(lesson, timezone, new Date());

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Lesson Management
          </DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-6">
          {/* Lesson Details Card */}
          <Card className="p-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <User className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 break-words font-medium">
                    {lesson.student.user.name}
                  </span>
                </div>
                <Badge
                  className={`${
                    isLessonCancelled
                      ? "bg-red-100 text-red-700 border-red-200"
                      : isLessonCompleted
                      ? "bg-green-100 text-green-700 border-green-200"
                      : "bg-blue-100 text-blue-700 border-blue-200"
                  }`}
                >
                  {lesson.status}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {formatInTimeZone(
                    lesson.date,
                    timezone,
                    "EEEE, MMMM d, yyyy",
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  {formatInTimeZone(lesson.date, timezone, "h:mm a")} (
                  {lesson.duration} min)
                </div>
              </div>

              <div className="break-words text-sm">
                <span className="text-muted-foreground">Student Email: </span>
                <span>{lesson.student.user.email}</span>
              </div>
            </div>
          </Card>

          {/* Action Buttons, with the main one first on phones */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {isLessonCompleted ? (
              <Button asChild>
                <Link href={`/lessons/${lesson.id}`}>View Lesson</Link>
              </Button>
            ) : (
              !isLessonCancelled && (
                <Button asChild variant={isReadyToLog ? "primary" : "outline"}>
                  <Link href={`/lessons/new?studentId=${lesson.student.id}`}>
                    {isReadyToLog ? "Log Lesson" : "New Lesson"}
                  </Link>
                </Button>
              )
            )}
            <Button asChild variant="outline">
              <Link href={`/students/${lesson.student.id}`}>
                <User />
                View Profile
              </Link>
            </Button>
            {!isLessonCancelled && !isLessonCompleted && (
              <Button
                variant="secondary"
                onClick={() => setShowCancelConfirm(true)}
                className="text-red-600 hover:text-red-700"
              >
                <AlertTriangle />
                Cancel Lesson
              </Button>
            )}
          </div>

          {/* Cancel Confirmation */}
          {showCancelConfirm && (
            <Card className="p-4 border-red-200 bg-red-50">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-600" />
                  <h3 className="font-medium text-red-900">Cancel Lesson</h3>
                </div>
                <p className="text-sm text-red-700">
                  Are you sure you want to cancel this lesson? This action
                  cannot be undone. The student will need to be notified of the
                  cancellation.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => setShowCancelConfirm(false)}
                  >
                    Keep Lesson
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={handleCancelLesson}
                    disabled={isLoading}
                  >
                    {isLoading ? "Cancelling..." : "Cancel Lesson"}
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
