import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { formatDateInTimezone, formatTimeInTimezone } from "@/lib/utils";
import {
  createSuccessResponse,
  createAuthErrorResponse,
  createForbiddenResponse,
  createNotFoundResponse,
  createErrorResponse,
  createInternalErrorResponse,
  createValidationErrorResponse,
} from "@/lib/api-responses";
import { sendEmail, checkEmailPreference } from "@/lib/email";
import { renderEmailWithFallback } from "@/lib/email-templates";
import { emailLog } from "@/lib/logger";
import { isOwnTeacherProfile } from "@/lib/ownership";
import { bookLesson, BookingError } from "@/lib/scheduler";
import { getDayOfWeek, getLocalDay } from "@/lib/schedule-time";
import { invalidateLessonCache } from "@/lib/cache";

const bookForStudentSchema = z.object({
  teacherId: z.string(),
  studentId: z.string(),
  date: z.string().datetime(),
  duration: z.union([z.literal(30), z.literal(60)]),
  type: z.enum(["single", "recurring"]),
  indefinite: z.boolean().optional(), // For truly indefinite recurring lessons
});

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "TEACHER") {
      return createAuthErrorResponse("Teacher access required");
    }

    const body = await request.json();
    const validatedData = bookForStudentSchema.parse(body);

    if (!isOwnTeacherProfile(session.user, validatedData.teacherId)) {
      return createForbiddenResponse("You can only book your own lessons");
    }

    // Verify the teacher owns this student
    const student = await prisma.studentProfile.findFirst({
      where: {
        id: validatedData.studentId,
        teacherId: validatedData.teacherId,
      },
    });

    if (!student) {
      return createNotFoundResponse("Student or student assignment");
    }

    // Get teacher's timezone
    const teacher = await prisma.teacherProfile.findUnique({
      where: { id: validatedData.teacherId },
      select: { timezone: true },
    });

    const teacherTimezone = teacher?.timezone || "America/Chicago";

    const lessonDateUTC = new Date(validatedData.date);

    const result = await bookLesson({
      teacherId: validatedData.teacherId,
      studentId: validatedData.studentId,
      date: lessonDateUTC,
      duration: validatedData.duration,
      type: validatedData.type,
    });

    await invalidateLessonCache(
      result.type === "single" ? result.lesson.id : result.firstLesson.id,
      validatedData.teacherId,
      validatedData.studentId,
    );

    // Get student and teacher user details for email notification
    const studentUser = await prisma.user.findUnique({
      where: { id: student.userId },
      select: { id: true, email: true, name: true },
    });

    const teacherUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true },
    });

    // Format dates for email in teacher's timezone
    const lessonDate = formatDateInTimezone(lessonDateUTC, teacherTimezone);
    const lessonTime = formatTimeInTimezone(lessonDateUTC, teacherTimezone);

    // Get day of week name for recurring lessons (e.g., "Monday", "Tuesday")
    const dayOfWeekNames = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    const lessonDayOfWeek = dayOfWeekNames[
      getDayOfWeek(getLocalDay(lessonDateUTC, teacherTimezone))
    ];

    // Send confirmation email asynchronously (non-blocking)
    if (studentUser?.email && studentUser.id) {
      // Determine email type based on booking type
      const emailType =
        validatedData.type === "recurring"
          ? "LESSON_BOOKING_RECURRING"
          : "LESSON_BOOKING";

      // Check if student has opted-in to lesson booking emails
      const shouldSend = await checkEmailPreference(studentUser.id, emailType);

      if (shouldSend) {
        // Prepare email variables
        const emailVariables: Record<string, string | number> = {
          studentName: studentUser.name || "Student",
          teacherName: teacherUser?.name || "Your Teacher",
          lessonDate,
          lessonTime,
          duration: validatedData.duration,
        };

        // Add day of week for recurring lessons
        if (validatedData.type === "recurring") {
          emailVariables.lessonDayOfWeek = lessonDayOfWeek;
        }

        // Send email asynchronously (don't await, don't block response)
        renderEmailWithFallback(emailType, emailVariables)
          .then((emailTemplate) =>
            sendEmail({
              to: studentUser.email!,
              subject: emailTemplate.subject,
              html: emailTemplate.html,
            }),
          )
          .then((emailSent) => {
            if (emailSent) {
              emailLog.info("Lesson booking confirmation sent", {
                studentEmail: studentUser.email,
                lessonType: validatedData.type,
                lessonDate,
              });
            }
          })
          .catch((emailError) => {
            emailLog.error("Failed to send booking confirmation", {
              error:
                emailError instanceof Error
                  ? emailError.message
                  : String(emailError),
              studentEmail: studentUser.email,
            });
            // Don't fail the booking if email fails
          });
      } else {
        emailLog.info("Booking confirmation not sent - user opted out", {
          studentEmail: studentUser.email,
          emailType: "LESSON_BOOKING",
        });
      }
    }

    // Handle successful transaction result
    if (result.type === "single") {
      return createSuccessResponse(
        result.lesson,
        "Single lesson created successfully",
      );
    } else {
      return createSuccessResponse(
        {
          recurringSlot: result.recurringSlot,
          firstLesson: result.firstLesson,
        },
        "Created indefinite recurring lesson",
      );
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return createValidationErrorResponse(error);
    }
    if (error instanceof BookingError) {
      return createErrorResponse(error.message, error.status);
    }
    return createInternalErrorResponse(
      "Failed to book lesson. Please try again.",
      error,
    );
  }
}
