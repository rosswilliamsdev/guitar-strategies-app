import { createHash, randomBytes } from "crypto";
import { addDays } from "date-fns";
import { prisma } from "@/lib/db";

const VALID_DAYS = 7;

/** Only the hash is stored, so a database leak doesn't expose working links. */
export const hashInviteToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export function createInviteToken() {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: hashInviteToken(token),
    expires: addDays(new Date(), VALID_DAYS),
  };
}

export const isSameEmail = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Prisma filter for an email in any letter case. It becomes an ILIKE query, where
 * an unescaped "_" would match any character and find someone else's account.
 */
export const emailFilter = (email: string) =>
  ({
    equals: email.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive",
  }) as const;

/**
 * True when an invitation was sent to this teacher. Their email is read from the
 * database because the session keeps the old one after they change it.
 */
export async function isSentToTeacher(email: string, teacherId: string) {
  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    select: { user: { select: { email: true } } },
  });
  return teacher !== null && isSameEmail(email, teacher.user.email);
}

/** "jordan@example.com" becomes "j•••@example.com" */
export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}•••@${domain}`;
}
