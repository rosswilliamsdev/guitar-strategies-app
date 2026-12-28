import { describe, expect, it } from 'vitest';
import {
  getLocalDay,
  getWeeklyOccurrences,
  isWithinAvailability,
  rangesOverlap,
  toInstant,
} from '@/lib/schedule-time';

const CHICAGO = 'America/Chicago';

describe('getWeeklyOccurrences', () => {
  it('keeps the same wall-clock time across a daylight saving change', () => {
    const dates = getWeeklyOccurrences(
      { dayOfWeek: 1, startTime: '16:00' },
      '2027-03-08',
      '2027-03-15',
      CHICAGO,
    ).map(({ date }) => date.toISOString());

    // DST starts on Sunday, March 14
    expect(dates).toEqual([
      '2027-03-08T22:00:00.000Z',
      '2027-03-15T21:00:00.000Z',
    ]);
  });

  it('starts at the first matching weekday', () => {
    const [first] = getWeeklyOccurrences(
      { dayOfWeek: 0, startTime: '09:00' },
      '2027-01-04',
      '2027-01-11',
      CHICAGO,
    );
    expect(first.day).toBe('2027-01-10');
  });
});

describe('local days', () => {
  it('uses the timezone, not the UTC day', () => {
    const evening = toInstant('2027-01-04', '19:30', CHICAGO);
    expect(evening.toISOString()).toBe('2027-01-05T01:30:00.000Z');
    expect(getLocalDay(evening, CHICAGO)).toBe('2027-01-04');
  });
});

describe('rangesOverlap', () => {
  const at = (time: string, duration: number) => ({
    date: new Date(`2027-01-04T${time}:00Z`),
    duration,
  });

  it('detects a lesson that starts inside a longer one', () => {
    expect(rangesOverlap(at('15:00', 60), at('15:30', 30))).toBe(true);
    expect(rangesOverlap(at('15:30', 30), at('15:00', 60))).toBe(true);
  });

  it('allows back-to-back lessons', () => {
    expect(rangesOverlap(at('15:00', 30), at('15:30', 30))).toBe(false);
  });
});

describe('isWithinAvailability', () => {
  const windows = [
    { startTime: '12:00', endTime: '17:00' },
    { startTime: '9:00', endTime: '12:00' },
  ];
  const at = (hours: number, minutes = 0) => hours * 60 + minutes;

  it('requires the whole lesson to fit', () => {
    expect(isWithinAvailability(windows, at(16), 60)).toBe(true);
    expect(isWithinAvailability(windows, at(16, 30), 60)).toBe(false);
    expect(isWithinAvailability(windows, at(8, 30), 60)).toBe(false);
  });

  it('joins back-to-back windows but not separate ones', () => {
    expect(isWithinAvailability(windows, at(11, 30), 60)).toBe(true);
    expect(
      isWithinAvailability(
        [
          { startTime: '09:00', endTime: '12:00' },
          { startTime: '12:30', endTime: '17:00' },
        ],
        at(11, 30),
        60,
      ),
    ).toBe(false);
  });
});
