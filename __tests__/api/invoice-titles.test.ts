/**
 * @fileoverview Next.js sends a page's title even when the page itself is
 * refused, so invoice titles must not name the student to anyone else.
 */

import { beforeEach, expect, it, vi } from "vitest";
import type { Session } from "next-auth";
import { getServerSession } from "next-auth";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
const db = vi.hoisted(() => ({ invoice: { findUnique: vi.fn() } }));
vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/components/invoices/invoice-template", () => ({ InvoiceTemplate: vi.fn() }));
vi.mock("@/components/invoices/invoice-edit-form", () => ({ InvoiceEditForm: vi.fn() }));

import { generateMetadata as viewTitle } from "@/app/(dashboard)/invoices/[id]/page";
import { generateMetadata as editTitle } from "@/app/(dashboard)/invoices/[id]/edit/page";
import { mockStudentSession, mockTeacherSession } from "../setup/test-helpers";

const props = { params: Promise.resolve({ id: "invoice-1" }) };
const HIDDEN = { title: "Invoice Not Found" };
const VIEW = "INV-2026-001 - Sam Lee";
const EDIT = "Edit INV-2026-001";

const otherTeacher = {
  ...mockTeacherSession,
  user: {
    ...mockTeacherSession.user,
    teacherProfile: { ...mockTeacherSession.user.teacherProfile!, id: "other" },
  },
} as Session;
const otherStudent = {
  ...mockStudentSession,
  user: {
    ...mockStudentSession.user,
    studentProfile: { ...mockStudentSession.user.studentProfile!, id: "other" },
  },
} as Session;
const admin = {
  ...mockTeacherSession,
  user: { ...mockTeacherSession.user, role: "ADMIN", teacherProfile: undefined },
} as Session;

beforeEach(() => {
  db.invoice.findUnique.mockResolvedValue({
    teacherId: mockTeacherSession.user.teacherProfile!.id,
    studentId: mockStudentSession.user.studentProfile!.id,
    invoiceNumber: "INV-2026-001",
    customFullName: null,
    student: { user: { name: "Sam Lee" } },
  });
});

it.each([
  ["the teacher who sent it", mockTeacherSession, VIEW, EDIT],
  ["the student it is for", mockStudentSession, VIEW, null],
  ["the admin", admin, VIEW, null],
  ["another teacher", otherTeacher, null, null],
  ["another student", otherStudent, null, null],
  ["a visitor", null, null, null],
])("titles for %s", async (_name, session, view, edit) => {
  vi.mocked(getServerSession).mockResolvedValue(session);

  const viewed = await viewTitle(props);
  const edited = await editTitle(props);

  if (view) expect(viewed.title).toBe(view);
  else expect(viewed).toEqual(HIDDEN);
  if (edit) expect(edited.title).toBe(edit);
  else expect(edited).toEqual(HIDDEN);
});

it("doesn't match an invoice without a student to a user without a profile", async () => {
  db.invoice.findUnique.mockResolvedValue({
    teacherId: "other",
    studentId: null,
    invoiceNumber: "INV-2026-002",
    customFullName: "Someone Else",
    student: null,
  });
  vi.mocked(getServerSession).mockResolvedValue({
    ...mockStudentSession,
    user: { ...mockStudentSession.user, studentProfile: undefined },
  } as Session);

  expect(await viewTitle(props)).toEqual(HIDDEN);
});
