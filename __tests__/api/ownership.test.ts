/**
 * @fileoverview Cross-tenant access tests: one teacher or student must never
 * reach another's data, and new signups must not become admins.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import type { JWT } from 'next-auth/jwt';

vi.mock('next-auth', () => ({ getServerSession: vi.fn() }));
vi.mock('next-auth/next', async () => ({
  getServerSession: (await import('next-auth')).getServerSession,
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('bcrypt', () => ({
  default: { compare: vi.fn() },
  hash: vi.fn().mockResolvedValue('hashed'),
}));

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), create: vi.fn() },
  studentProfile: { findFirst: vi.fn(), findUnique: vi.fn() },
  teacherProfile: { findUnique: vi.fn() },
  lesson: { findFirst: vi.fn(), update: vi.fn() },
  recurringSlot: { findUnique: vi.fn() },
  lessonAttachment: { findFirst: vi.fn() },
  lessonLink: { create: vi.fn() },
  studentTransfer: { findFirst: vi.fn().mockResolvedValue(null) },
  libraryItem: { findUnique: vi.fn(), update: vi.fn() },
  invoice: { findFirst: vi.fn(), update: vi.fn() },
  curriculum: { findUnique: vi.fn() },
  curriculumItem: { findFirst: vi.fn(), findUnique: vi.fn() },
  studentCurriculumProgress: {
    createMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
  },
  studentItemProgress: { upsert: vi.fn(), findMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ prisma: db }));
vi.mock('@/lib/db-with-retry', () => ({
  prisma: db,
  dbQuery: (query: () => unknown) => query(),
  criticalDbQuery: (query: () => unknown) => query(),
}));
vi.mock('@/lib/logger', () => {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
  return {
    log: logger,
    apiLog: logger,
    authLog: logger,
    dbLog: logger,
    emailLog: logger,
    schedulerLog: logger,
    invoiceLog: logger,
  };
});
vi.mock('@/lib/blob-storage', () => ({
  getSignedDownloadUrl: vi.fn().mockResolvedValue('https://signed.example/file'),
}));

import { authOptions } from '@/lib/auth';
import { getSignedDownloadUrl } from '@/lib/blob-storage';
import { POST as register } from '@/app/api/auth/register/route';
import { GET as downloadAttachment } from '@/app/api/lessons/[id]/attachments/[attachmentId]/download/route';
import { POST as downloadLibraryItem } from '@/app/api/library/[id]/download/route';
import { POST as bookForStudent } from '@/app/api/lessons/book-for-student/route';
import { PUT as updateLesson } from '@/app/api/lessons/[id]/route';
import { DELETE as cancelSlot } from '@/app/api/slots/[id]/route';
import { POST as createLinks } from '@/app/api/lessons/links/route';
import { PUT as updateInvoice } from '@/app/api/invoices/[id]/route';
import { POST as updateProgress } from '@/app/api/curriculums/progress/route';
import { GET as getCurriculum } from '@/app/api/curriculums/[id]/route';
import {
  mockStudentSession,
  mockTeacherProfile,
  mockTeacherSession,
} from '../setup/test-helpers';

const OWN_TEACHER = 'teacher-profile-id';
const OTHER_TEACHER = 'other-teacher-id';
const OWN_STUDENT = 'student-profile-id';
const OTHER_STUDENT = 'other-student-id';

const signIn = (session: typeof mockTeacherSession | null) =>
  vi.mocked(getServerSession).mockResolvedValue(session);
const params = <T,>(value: T) => ({ params: Promise.resolve(value) });
const jsonRequest = (body: unknown, method = 'POST') =>
  new NextRequest('http://localhost/api', { method, body: JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSignedDownloadUrl).mockResolvedValue('https://signed.example/file');
});

describe('admin access', () => {
  it('does not grant admin access at registration', async () => {
    db.user.create.mockResolvedValue({ id: 'new', email: 'a@b.co', role: 'TEACHER' });

    const response = await register(
      jsonRequest({ name: 'New', email: 'a@b.co', password: 'password123' }),
    );

    expect(response.status).toBe(201);
    const { data } = db.user.create.mock.calls[0][0];
    expect(data.teacherProfile.create.isAdmin).toBeUndefined();
  });

  const adminToken = (): JWT => ({
    sub: 'teacher-user-id',
    role: 'TEACHER',
    isAdmin: true,
    teacherProfile: { ...mockTeacherProfile, isAdmin: true } as JWT['teacherProfile'],
  });
  const refresh = (token: JWT) =>
    authOptions.callbacks!.jwt!({ token } as Parameters<
      NonNullable<NonNullable<typeof authOptions.callbacks>['jwt']>
    >[0]);

  it('drops a revoked admin claim from an existing token', async () => {
    db.user.findUnique.mockResolvedValue({
      role: 'TEACHER',
      teacherProfile: { isAdmin: false },
    });

    const token = await refresh(adminToken());

    expect(token.isAdmin).toBe(false);
    expect(token.teacherProfile?.isAdmin).toBe(false);
  });

  it('keeps the claim for the platform owner', async () => {
    db.user.findUnique.mockResolvedValue({
      role: 'TEACHER',
      teacherProfile: { isAdmin: true },
    });

    const token = await refresh(adminToken());

    expect(token.isAdmin).toBe(true);
    expect(token.teacherProfile?.isAdmin).toBe(true);
  });
});

describe('file downloads', () => {
  const attachment = (teacherId: string, studentId: string) =>
    db.lessonAttachment.findFirst.mockResolvedValue({
      fileUrl: 'file',
      lesson: { teacherId, studentId },
    });
  const getAttachment = () =>
    downloadAttachment(
      new NextRequest('http://localhost/api'),
      params({ id: 'lesson', attachmentId: 'attachment' }),
    );
  const getLibraryItem = () =>
    downloadLibraryItem(jsonRequest({}), params({ id: 'item' }));

  it('requires a session', async () => {
    signIn(null);
    expect((await getAttachment()).status).toBe(401);
    expect((await getLibraryItem()).status).toBe(401);
  });

  it.each([mockTeacherSession, mockStudentSession])(
    'blocks attachments from another teacher and student',
    async (session) => {
      signIn(session);
      attachment(OTHER_TEACHER, OTHER_STUDENT);
      expect((await getAttachment()).status).toBe(403);
      expect(getSignedDownloadUrl).not.toHaveBeenCalled();
    },
  );

  it.each([mockTeacherSession, mockStudentSession])(
    'allows attachments on your own lesson',
    async (session) => {
      signIn(session);
      attachment(OWN_TEACHER, OWN_STUDENT);
      expect((await getAttachment()).status).toBe(200);
    },
  );

  it.each([mockTeacherSession, mockStudentSession])(
    "blocks another teacher's library file",
    async (session) => {
      signIn(session);
      db.libraryItem.findUnique.mockResolvedValue({ fileUrl: 'f', teacherId: OTHER_TEACHER });
      db.studentProfile.findFirst.mockResolvedValue(null);
      expect((await getLibraryItem()).status).toBe(403);
      expect(db.libraryItem.update).not.toHaveBeenCalled();
    },
  );

  it("allows a student to download their teacher's library file", async () => {
    signIn(mockStudentSession);
    db.libraryItem.findUnique.mockResolvedValue({ fileUrl: 'f', teacherId: OWN_TEACHER });
    db.studentProfile.findFirst.mockResolvedValue({ id: OWN_STUDENT });
    expect((await getLibraryItem()).status).toBe(200);
  });
});

describe('cancelling a weekly slot', () => {
  const cancel = (teacherId: string) => {
    db.recurringSlot.findUnique.mockResolvedValue({
      id: 'slot',
      teacherId,
      studentId: OWN_STUDENT,
      subscriptions: [],
    });
    db.$transaction.mockResolvedValue({ id: 'slot', status: 'CANCELLED' });
    return cancelSlot(
      jsonRequest({ cancelDate: '2027-01-05T16:00:00.000Z' }, 'DELETE'),
      params({ id: 'slot' }),
    );
  };

  it('is refused for the student whose slot it is', async () => {
    signIn(mockStudentSession);
    expect((await cancel(OWN_TEACHER)).status).toBe(403);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("is refused for another teacher's slot", async () => {
    signIn(mockTeacherSession);
    expect((await cancel(OTHER_TEACHER)).status).toBe(403);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("is allowed for the student's teacher", async () => {
    signIn(mockTeacherSession);
    expect((await cancel(OWN_TEACHER)).status).toBe(200);
  });
});

describe('writes to another teacher', () => {
  beforeEach(() => {
    signIn(mockTeacherSession);
    db.teacherProfile.findUnique.mockResolvedValue(mockTeacherProfile);
    db.studentProfile.findFirst.mockResolvedValue(null);
  });

  it("cannot book on another teacher's schedule", async () => {
    const response = await bookForStudent(
      jsonRequest({
        teacherId: OTHER_TEACHER,
        studentId: OTHER_STUDENT,
        date: '2027-01-05T16:00:00.000Z',
        duration: 30,
        type: 'single',
      }),
    );
    expect(response.status).toBe(403);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("cannot move a lesson to another teacher's student", async () => {
    db.lesson.findFirst.mockResolvedValue({ id: 'lesson', studentId: OWN_STUDENT });
    const response = await updateLesson(
      jsonRequest({ studentId: OTHER_STUDENT }, 'PUT'),
      params({ id: 'lesson' }),
    );
    expect(response.status).toBe(404);
    expect(db.lesson.update).not.toHaveBeenCalled();
  });

  it("cannot move an invoice to another teacher's student", async () => {
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
    db.invoice.findFirst.mockResolvedValue({ studentId: OWN_STUDENT, status: 'PENDING' });
    db.studentProfile.findFirst.mockResolvedValue(null);
    const response = await updateInvoice(
      jsonRequest(
        {
          studentId: OTHER_STUDENT,
          month: '2026-12',
          dueDate: '2026-12-31T06:00:00.000Z',
          items: [{ description: 'Lesson', quantity: 1, rate: 3000 }],
        },
        'PUT',
      ),
      params({ id: 'invoice' }),
    );
    expect(response.status).toBe(404);
    expect(db.studentProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: OTHER_STUDENT, teacherId: OWN_TEACHER } }),
    );
    expect(db.invoice.update).not.toHaveBeenCalled();
  });

  it('attaches every link to the verified lesson', async () => {
    db.lesson.findFirst.mockResolvedValue({ id: 'own-lesson' });
    db.lessonLink.create.mockResolvedValue({});
    await createLinks(
      jsonRequest({
        links: [
          { lessonId: 'own-lesson', title: 'A', url: 'https://a.example' },
          { lessonId: 'other-lesson', title: 'B', url: 'https://b.example' },
        ],
      }),
    );
    const lessonIds = db.lessonLink.create.mock.calls.map(([arg]) => arg.data.lessonId);
    expect(lessonIds).toEqual(['own-lesson', 'own-lesson']);
  });
});

describe('curriculums', () => {
  const progressBody = (studentId?: string) => ({
    studentId,
    curriculumId: 'curriculum',
    itemId: 'item',
    status: 'COMPLETED',
  });

  it("cannot update progress for another teacher's student", async () => {
    signIn(mockTeacherSession);
    db.studentProfile.findUnique.mockResolvedValue({ teacherId: OTHER_TEACHER });
    const response = await updateProgress(jsonRequest(progressBody(OTHER_STUDENT)));
    expect(response.status).toBe(403);
    expect(db.studentItemProgress.upsert).not.toHaveBeenCalled();
  });

  it.each([OTHER_STUDENT, undefined])(
    'always updates the signed-in student (sent studentId: %s)',
    async (sentStudentId) => {
      signIn(mockStudentSession);
      db.studentProfile.findUnique.mockResolvedValue({ teacherId: OWN_TEACHER });
      db.curriculumItem.findFirst.mockResolvedValue({ id: 'item' });
      db.studentCurriculumProgress.findUniqueOrThrow.mockResolvedValue({ id: 'progress' });
      db.studentItemProgress.findMany.mockResolvedValue([]);
      db.curriculum.findUnique.mockResolvedValue({ sections: [] });

      const response = await updateProgress(jsonRequest(progressBody(sentStudentId)));

      expect(response.status).toBe(200);
      expect(
        db.studentCurriculumProgress.createMany.mock.calls[0][0].data.studentId,
      ).toBe(OWN_STUDENT);
      expect(
        db.studentCurriculumProgress.findUniqueOrThrow.mock.calls[0][0].where
          .studentId_curriculumId.studentId,
      ).toBe(OWN_STUDENT);
    },
  );

  it("blocks another teacher's curriculum and limits students to their own progress", async () => {
    signIn(mockStudentSession);
    db.curriculum.findUnique.mockResolvedValue({ teacherId: OTHER_TEACHER, sections: [] });
    db.studentProfile.findFirst.mockResolvedValue(null);

    const response = await getCurriculum(
      new NextRequest('http://localhost/api'),
      params({ id: 'curriculum' }),
    );

    expect(response.status).toBe(403);
    expect(
      db.curriculum.findUnique.mock.calls[0][0].include.studentProgress.where,
    ).toEqual({ student: { userId: 'student-user-id' } });
  });
});
