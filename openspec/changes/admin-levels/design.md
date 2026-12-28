## Context

- `TeacherProfile.isAdmin` marks the platform owner. It opens every admin page and API, so it can't be reused for store owners.
- A student has exactly one teacher (`StudentProfile.teacherId`), and lessons, recurring slots, subscriptions and invoices each store their own `teacherId`.
- Lesson generation and monthly invoicing work from active `RecurringSlot` rows. They don't check that the student is still assigned to the slot's teacher.
- Session tokens can be days old, so they can't be trusted for store membership.

Settled before this spec: teachers bill students, stores bill teachers, and the store owner redistributes a departing teacher's students.

## Goals / Non-Goals

**Goals:**
- A store owner can act only within their own store.
- Moving a student leaves no lessons or billing running under the old teacher.
- Teachers without a store are unaffected.
- Each phase can ship by itself.

**Non-Goals:** see the proposal.

## Decisions

### 1. Membership table, not another flag

```prisma
model Store {
  id       String  @id @default(cuid())
  name     String
  isActive Boolean @default(true)
  lastInvoiceNumber Int @default(0)
}

model StoreMembership {
  id        String                @id @default(cuid())
  storeId   String
  teacherId String                @unique   // one store per teacher
  role      StoreRole             // OWNER | TEACHER
  status    StoreMembershipStatus // ACTIVE | LEAVING
  joinedAt  DateTime              @default(now())
}
```

A flag says someone is a store owner but not of which store. That gap is how the old organization founders ended up with platform-wide access. The row is deleted when a teacher leaves; transfers and store invoices keep the history.

The database doesn't enforce one owner per store, because Prisma can't express that rule. Creating a store and changing its owner each happen in one transaction that keeps exactly one.

### 2. Store owners have a teacher account

A store owner is a `TEACHER` user with an `OWNER` membership, even if they have no students. Many will teach, and this avoids a new `Role` value that every existing role check would need to handle. The cost is that a non-teaching owner sees some empty teacher pages.

### 3. Membership is read from the database on every request

`lib/store-access.ts` provides `getStoreOwnership(teacherId)`, which returns the active store the user owns or `null`. Every `/store` page and `/api/store/*` route uses that store's ID in its query and never accepts a store ID from the client. Records outside the store return 404, so their existence isn't revealed.

Middleware only checks that the user is a teacher, because it can't query the database. Owning a store doesn't widen the ownership helpers: **owning a store doesn't grant access to lessons, invoices or student pages.** Store owners get the fields listed in the spec from store routes only.

### 4. Students are store students or private students

`StudentProfile.storeId` is null for private students. Joining a store doesn't change a teacher's existing students. For students added while in a store, the teacher chooses, and "store student" is preselected.

*Alternative:* treat all of a member's students as the store's. Simpler, but a teacher who joins and later leaves would lose students they brought with them.

### 5. Handovers are offered and accepted; store owners transfer directly

There are two ways to move a student, and both end in the same transaction:

| | Teacher handover | Store owner transfer |
| --- | --- | --- |
| Started by | The student's current teacher | The store owner |
| Which students | Private students; store students within the same store | Store students |
| New teacher | Any teacher, by email; for store students, an active member of the store | An active member of the store |
| New teacher must accept | Yes, within 7 days | No |

A handover is a `StudentTransferOffer` (student, sender, recipient email, token hash, notes choice, expiry). `studentId` is unique, so a student has at most one offer. There's no status: the row is deleted when the offer is accepted, declined or withdrawn. Offer and invitation links hold a random token, and only its SHA-256 hash is stored. Nothing about the student's assignment changes until it's accepted. The sender always sees the same confirmation, whether or not the email has an account, so the form can't be used to find out who uses the app.

Handovers of store students don't need the store owner's approval, because the student stays in the store. The store owner is emailed.

### 6. A transfer ends the old schedule

`lib/student-transfer.ts` does this in one transaction for each student:

1. Update `teacherId`, only if it still matches the expected current teacher.
2. Cancel the old teacher's active recurring slots and subscriptions for that student.
3. Cancel that teacher's future scheduled lessons with the student.
4. Remove any unused `StudentInvitation` from the old teacher, and cancel any other pending handover offer.
5. Write a `StudentTransfer` row (student, from, to, who, when, whether notes are shared).

Transfers run at Serializable isolation, and a conflict returns a 409. Emails go out after the response, using `after()`, so slow retries don't hold up the page. The new teacher then books new times.

*Alternative:* move the slots across. Rejected because the new teacher's availability and prices differ, and it could double-book them.

Past lessons and existing invoices stay with the teacher who taught and billed them.

### 7. The previous teacher decides whether to share lesson notes

`StudentTransfer.sharesHistory` is off unless the previous teacher turns it on, either in the handover offer or later from their list of past transfers. They can also turn it off again. A store owner can't set it, because they can't see the notes either.

When it's on, the student's current teacher can read, but not change, the lessons that teacher gave the student before the transfer, including attachments and links. Access ends if the student moves on again. This is a separate read-only check in `lib/ownership.ts`; `canAccessLesson` stays as it is, so routes that edit lessons aren't widened by accident.

### 8. Store invoices are separate tables

`StoreInvoice` and `StoreInvoiceItem` store amounts in cents and reuse the `InvoiceStatus` enum. Reusing `Invoice` would mix money a teacher owes into the totals of what they've earned, since `Invoice.teacherId` means the teacher being paid.

The store owner enters line items by hand. This works for rent, a flat fee or a percentage, and doesn't require showing the store what teachers earn.

Invoice numbers come from `Store.lastInvoiceNumber`, which is incremented in the same transaction, so simultaneous invoices can't share a number.

`StoreInvoice` keeps the teacher's name and uses `onDelete: SetNull`, so deleting an account doesn't erase the store's records.

## Risks / Trade-offs

- **Students may have paid the old teacher for lessons a transfer cancels** → The confirmation step lists future lessons that are already on an invoice. The teacher settles any refund with the student directly, since the app doesn't hold money.
- **A bug in store scoping exposes another store's data** → One shared helper, no store ID from the client, and cross-store tests for every store route.
- **Deleting a teacher also deletes their inactive students** → `StudentProfile.teacher` cascades, and the current check only blocks on *active* students. The teacher delete route must block on any student. It also blocks if the teacher has transferred a student, because deleting the teacher would erase that student's past lessons and invoices.
- **A booking can overlap a transfer** → Everything that adds to a student's schedule calls `holdStudentAssignment()` inside its transaction. If the transfer commits first, the booking is refused. If the booking commits first, the transfer gets a 409 and can be retried, which then cancels the new lessons too.
- **Migrations don't run on Vercel** → `vercel-build` passes `--skip-generate` to `prisma migrate deploy`, which rejects it, and then continues building. Apply migrations another way or fix the script before releasing. Check `prisma migrate status` against production after each deploy.
- **A student is handed to the wrong person** → The offer shows the recipient's email for confirmation, can be withdrawn while pending, and shows the recipient only the student's name and instrument until they accept.
- **A shared note was never meant for a colleague** → Sharing is off by default, chosen by the teacher who wrote the notes, and can be turned off.

- **Browsers and the CDN can serve old API responses** → API responses are `private, no-store` (`95f4cd0`, merged from `fix/scheduling-bugs`). Otherwise a teacher could still see notes after sharing is turned off.

## Migration Plan

| Phase | Contents | Depends on |
| --- | --- | --- |
| 1 | Teachers delete private students; safer teacher deletion | Security fix merged |
| 2 | Teacher-to-teacher handovers | Phase 1 |
| 3 | Stores, membership, invitations, `/store`, store owner transfers and departures | Phase 2 |
| 4 | Store billing | Phase 3 |

Phases 1 and 2 don't involve stores. All schema changes are additions, so rolling back means redeploying the previous version and leaving the new tables unused.

## Decided by the owner (2026-12-27)

- This is a personal project with no store waiting for it, so there's no deadline and no customer to check assumptions with.
- Store owners see names, contact details, status and lesson counts. They don't see lesson notes, student invoices or earnings.
- Teachers keep the students they brought to a store.
- Teachers can transfer a student to another teacher's account.
- Store owners type invoice amounts by hand, because every store charges differently.
- Students don't have to agree to a transfer. They're emailed when it completes.

## Open Questions

None.
