/**
 * @fileoverview Booking and weekly lesson generation rules.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
  $transaction: vi.fn(),
  teacherProfile: { findUnique: vi.fn() },
  recurringSlot: { findMany: vi.fn(), create: vi.fn() },
  lesson: {
    findMany: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
    createManyAndReturn: vi.fn(),
  },
}));
vi.mock('@/lib/db', () => ({ prisma: db }));
vi.mock('@/lib/logger', () => ({
  schedulerLog: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { generateRecurringLessons } from '@/lib/recurring-lessons';
import { bookLesson } from '@/lib/scheduler';

// Monday, January 4 2027, 11:00 in Chicago
const MONDAY_11AM = new Date('2027-01-04T17:00:00Z');

const lesson = (date: string, overrides = {}) => ({
  date: new Date(date),
  duration: 30,
  status: 'SCHEDULED',
  studentId: 'other-student',
  recurringSlotId: null,
  ...overrides,
});
const weeklySlot = (firstLesson: string, overrides = {}) => ({
  id: 'slot-1',
  studentId: 'student-1',
  dayOfWeek: 1,
  startTime: '11:00',
  duration: 30,
  perLessonPrice: 3000,
  bookedAt: new Date('2026-12-01T00:00:00Z'),
  lessons: [{ date: new Date(firstLesson) }],
  ...overrides,
});
const book = (overrides = {}) =>
  bookLesson({
    teacherId: 'teacher-1',
    studentId: 'student-1',
    date: MONDAY_11AM,
    duration: 30,
    type: 'single',
    ...overrides,
  });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z') });
  vi.resetAllMocks();
  db.$executeRaw.mockResolvedValue(1); // the student still has this teacher
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
  db.teacherProfile.findUnique.mockResolvedValue({
    timezone: 'America/Chicago',
    lessonSettings: {
      allows30Min: true,
      allows60Min: true,
      price30Min: 3000,
      price60Min: 6000,
    },
    availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }],
  });
  db.recurringSlot.findMany.mockResolvedValue([]);
  db.recurringSlot.create.mockResolvedValue({ id: 'new-slot' });
  db.lesson.findMany.mockResolvedValue([]);
  db.lesson.create.mockImplementation(({ data }) => data);
  db.lesson.createMany.mockImplementation(({ data }) => ({ count: data.length }));
  db.lesson.createManyAndReturn.mockImplementation(({ data }) => data);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('bookLesson', () => {
  it('locks the schedule before checking it, and stores price and timezone', async () => {
    await book({ duration: 60 });

    expect(db.lesson.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ price: 6000, timezone: 'America/Chicago' }),
    });
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      db.lesson.findMany.mock.invocationCallOrder[0],
    );
  });

  it('rejects a time inside a longer lesson that started earlier', async () => {
    db.lesson.findMany.mockResolvedValue([
      lesson('2027-01-04T16:30:00Z', { duration: 60 }),
    ]);
    await expect(book()).rejects.toMatchObject({ status: 409 });
  });

  it('rejects past times, closed times and lengths the teacher turned off', async () => {
    await expect(book({ date: new Date('2026-12-28T17:00:00Z') })).rejects.toThrow(/past/);
    await expect(
      book({ date: new Date('2027-01-04T22:30:00Z'), duration: 60 }),
    ).rejects.toThrow(/availability/);

    db.teacherProfile.findUnique.mockResolvedValue({
      timezone: 'America/Chicago',
      lessonSettings: { allows30Min: false, allows60Min: true },
      availability: [],
    });
    await expect(book()).rejects.toThrow(/turned off/);
  });

  it('holds weekly times that have no lesson yet, but frees cancelled weeks', async () => {
    db.recurringSlot.findMany.mockResolvedValue([weeklySlot('2026-12-07T17:00:00Z')]);
    await expect(book()).rejects.toThrow(/reserved/);

    db.lesson.findMany.mockResolvedValue([
      lesson('2027-01-04T17:00:00Z', { status: 'CANCELLED', recurringSlotId: 'slot-1' }),
    ]);
    await expect(book()).resolves.toMatchObject({ type: 'single' });
  });

  it('rejects a weekly series that would hit a later lesson', async () => {
    db.lesson.findMany.mockResolvedValue([lesson('2027-07-05T16:00:00Z')]);
    await expect(book({ type: 'recurring' })).rejects.toThrow('2027-07-05');
  });

  it('creates twelve weekly lessons at the same local time', async () => {
    await book({ type: 'recurring', date: new Date('2027-02-01T17:00:00Z') });

    const { data } = db.lesson.createManyAndReturn.mock.calls[0][0];
    expect(data).toHaveLength(12);
    expect(data[5].date.toISOString()).toBe('2027-03-08T17:00:00.000Z');
    expect(data[6].date.toISOString()).toBe('2027-03-15T16:00:00.000Z');
  });
});

describe('generateRecurringLessons', () => {
  const generate = (start = '2026-12-28T06:00:00Z', end = '2027-01-26T00:00:00Z') =>
    generateRecurringLessons('teacher-1', new Date(start), new Date(end));
  const created = () =>
    db.lesson.createMany.mock.calls[0][0].data.map((l: { date: Date }) =>
      l.date.toISOString().slice(0, 10),
    );

  it('creates nothing in the past or before the series starts', async () => {
    db.recurringSlot.findMany.mockResolvedValue([weeklySlot('2027-01-11T17:00:00Z')]);
    await generate();
    expect(created()).toEqual(['2027-01-11', '2027-01-18', '2027-01-25']);
  });

  it('skips cancelled weeks, moved lessons and times already booked', async () => {
    db.recurringSlot.findMany.mockResolvedValue([weeklySlot('2026-12-07T17:00:00Z')]);
    db.lesson.findMany.mockResolvedValue([
      lesson('2027-01-04T17:00:00Z', { status: 'CANCELLED', recurringSlotId: 'slot-1' }),
      // Stored an hour off, as before a timezone change
      lesson('2027-01-11T18:00:00Z', { recurringSlotId: 'slot-1' }),
      lesson('2027-01-18T16:30:00Z', { duration: 60 }),
    ]);
    await generate();
    expect(created()).toEqual(['2027-01-25']);
  });
});
