# Stores and Student Transfers

The full design and its reasons are in `openspec/changes/archive/2026-12-28-admin-levels/design.md`.

## Levels

| Level | How it's stored | Can do |
| --- | --- | --- |
| Platform owner | `ADMIN` role or `TeacherProfile.isAdmin` | Create stores, choose their owners, deactivate them |
| Store owner | `StoreMembership.role` is `OWNER` | Manage their store's teachers and students, bill teachers |
| Teacher | `TeacherProfile` | Manage their own students |

## Store and private students

`StudentProfile.storeId` is null for private students. A teacher who joins a store keeps their existing students private unless they share them. For new students, they choose.

Owning a store gives no access to lessons, invoices or student pages. Store pages read from `lib/store-data.ts`, which selects only the fields owners may see. A record from another store returns 404.

## Moving a student

| | Teacher handover | Store owner transfer |
| --- | --- | --- |
| Students | Private, or store students within the same store | Store students |
| New teacher accepts | Yes, by email link within 7 days | No |
| Routes | `/api/student-transfers/offers` | `/api/store/transfers` |

Both end in `transferStudents()` in `lib/student-transfer.ts`. In one Serializable transaction it changes the student's teacher, cancels the old teacher's weekly slots, subscriptions and future lessons with them, and records a `StudentTransfer`. If one student fails, none move.

- Past lessons and invoices stay with the old teacher. The new teacher books new times.
- The person starting the transfer is warned about future lessons that are already on an invoice.
- When two changes collide, one gets a 409 and can be retried.

Lesson notes stay private unless the old teacher shares them. Sharing is read-only, can be turned off, and ends if the student moves again.

## Joining and leaving a store

Store owners invite teachers by email. A teacher can belong to one store.

Either side can start a departure, which sets the membership to `LEAVING`. The owner can finish it only when the teacher has no store students left, including inactive ones. The teacher keeps their private students.

## Links and deletion

- Invitation and transfer links hold a random token. The database stores only its hash.
- Teachers can delete private students, and store owners can delete store students. Use `deleteStudent()` and `deleteLessonFiles()` in `lib/student-deletion.ts`.
- A teacher can't be deleted while they have students, have transferred any, or own a store. Deactivate them instead.
