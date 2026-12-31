/**
 * @fileoverview Record-level ownership checks shared by API routes.
 *
 * Being logged in as a TEACHER or STUDENT says nothing about *whose* records a
 * user may touch. Routes that load a record by ID must also check it here.
 */

import type { Session } from "next-auth";
import { prisma } from "@/lib/db";
import { getSharedHistory } from "@/lib/student-transfer";

type SessionUser = Session["user"];

/** True when the user is the teacher identified by this TeacherProfile ID. */
export function isOwnTeacherProfile(
  user: SessionUser,
  teacherId: string,
): boolean {
  return user.role === "TEACHER" && user.teacherProfile?.id === teacherId;
}

/** The lesson's teacher and its student may access it. */
export function canAccessLesson(
  user: SessionUser,
  lesson: { teacherId: string; studentId: string },
): boolean {
  return (
    isOwnTeacherProfile(user, lesson.teacherId) ||
    (user.role === "STUDENT" && user.studentProfile?.id === lesson.studentId)
  );
}

/** The teacher who sent it, the student it's for, and the platform admin. */
export function canAccessInvoice(
  user: SessionUser,
  invoice: { teacherId: string; studentId: string | null },
): boolean {
  return (
    user.role === "ADMIN" ||
    isOwnTeacherProfile(user, invoice.teacherId) ||
    (user.role === "STUDENT" &&
      invoice.studentId !== null &&
      user.studentProfile?.id === invoice.studentId)
  );
}

/** True when the student is currently assigned to the teacher. */
export async function isStudentOfTeacher(
  studentId: string,
  teacherId: string,
): Promise<boolean> {
  const student = await prisma.studentProfile.findFirst({
    where: { id: studentId, teacherId },
    select: { id: true },
  });
  return student !== null;
}

/**
 * Confirms, inside a transaction, that the student still has this teacher, and
 * keeps it true until the transaction ends. Call it before writing anything to
 * the student's schedule: isStudentOfTeacher() can be out of date by then.
 *
 * It rewrites the row with the same value instead of only locking it. A transfer
 * works from a snapshot, so after waiting for a lock it wouldn't see the new
 * lessons. A rewritten row makes Postgres reject the transfer instead.
 */
export async function holdStudentAssignment(
  tx: Pick<typeof prisma, "$executeRaw">,
  studentId: string,
  teacherId: string,
): Promise<boolean> {
  const count = await tx.$executeRaw`
    UPDATE "StudentProfile" SET "teacherId" = "teacherId"
    WHERE "id" = ${studentId} AND "teacherId" = ${teacherId}`;
  return count === 1;
}

/**
 * Content a teacher shares with their students (library items, curriculums).
 * The student's assignment is read from the database because the session copy
 * can be days old, and students can change teachers.
 */
export async function canAccessTeacherContent(
  user: SessionUser,
  teacherId: string,
): Promise<boolean> {
  if (isOwnTeacherProfile(user, teacherId)) return true;
  if (user.role !== "STUDENT" || !user.studentProfile?.id) return false;
  return isStudentOfTeacher(user.studentProfile.id, teacherId);
}

/**
 * Read-only access for a student's current teacher to lessons the previous
 * teacher chose to share. Never use this to allow changes.
 */
export async function canReadSharedLesson(
  user: SessionUser,
  lesson: { teacherId: string; studentId: string; date: Date },
): Promise<boolean> {
  if (user.role !== "TEACHER" || !user.teacherProfile?.id) return false;
  const shared = await getSharedHistory(
    lesson.studentId,
    user.teacherProfile.id,
  );
  return (
    shared !== null &&
    shared.fromTeacherId === lesson.teacherId &&
    lesson.date <= shared.until
  );
}
