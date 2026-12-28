/**
 * @fileoverview Emails for student transfers, store invitations and store invoices.
 * Send them after the database transaction commits: a failed email is logged by
 * lib/email.ts and never undoes the change.
 */

import { after } from "next/server";
import {
  createBaseTemplate,
  sendBatchEmails,
  sendEmailFast,
  type EmailData,
} from "@/lib/email";
import { prisma } from "@/lib/db";
import { emailLog } from "@/lib/logger";
import { getTransferContacts } from "@/lib/student-transfer";
import { formatCents } from "@/lib/money";

type Contact = { name: string; email: string };

const baseUrl = () => process.env.NEXTAUTH_URL || "http://localhost:3000";

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );

/** Each paragraph is plain text: names come from users, so everything is escaped. */
function compose(
  to: string,
  subject: string,
  paragraphs: string[],
  link?: { label: string; path: string },
): EmailData {
  const body = paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join("");
  const button = link
    ? `<div style="text-align: center; margin: 30px 0;"><a href="${baseUrl()}${link.path}" class="button">${escapeHtml(link.label)}</a></div>`
    : "";
  return {
    to,
    subject,
    html: createBaseTemplate(body + button, escapeHtml(subject)),
  };
}

/** The user is waiting for these, so don't use sendEmail(): it can retry for over a minute. */
const send = (...args: Parameters<typeof compose>) =>
  sendEmailFast(compose(...args));

export const sendTransferOfferEmail = (offer: {
  to: string;
  teacherName: string;
  token: string;
}) =>
  send(
    offer.to,
    `${offer.teacherName} would like to hand a student over to you`,
    [
      `${offer.teacherName} would like you to take over teaching one of their students on Guitar Strategies.`,
      "Sign in with this email address to see the details, then accept or decline. If you don't have a teacher account yet, you can create one first.",
      "The link works for 7 days.",
    ],
    { label: "View the request", path: `/accept-student?token=${offer.token}` },
  );

export const sendOfferDeclinedEmail = (offer: {
  to: string;
  studentName: string;
}) =>
  send(offer.to, `Your handover of ${offer.studentName} was declined`, [
    `The teacher you asked to take over ${offer.studentName} declined. ${offer.studentName} is still your student and their schedule hasn't changed.`,
  ]);

/**
 * Tells the students and both teachers, plus the store owner when a store ID is
 * given. The transfer has already happened, so problems are logged, not thrown.
 */
export async function sendTransferEmails(
  studentIds: string[],
  handedOverInStoreId?: string | null,
) {
  try {
    const emails = await composeTransferEmails(studentIds, handedOverInStoreId);
    // Sent after the response, so slow retries don't hold up the page
    after(() => sendBatchEmails(emails));
  } catch (error) {
    emailLog.error("Couldn't prepare transfer emails", {
      studentIds,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Teachers get one email per pair of teachers, however many students moved. */
async function composeTransferEmails(
  studentIds: string[],
  storeId?: string | null,
) {
  const storeOwner = storeId
    ? await prisma.storeMembership.findFirst({
        where: { storeId, role: "OWNER" },
        select: { teacher: { select: { user: { select: { email: true } } } } },
      })
    : null;
  const storeOwnerEmail = storeOwner?.teacher.user.email;
  const students = await getTransferContacts(studentIds);
  const emails: EmailData[] = [];
  const moves = new Map<
    string,
    { from: Contact; to: Contact; names: string[] }
  >();

  for (const { user: student, transfers } of students) {
    const [transfer] = transfers;
    if (!transfer) continue;
    const from = transfer.fromTeacher.user;
    const to = transfer.toTeacher.user;

    emails.push(
      compose(student.email, `${to.name} is now your teacher`, [
        `${to.name} has taken over your lessons from ${from.name}.`,
        `Lessons you had scheduled with ${from.name} have been cancelled. ${to.name} will book new times with you.`,
        `You can still see your past lessons. Please contact ${from.name} about any invoices they sent you.`,
      ]),
    );

    const key = `${from.email} ${to.email}`;
    const move = moves.get(key) ?? { from, to, names: [] };
    move.names.push(student.name);
    moves.set(key, move);
  }

  for (const { from, to, names } of moves.values()) {
    const who = names.join(", ");
    emails.push(
      compose(from.email, `${to.name} now teaches ${who}`, [
        `${who}: now taught by ${to.name}. Future lessons and weekly times with you have been cancelled.`,
        "Past lessons and invoices are still in your account. If anyone paid for lessons that were cancelled, please settle that with them directly.",
      ]),
      compose(to.email, `You now teach ${who}`, [
        `${who}: previously taught by ${from.name}, now your student. The old schedule has ended, so please book new times.`,
      ]),
    );
    if (storeOwnerEmail) {
      emails.push(
        compose(storeOwnerEmail, `${to.name} now teaches ${who}`, [
          `${from.name} handed ${who} over to ${to.name}.`,
        ]),
      );
    }
  }

  return emails;
}

export const sendStoreInvitationEmail = (invitation: {
  to: string;
  storeName: string;
  token: string;
}) =>
  send(
    invitation.to,
    `Join ${invitation.storeName} on Guitar Strategies`,
    [
      `${invitation.storeName} has invited you to join their store as a teacher.`,
      "Your current students stay private: the store can't see them unless you share them.",
      "Sign in with this email address to accept. If you don't have a teacher account yet, you can create one first. The link works for 7 days.",
    ],
    { label: "View the invitation", path: `/join-store?token=${invitation.token}` },
  );

export const sendStoreInvoiceEmail = (invoice: {
  to: string;
  id: string;
  storeName: string;
  invoiceNumber: string;
  total: number;
  dueDate: Date;
}) =>
  send(
    invoice.to,
    `Invoice ${invoice.invoiceNumber} from ${invoice.storeName}`,
    [
      `${invoice.storeName} has sent you an invoice for ${formatCents(invoice.total)}, due ${invoice.dueDate.toISOString().slice(0, 10)}.`,
      "Please pay the store directly.",
    ],
    { label: "View invoice", path: `/invoices/store/${invoice.id}` },
  );
