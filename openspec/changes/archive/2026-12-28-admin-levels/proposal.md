## Why

Admin access is now limited to the platform owner, which leaves music stores with no way to manage their own teachers. Stores need a level between the platform owner and the teacher, scoped to one store.

An earlier organization feature (`af8b18b`, removed in `a2a9ba7`) let teachers pick any organization from a dropdown at signup, made membership permanent, and gave founders the platform-wide admin flag. This change avoids all three.

## What Changes

Three levels:

| Level | Page | Manages |
| --- | --- | --- |
| Platform owner | `/admin` | Stores, and everything the admin area covers today |
| Store owner | `/store` | Teachers and students of their own store |
| Teacher | `/students` | Their own students |

- The platform owner creates stores and names each store's owner.
- Store owners invite teachers by email. Teachers choose whether to accept.
- Each student is either a **store student** or the teacher's **private student**. Store owners never see private students.
- Any teacher can hand a student over to another teacher, who must accept. The sending teacher chooses whether to share past lesson notes.
- When a teacher leaves a store, the store owner moves that teacher's store students to other teachers in the store.
- Teachers keep billing students. Stores bill teachers with a separate kind of invoice.
- Teachers can permanently delete their own private students. Today only the platform owner can delete students.

Teachers who don't belong to a store see no change apart from the delete and hand-over options.

## Capabilities

### New Capabilities

- `platform-administration`: platform owner creates stores, assigns store owners and deactivates stores
- `teacher-student-management`: teachers delete their own private students
- `store-management`: store access, invitations, membership, and what a store owner can see
- `student-transfer`: teacher-to-teacher handovers, transfers by a store owner, and the process for a teacher leaving a store
- `store-billing`: invoices from a store to its teachers

### Modified Capabilities

None. The existing specs (`last-lesson-context`, `production-grade-improvements`) are unaffected.

## Non-goals

- Self-serve store signup
- Teachers belonging to more than one store, or stores with more than one owner
- Stores billing students, or taking a share of student payments
- Payment processing: stores mark invoices as paid, as teachers do today
- Shared store libraries or curriculums
- Store branding

## Impact

- **Database**: seven new tables and one nullable column, `StudentProfile.storeId`. All additions, so existing rows are unchanged.
- **Permissions**: a new store-scoped check beside `lib/ownership.ts`. Platform admin checks don't change.
- **Pages and APIs**: new `/store` and `/api/store/*`, a stores section in `/admin`, and small changes to student creation and `/students`.
- **Email**: student handover, student transfer, store invitation and store invoice messages.
- **Docs**: the "every teacher is independent" rule in `.claude/CLAUDE.md`, plus the auth and invoicing docs.
- **Dependencies**: none added. Builds on `fix/owner-only-admin-and-ownership-checks`, which must merge first.
