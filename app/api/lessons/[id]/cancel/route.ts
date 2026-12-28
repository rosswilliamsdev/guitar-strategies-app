import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canCancelLesson } from "@/lib/lesson-cleanup";
import { sendEmail, checkEmailPreference } from "@/lib/email";
import { renderEmailWithFallback } from "@/lib/email-templates";
import { apiLog, emailLog } from "@/lib/logger";
import { invalidateLessonCache } from "@/lib/cache";
import { formatDateInTimezone, formatTimeInTimezone } from "@/lib/utils";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: lessonId } = await params;
    const body = await request.json();
    const { reason } = body;

    // Get the lesson to check permissions and current status
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        teacher: {
          include: {
            user: true,
          },
        },
        student: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!lesson) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    // Check permissions - only teacher or admin can cancel
    const userRole = session.user.role;
    const isTeacher =
      userRole === "TEACHER" &&
      lesson.teacherId === session.user.teacherProfile?.id;
    const isAdmin = userRole === "ADMIN";

    if (!isTeacher && !isAdmin) {
      return NextResponse.json(
        {
          error: "Only teachers and admins can cancel lessons",
        },
        { status: 403 }
      );
    }

    // Check if lesson can be cancelled
    const cancellationCheck = canCancelLesson(lesson.date, lesson.status, 2);
    if (!cancellationCheck.canCancel) {
      return NextResponse.json(
        {
          error: cancellationCheck.reason,
        },
        { status: 400 }
      );
    }

    // Cancel the lesson
    const cancelledLesson = await prisma.lesson.update({
      where: { id: lessonId },
      data: {
        status: "CANCELLED",
        // Keep any notes the teacher prepared
        notes:
          lesson.notes ||
          (reason ? `Cancelled: ${reason}` : "Cancelled by teacher"),
        version: { increment: 1 },
      },
    });

    await invalidateLessonCache(lesson.id, lesson.teacherId, lesson.studentId);
    revalidatePath("/schedule");
    revalidatePath("/dashboard");

    // Get teacher's timezone for formatting
    const teacherTimezone = lesson.teacher.timezone || "America/Chicago";

    // Prepare email data (format dates in teacher's timezone)
    const lessonDate = formatDateInTimezone(lesson.date, teacherTimezone);
    const lessonTime = formatTimeInTimezone(lesson.date, teacherTimezone);

    // Send cancellation email to student with preference checking
    if (lesson.student.user.email && lesson.student.user.id) {
      const shouldSendToStudent = await checkEmailPreference(
        lesson.student.user.id,
        "LESSON_CANCELLATION"
      );

      if (shouldSendToStudent) {
        // Send email asynchronously (non-blocking)
        renderEmailWithFallback("LESSON_CANCELLATION", {
          studentName: lesson.student.user.name || "Student",
          teacherName: lesson.teacher.user.name || "Teacher",
          lessonDate,
          lessonTime,
        })
          .then((emailTemplate) =>
            sendEmail({
              to: lesson.student.user.email!,
              subject: emailTemplate.subject,
              html: emailTemplate.html,
            })
          )
          .then((emailSent) => {
            if (emailSent) {
              emailLog.info("Cancellation email sent to student", {
                studentEmail: lesson.student.user.email,
                lessonDate,
              });
            }
          })
          .catch((error) => {
            emailLog.error("Failed to send cancellation email to student", {
              error: error instanceof Error ? error.message : String(error),
              studentEmail: lesson.student.user.email,
            });
          });
      } else {
        emailLog.info("Cancellation email not sent - student opted out", {
          studentEmail: lesson.student.user.email,
        });
      }
    }

    // Send cancellation confirmation to teacher with preference checking
    if (lesson.teacher.user.email && lesson.teacher.user.id) {
      const shouldSendToTeacher = await checkEmailPreference(
        lesson.teacher.user.id,
        "LESSON_CANCELLATION"
      );

      if (shouldSendToTeacher) {
        // Send email asynchronously (non-blocking)
        renderEmailWithFallback("LESSON_CANCELLATION", {
          studentName: lesson.teacher.user.name || "Teacher",
          teacherName: lesson.student.user.name || "Student",
          lessonDate,
          lessonTime,
        })
          .then((emailTemplate) =>
            sendEmail({
              to: lesson.teacher.user.email!,
              subject: `Lesson Cancellation Confirmation - ${lessonDate}`,
              html: emailTemplate.html,
            })
          )
          .then((emailSent) => {
            if (emailSent) {
              emailLog.info("Cancellation confirmation sent to teacher", {
                teacherEmail: lesson.teacher.user.email,
                lessonDate,
              });
            }
          })
          .catch((error) => {
            emailLog.error(
              "Failed to send cancellation confirmation to teacher",
              {
                error: error instanceof Error ? error.message : String(error),
                teacherEmail: lesson.teacher.user.email,
              }
            );
          });
      } else {
        emailLog.info(
          "Cancellation confirmation not sent - teacher opted out",
          {
            teacherEmail: lesson.teacher.user.email,
          }
        );
      }
    }

    return NextResponse.json({
      success: true,
      lesson: cancelledLesson,
      message: "Lesson cancelled successfully",
    });
  } catch (error) {
    apiLog.error("Error cancelling lesson:", {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
