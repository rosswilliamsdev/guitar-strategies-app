/**
 * @fileoverview Recommendation routes reject bad input before it is saved, and
 * the shared API wrapper keeps session cookies out of the logs.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';

vi.mock('next-auth', () => ({ getServerSession: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const db = vi.hoisted(() => ({
  teacherProfile: { findUnique: vi.fn() },
  recommendation: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
}));
const logger = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ prisma: db }));
vi.mock('@/lib/logger', () => ({ log: logger, apiLog: logger, authLog: logger }));

import { POST } from '@/app/api/recommendations/route';
import { PUT } from '@/app/api/recommendations/[id]/route';
import { isHttpUrl } from '@/lib/utils';
import { mockTeacherProfile, mockTeacherSession } from '../setup/test-helpers';

const valid = {
  title: 'Stratocaster',
  description: 'A good first electric',
  link: 'https://example.com/strat',
  category: 'GEAR',
  price: null,
  priority: 4,
};

const send = (method: 'POST' | 'PUT', body: string) => {
  const request = new NextRequest('http://localhost/api/recommendations', {
    method,
    body,
    headers: { cookie: 'next-auth.session-token=secret-token' },
  });
  return method === 'POST'
    ? POST(request, { params: Promise.resolve({}) })
    : PUT(request, { params: Promise.resolve({ id: 'rec-1' }) });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockResolvedValue(mockTeacherSession);
  db.teacherProfile.findUnique.mockResolvedValue(mockTeacherProfile);
  db.recommendation.findUnique.mockResolvedValue({
    id: 'rec-1',
    teacher: mockTeacherProfile,
  });
  db.recommendation.create.mockResolvedValue({ id: 'rec-1' });
  db.recommendation.update.mockResolvedValue({ id: 'rec-1' });
});

describe.each(['POST', 'PUT'] as const)('%s recommendation', (method) => {
  const write = () =>
    method === 'POST' ? db.recommendation.create : db.recommendation.update;

  it.each([
    ['a web link', {}],
    ['no link', { link: null }],
  ])('saves an item with %s', async (_name, change) => {
    const response = await send(method, JSON.stringify({ ...valid, ...change }));

    expect(response.status).toBe(method === 'POST' ? 201 : 200);
    expect(write()).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ ...valid, ...change }),
      }),
    );
  });

  it.each([
    ['a javascript: link', { link: 'javascript:alert(1)' }, /http/],
    ['a disguised javascript: link', { link: ' JaVa\nScript:alert(1)' }, /http/],
    ['a data: link', { link: 'data:text/html,hi' }, /http/],
    ['a text priority', { priority: '3' }, /Priority/],
    ['a fractional priority', { priority: 3.5 }, /Priority/],
    ['a priority out of range', { priority: 6 }, /Priority/],
    ['an unknown category', { category: 'FOOD' }, /category/],
    ['a blank title', { title: '  ' }, /Title/],
    ['a very long description', { description: 'x'.repeat(1001) }, /Description/],
  ])('rejects %s with a readable message', async (_name, change, message) => {
    const response = await send(method, JSON.stringify({ ...valid, ...change }));

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(message);
    expect(write()).not.toHaveBeenCalled();
  });

  it('rejects a body that is not JSON', async () => {
    expect((await send(method, 'not json')).status).toBe(400);
  });
});

it("does not change another teacher's recommendation", async () => {
  db.recommendation.findUnique.mockResolvedValue({
    id: 'rec-1',
    teacher: { ...mockTeacherProfile, userId: 'other-user-id' },
  });

  expect((await send('PUT', JSON.stringify(valid))).status).toBe(403);
  expect(db.recommendation.update).not.toHaveBeenCalled();
});

it('the API wrapper does not log the session cookie', async () => {
  await send('POST', JSON.stringify(valid));

  expect(logger.info).toHaveBeenCalled();
  expect(JSON.stringify(logger.info.mock.calls)).not.toContain('secret-token');
});

it('isHttpUrl accepts only web links', () => {
  expect(isHttpUrl('http://example.com')).toBe(true);
  expect(isHttpUrl('https://example.com')).toBe(true);
  expect(isHttpUrl('mailto:a@example.com')).toBe(false);
  expect(isHttpUrl('example.com')).toBe(false);
});
