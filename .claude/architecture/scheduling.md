# Scheduling System

## Overview

Complete internal scheduling system. Teachers manage weekly availability directly in the app and book time slots for students.

## How It Works

1. **Availability Setup** (`/settings`): Teachers configure weekly time slots per day, lesson durations (30/60 min), pricing, and advance booking limits
2. **Booking** (`/schedule`): Teachers click an open time to book a student for 30 or 60 minutes — single lessons or recurring weekly series
3. **Teaching**: Lesson happens in person/online
4. **Logging** (`/lessons/new`): Teacher logs the lesson — select student, add rich text notes. If the student had a lesson booked that day which has started, that lesson is completed. Otherwise a new 30-minute lesson is recorded
5. **Tracking**: All data stored for progress tracking and billing

## Technical Details

- 30-minute slot standardization for all bookings
- Availability and weekly slots are wall-clock times in the teacher's timezone. Lessons are stored in UTC. Convert with `lib/schedule-time.ts`, never `getDay()`, `getHours()` or `addWeeks()`, which break across timezones and daylight saving changes
- All booking goes through `bookLesson` in `lib/scheduler.ts`. It and lesson generation lock the teacher's row (`lockTeacherSchedule`), so two writes can't take the same time
- Anything that adds to a student's schedule calls `holdStudentAssignment` (`lib/ownership.ts`) inside its transaction. If the student is moving to another teacher at that moment, either the booking or the transfer is refused. See `stores-and-transfers.md`
- A weekly slot starts at its first lesson. Cancelled weeks are not generated again, and weeks where the time is already taken are skipped
- A recurring booking creates a weekly `RecurringSlot` with no end date and about 12 weeks of lessons. `/api/cron/generate-lessons` runs daily (`vercel.json`) and adds later ones

## Key Principle

Only **teachers** book and cancel time. Students have no scheduling page (`middleware.ts` keeps them out of `/scheduling`) and go through their teacher.
