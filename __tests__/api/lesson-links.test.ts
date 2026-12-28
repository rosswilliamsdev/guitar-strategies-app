/**
 * @fileoverview Lesson links: only web links are saved or emailed, and a
 * rejected update leaves the saved links alone.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';

vi.mock('next-auth', () => ({ getServerSession: vi.fn() }));

const db = vi.hoisted(() => ({
  teacherProfile: { findUnique: vi.fn() },
  lesson: { findFirst: vi.fn(), findUnique: vi.fn() },
  lessonLink: { create: vi.fn(), deleteMany: vi.fn(), createManyAndReturn: vi.fn() },
  $transaction: vi.fn(),
}));
const email = vi.hoisted(() => ({ render: vi.fn(), send: vi.fn() }));

vi.mock('@/lib/db', () => ({ prisma: db }));
vi.mock('@/lib/logger', () => {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
  return { log: logger, apiLog: logger, emailLog: logger };
});
vi.mock('@/lib/email', () => ({
  sendEmail: email.send,
  checkEmailPreference: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/lib/email-templates', () => ({ renderEmailWithFallback: email.render }));

import { POST, PUT } from '@/app/api/lessons/links/route';
import { POST as sendLessonEmail } from '@/app/api/lessons/[id]/send-email/route';
import {
  mockStudentProfile,
  mockTeacherProfile,
  mockTeacherSession,
} from '../setup/test-helpers';

const link = { title: 'Video', url: 'https://example.com/a', linkType: 'YOUTUBE' };

const send = (method: 'POST' | 'PUT', links: unknown) => {
  const body =
    method === 'POST' && Array.isArray(links)
      ? { links: links.map((item) => ({ ...item, lessonId: 'lesson-1' })) }
      : { lessonId: 'lesson-1', links };
  const request = new NextRequest('http://localhost/api/lessons/links', {
    method,
    body: JSON.stringify(body),
  });
  return method === 'POST' ? POST(request) : PUT(request);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockResolvedValue(mockTeacherSession);
  db.teacherProfile.findUnique.mockResolvedValue(mockTeacherProfile);
  db.lesson.findFirst.mockResolvedValue({ id: 'lesson-1' });
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
});

const expectNothingChanged = () => {
  expect(db.lessonLink.create).not.toHaveBeenCalled();
  expect(db.lessonLink.deleteMany).not.toHaveBeenCalled();
  expect(db.lessonLink.createManyAndReturn).not.toHaveBeenCalled();
};

describe.each(['POST', 'PUT'] as const)('%s lesson links', (method) => {
  it('saves a web link', async () => {
    expect((await send(method, [link])).status).toBe(200);
  });

  it.each(['javascript:alert(1)', ' JaVa\nScript:alert(1)', 'data:text/html,hi'])(
    'rejects %j, even next to a good link, and says which to remove',
    async (url) => {
      const response = await send(method, [link, { ...link, url }]);

      expect(response.status).toBe(400);
      expect((await response.json()).error).toContain(`Remove "${url}"`);
      expectNothingChanged();
    },
  );
});

it('PUT replaces the links, and an empty list clears them', async () => {
  await send('PUT', [link]);
  expect(db.lessonLink.createManyAndReturn).toHaveBeenCalledWith({
    data: [{ ...link, lessonId: 'lesson-1', description: null }],
  });

  expect((await send('PUT', [])).status).toBe(200);
  expect(db.lessonLink.deleteMany).toHaveBeenCalledTimes(2);
});

it('PUT without a list keeps the saved links', async () => {
  expect((await send('PUT', undefined)).status).toBe(400);
  expectNothingChanged();
});

it('the lesson email skips unsafe links and escapes the rest', async () => {
  db.lesson.findUnique.mockResolvedValue({
    id: 'lesson-1',
    teacherId: mockTeacherProfile.id,
    date: new Date('2026-01-05'),
    duration: 30,
    notes: null,
    student: mockStudentProfile,
    teacher: { ...mockTeacherProfile, user: { name: 'Teacher' } },
    attachments: [],
    links: [
      { title: 'Bad', url: 'javascript:alert(1)' },
      { title: '<img src=x>', url: 'https://example.com/"><script>' },
    ],
  });
  email.render.mockResolvedValue({ subject: 's', html: 'h' });
  email.send.mockResolvedValue(true);

  const response = await sendLessonEmail(
    new NextRequest('http://localhost/api', { method: 'POST' }),
    { params: Promise.resolve({ id: 'lesson-1' }) },
  );

  expect(response.status).toBe(200);
  const { links } = email.render.mock.calls[0][1];
  expect(links).toContain('Links (1)');
  expect(links).not.toContain('javascript:');
  expect(links).not.toMatch(/<img|<script/);
});
