import type { Prisma } from "@prisma/client";
import { after } from "next/server";
import { deleteFileFromBlob } from "@/lib/blob-storage";

/**
 * Permanently deletes a student and their account. Lessons, schedule, progress
 * and checklists go with the profile. Invoices stay, with the student's name
 * and email saved on them. Returns the URLs of their lesson files: pass them to
 * deleteLessonFiles() once the transaction commits.
 */
export async function deleteStudent(
  tx: Prisma.TransactionClient,
  student: { id: string; userId: string; user: { name: string; email: string } },
): Promise<string[]> {
  const files = await tx.lessonAttachment.findMany({
    where: { lesson: { studentId: student.id } },
    select: { fileUrl: true },
  });
  await tx.invoice.updateMany({
    where: { studentId: student.id },
    data: {
      studentId: null,
      customFullName: student.user.name,
      customEmail: student.user.email,
    },
  });
  // MonthlyBilling blocks deletion of its student
  await tx.monthlyBilling.deleteMany({ where: { studentId: student.id } });
  await tx.verificationToken.deleteMany({
    where: { identifier: student.user.email },
  });
  await tx.user.delete({ where: { id: student.userId } });
  return files.map((file) => file.fileUrl);
}

/** Runs after the response. A failed deletion is logged by lib/blob-storage.ts. */
export function deleteLessonFiles(urls: string[]) {
  after(async () => {
    for (const url of urls) await deleteFileFromBlob(url);
  });
}
