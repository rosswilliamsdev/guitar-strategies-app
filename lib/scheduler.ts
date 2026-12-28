import { prisma } from '@/lib/db'
import { Lesson, RecurringSlot } from '@prisma/client'
import { schedulerLog } from '@/lib/logger'
import { holdStudentAssignment } from '@/lib/ownership'
import { addMinutes } from 'date-fns'
import {
  OCCUPYING_STATUSES,
  getActiveSlotsWithStart,
  lockTeacherSchedule,
} from '@/lib/recurring-lessons'
import {
  SLOT_MINUTES,
  addCalendarDays,
  getDayOfWeek,
  getLocalDay,
  getLocalTime,
  getWeeklyOccurrences,
  isWithinAvailability,
  minutesToTime,
  rangesOverlap,
  timeToMinutes,
  toInstant,
} from '@/lib/schedule-time'

interface TimeSlot {
  start: Date
  end: Date
  duration: 30 | 60
  price: number
  available: boolean
}

// Calculate actual lesson occurrences for a specific month
export function calculateMonthlyOccurrences(dayOfWeek: number, year: number, month: number): number {
  const startOfMonth = new Date(year, month - 1, 1) // month is 1-indexed
  const endOfMonth = new Date(year, month, 0) // Last day of the month
  let count = 0
  
  for (let date = new Date(startOfMonth); date <= endOfMonth; date.setDate(date.getDate() + 1)) {
    if (date.getDay() === dayOfWeek) {
      count++
    }
  }
  
  return count
}

// Calculate monthly rate for a recurring slot in a specific month
export async function calculateSlotMonthlyRate(slotId: string, year: number, month: number): Promise<number> {
  const slot = await prisma.recurringSlot.findUnique({
    where: { id: slotId }
  })

  if (!slot) {
    throw new Error('Slot not found')
  }

  // Calculate actual occurrences for this month
  const occurrences = calculateMonthlyOccurrences(slot.dayOfWeek, year, month)
  
  // Use the stored per-lesson price
  return slot.perLessonPrice * occurrences
}


interface BookingData {
  teacherId: string
  studentId: string
  date: Date
  duration: 30 | 60
  type: 'single' | 'recurring'
}

type BookingResult =
  | { type: 'single'; lesson: Lesson }
  | { type: 'recurring'; recurringSlot: RecurringSlot; firstLesson: Lesson }

/** A booking the teacher can correct. The message is safe to show. */
export class BookingError extends Error {
  constructor(message: string, public readonly status: 400 | 409) {
    super(message)
    this.name = 'BookingError'
  }
}

/** Weeks of lessons created with a new weekly slot. Later ones are generated. */
const INITIAL_RECURRING_WEEKS = 12

interface AvailabilitySlot {
  dayOfWeek: number
  startTime: string
  endTime: string
}

/**
 * Lists the teacher's 30-minute slots between two instants. Availability is
 * read in the teacher's timezone.
 */
export async function getAvailableSlots(
  teacherId: string,
  startDate: Date,
  endDate: Date
): Promise<TimeSlot[]> {
  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    include: {
      availability: { where: { isActive: true } },
      lessonSettings: true
    }
  })

  if (!teacher || !teacher.lessonSettings) {
    schedulerLog.warn('Teacher not found or missing lesson settings', {
      teacherId,
      hasTeacher: !!teacher,
      hasSettings: !!teacher?.lessonSettings
    })
    return []
  }

  const { timezone, lessonSettings } = teacher
  const firstDay = getLocalDay(startDate, timezone)
  const lastDay = getLocalDay(endDate, timezone)

  const lessons = await prisma.lesson.findMany({
    where: {
      teacherId,
      status: { in: [...OCCUPYING_STATUSES] },
      date: {
        // A lesson that began before the range can still run into it
        gte: toInstant(addCalendarDays(firstDay, -1), '00:00', timezone),
        lt: toInstant(addCalendarDays(lastDay, 1), '00:00', timezone)
      }
    },
    select: { date: true, duration: true }
  })

  const now = new Date()
  const slots: TimeSlot[] = []

  for (let day = firstDay; day <= lastDay; day = addCalendarDays(day, 1)) {
    const windows = teacher.availability.filter(
      a => a.dayOfWeek === getDayOfWeek(day)
    )

    for (const window of windows) {
      const windowEnd = timeToMinutes(window.endTime)
      for (
        let minutes = timeToMinutes(window.startTime);
        minutes + SLOT_MINUTES <= windowEnd;
        minutes += SLOT_MINUTES
      ) {
        const start = toInstant(day, minutesToTime(minutes), timezone)
        const slot = { date: start, duration: SLOT_MINUTES }
        slots.push({
          start,
          end: addMinutes(start, SLOT_MINUTES),
          duration: SLOT_MINUTES,
          price: lessonSettings.price30Min,
          available:
            start >= now && !lessons.some(lesson => rangesOverlap(lesson, slot))
        })
      }
    }
  }

  return slots
}

/**
 * Books a single lesson or a weekly series. All checks run while holding the
 * teacher's schedule lock, so concurrent bookings can't take the same time.
 *
 * @throws BookingError when the time can't be booked
 */
export async function bookLesson(data: BookingData): Promise<BookingResult> {
  const { teacherId, studentId, duration } = data
  const date = new Date(data.date)
  date.setUTCSeconds(0, 0)

  return prisma.$transaction(async (tx) => {
    await lockTeacherSchedule(tx, teacherId)

    // The student may have moved to another teacher since the page loaded
    if (!(await holdStudentAssignment(tx, studentId, teacherId))) {
      throw new BookingError('This student is no longer assigned to you', 409)
    }

    const teacher = await tx.teacherProfile.findUnique({
      where: { id: teacherId },
      include: {
        lessonSettings: true,
        availability: { where: { isActive: true } }
      }
    })

    if (!teacher?.lessonSettings) {
      throw new BookingError(
        'Please complete your account before booking lessons. Go to Settings to complete your profile, payment methods, lesson settings, and availability.',
        400
      )
    }

    const { timezone, lessonSettings } = teacher
    const offersDuration =
      duration === 30 ? lessonSettings.allows30Min : lessonSettings.allows60Min
    if (!offersDuration) {
      throw new BookingError(
        `${duration}-minute lessons are turned off in your lesson settings`,
        400
      )
    }

    if (date < new Date()) {
      throw new BookingError('Cannot book lessons in the past', 400)
    }

    const day = getLocalDay(date, timezone)
    const startTime = getLocalTime(date, timezone)
    const dayOfWeek = getDayOfWeek(day)

    if (
      !isWithinAvailability(
        teacher.availability.filter(a => a.dayOfWeek === dayOfWeek),
        timeToMinutes(startTime),
        duration
      )
    ) {
      throw new BookingError('This time slot is not within your availability', 400)
    }

    // Everything already on the schedule from the day before onward
    const upcoming = await tx.lesson.findMany({
      where: {
        teacherId,
        date: { gte: toInstant(addCalendarDays(day, -1), '00:00', timezone) }
      },
      select: { date: true, duration: true, status: true, recurringSlotId: true }
    })
    const occupied = upcoming.filter(lesson =>
      OCCUPYING_STATUSES.some(status => status === lesson.status)
    )

    if (occupied.some(lesson => rangesOverlap(lesson, { date, duration }))) {
      throw new BookingError('This time slot already has a lesson scheduled', 409)
    }

    const slotsAtThisTime = (
      await getActiveSlotsWithStart(tx, teacherId, timezone)
    ).filter(
      slot =>
        slot.dayOfWeek === dayOfWeek &&
        rangesOverlap(
          { date: toInstant(day, slot.startTime, timezone), duration: slot.duration },
          { date, duration }
        )
    )

    const price =
      duration === 30 ? lessonSettings.price30Min : lessonSettings.price60Min
    const lessonData = {
      teacherId,
      studentId,
      duration,
      timezone,
      price,
      status: 'SCHEDULED' as const
    }

    if (data.type === 'single') {
      // Weekly lessons further out may not exist yet. If the slot has a lesson
      // that day, it was cancelled (checked above) and the time is free.
      const reserved = slotsAtThisTime.some(
        slot =>
          slot.startDay <= day &&
          !upcoming.some(
            lesson =>
              lesson.recurringSlotId === slot.id &&
              getLocalDay(lesson.date, timezone) === day
          )
      )
      if (reserved) {
        throw new BookingError('This time is reserved for a weekly lesson', 409)
      }

      const lesson = await tx.lesson.create({ data: { ...lessonData, date } })
      return { type: 'single', lesson }
    }

    if (slotsAtThisTime.length > 0) {
      throw new BookingError('You already have a weekly lesson at this time', 409)
    }

    // The series has no end date, so check every later lesson on this weekday
    const conflicts = occupied.filter(lesson => {
      const lessonDay = getLocalDay(lesson.date, timezone)
      return (
        lessonDay > day &&
        getDayOfWeek(lessonDay) === dayOfWeek &&
        rangesOverlap(lesson, {
          date: toInstant(lessonDay, startTime, timezone),
          duration
        })
      )
    })
    if (conflicts.length > 0) {
      const days = conflicts
        .map(lesson => getLocalDay(lesson.date, timezone))
        .sort()
        .slice(0, 3)
        .join(', ')
      throw new BookingError(
        `This weekly time conflicts with lessons already booked on: ${days}`,
        409
      )
    }

    const recurringSlot = await tx.recurringSlot.create({
      data: {
        teacherId,
        studentId,
        dayOfWeek,
        startTime,
        duration,
        perLessonPrice: price,
        status: 'ACTIVE'
      }
    })

    const [firstLesson] = await tx.lesson.createManyAndReturn({
      data: getWeeklyOccurrences(
        { dayOfWeek, startTime },
        day,
        addCalendarDays(day, (INITIAL_RECURRING_WEEKS - 1) * 7),
        timezone
      ).map(occurrence => ({
        ...lessonData,
        date: occurrence.date,
        isRecurring: true,
        recurringSlotId: recurringSlot.id
      }))
    })

    return { type: 'recurring', recurringSlot, firstLesson }
  })
}

/**
 * The booked lesson a teacher is logging, if there is one: the latest lesson
 * with this student that day that has started (or is about to). Without this,
 * logging created a second lesson and the booked one was marked as missed.
 */
export async function findBookedLessonToComplete(
  teacherId: string,
  studentId: string,
  loggedAt: Date,
  timezone: string
): Promise<Lesson | null> {
  return prisma.lesson.findFirst({
    where: {
      teacherId,
      studentId,
      status: { in: ['SCHEDULED', 'MISSED'] },
      date: {
        gte: toInstant(getLocalDay(loggedAt, timezone), '00:00', timezone),
        lte: addMinutes(loggedAt, 15)
      }
    },
    orderBy: { date: 'desc' }
  })
}

export async function cancelLesson(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      teacher: { include: { user: true } },
      student: { include: { user: true } }
    }
  })

  if (!lesson) {
    throw new Error('Lesson not found')
  }

  // Check if lesson has already started
  if (lesson.date <= new Date()) {
    throw new Error('Cannot cancel lessons that have already started')
  }

  // Update lesson status
  await prisma.lesson.update({
    where: { id: lessonId },
    data: { status: 'CANCELLED' }
  })

  return true
}

export async function validateAvailability(
  teacherId: string,
  availability: AvailabilitySlot[]
): Promise<{ success: boolean; error?: string }> {
  // Check for overlapping time slots on the same day
  for (let i = 0; i < availability.length; i++) {
    for (let j = i + 1; j < availability.length; j++) {
      if (availability[i].dayOfWeek === availability[j].dayOfWeek) {
        const start1 = parseTimeString(availability[i].startTime)
        const end1 = parseTimeString(availability[i].endTime)
        const start2 = parseTimeString(availability[j].startTime)
        const end2 = parseTimeString(availability[j].endTime)

        if (
          (start1 >= start2 && start1 < end2) ||
          (end1 > start2 && end1 <= end2) ||
          (start1 <= start2 && end1 >= end2)
        ) {
          return {
            success: false,
            error: `Overlapping time slots on ${getDayName(availability[i].dayOfWeek)}`
          }
        }
      }
    }
  }

  // Validate time format and logic
  for (const slot of availability) {
    if (!isValidTimeFormat(slot.startTime) || !isValidTimeFormat(slot.endTime)) {
      return {
        success: false,
        error: 'Invalid time format. Use HH:MM format (e.g., 09:00)'
      }
    }

    const start = parseTimeString(slot.startTime)
    const end = parseTimeString(slot.endTime)

    if (start >= end) {
      return {
        success: false,
        error: `End time must be after start time on ${getDayName(slot.dayOfWeek)}`
      }
    }
  }

  return { success: true }
}

export async function validateLessonSettings(settings: {
  allows30Min: boolean
  allows60Min: boolean
  price30Min: number
  price60Min: number
  advanceBookingDays: number
}): Promise<{ success: boolean; error?: string }> {
  // At least one duration must be allowed
  if (!settings.allows30Min && !settings.allows60Min) {
    return { success: false, error: 'At least one lesson duration must be enabled' }
  }

  // Validate prices
  if (settings.allows30Min && settings.price30Min <= 0) {
    return { success: false, error: '30-minute lesson price must be greater than 0' }
  }

  if (settings.allows60Min && settings.price60Min <= 0) {
    return { success: false, error: '60-minute lesson price must be greater than 0' }
  }

  // Validate advance booking days
  if (settings.advanceBookingDays < 1 || settings.advanceBookingDays > 90) {
    return { success: false, error: 'Advance booking must be between 1 and 90 days' }
  }

  return { success: true }
}

export async function checkSchedulingConflicts(
  teacherId: string,
  startDate: Date,
  endDate: Date
): Promise<{
  hasConflicts: boolean
  conflicts: {
    lessons: number
  }
}> {
  const teacher = await prisma.teacherProfile.findUnique({
    where: { id: teacherId },
    include: {
      lessons: {
        where: {
          AND: [
            { date: { gte: startDate } },
            { date: { lte: endDate } },
            { status: { in: ['SCHEDULED'] } }
          ]
        }
      }
    }
  })

  if (!teacher) {
    return {
      hasConflicts: false,
      conflicts: { lessons: 0 }
    }
  }

  return {
    hasConflicts: teacher.lessons.length > 0,
    conflicts: {
      lessons: teacher.lessons.length
    }
  }
}

// Helper functions
function parseTimeString(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function isValidTimeFormat(time: string): boolean {
  const regex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
  return regex.test(time)
}

function getDayName(dayOfWeek: number): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  return days[dayOfWeek]
}

export function validateTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone })
    return true
  } catch {
    return false
  }
}