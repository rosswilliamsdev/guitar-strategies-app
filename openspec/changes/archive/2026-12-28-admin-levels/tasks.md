Each task is meant to take 1–2 hours. "Done when" is the acceptance check.

## 1. Teacher-level student management (phase 1)

- [x] 1.1 [P0][backend] Extract student deletion into `lib/student-deletion.ts` and use it in `app/api/admin/students/[id]/route.ts`. The current route passes the user ID where `studentId` expects a profile ID. Done when tests show related records are deleted and invoices are kept with the student's name and email.
- [x] 1.2 [P0][backend] Block teacher deletion when any student is assigned, in `app/api/admin/teachers/[id]/route.ts`. Done when a test with only inactive students gets a 400 and nothing is deleted.
- [x] 1.3 [P0][backend] Add `DELETE /api/students/[id]` for the student's own teacher. Needs 1.1. Done when another teacher gets a 404.
- [x] 1.4 [P1][frontend] Add delete with confirmation to the student page. Needs 1.3. Done when it works by keyboard and at mobile width, and says that invoices are kept.

## 2. Teacher-to-teacher handover (phase 2)

- [x] 2.1 [P0][db] Add `StudentTransfer` and `StudentTransferOffer`, with a migration. Done when the database allows only one pending offer per student.
- [x] 2.2 [P0][backend] Add `lib/student-transfer.ts` with the transaction from design decision 6. Needs 2.1. Done when tests show a failure on one student leaves all of them unchanged.
- [x] 2.3 [P0][test] Run lesson generation and monthly invoicing after a transfer. Needs 2.2. Done when neither creates records under the previous teacher from the old schedule.
- [x] 2.4 [P0][backend] Add routes to preview, send and withdraw an offer, plus the email. Needs 2.1. Done when the response is identical for emails with and without an account.
- [x] 2.5 [P0][backend] Add accept and decline routes. Needs 2.2 and 2.4. Done when tests cover wrong-account, expired, withdrawn and already-moved offers.
- [x] 2.6 [P0][backend] Add the read-only shared-notes check to `lib/ownership.ts` and use it in the lesson read and attachment download routes. Needs 2.1. Done when tests show the new teacher can't edit, and loses access when sharing is turned off or the student moves again.
- [x] 2.7 [P1][backend] Email the student and both teachers after the transaction commits. Needs 2.5. Done when a failed email is logged and the transfer stands.
- [x] 2.8 [P1][frontend] Add "Transfer student" to the student page, with the notes choice and the invoiced-lessons warning. Needs 2.4. Done when it works by keyboard and at mobile width.
- [x] 2.9 [P1][frontend] Add the accept page, including the path for people who register first. Needs 2.5. Done when a new teacher can go from the email to having the student.
- [x] 2.10 [P1][frontend] Add a list of past transfers with a notes-sharing switch. Needs 2.6. Done when switching it off takes effect on the next request.

## 3. Store data and access (phase 3)

- [x] 3.1 [P0][db] Add `Store`, `StoreMembership`, `StoreInvitation`, their enums and `StudentProfile.storeId`, with a migration. Done when the migration applies to a copy of existing data without changing any rows.
- [x] 3.2 [P0][backend] Add `lib/store-access.ts` with `getStoreOwnership` and `getStoreMembership`, both reading from the database. Needs 3.1. Done when unit tests cover an owner, a member, a non-member and an inactive store.
- [x] 3.3 [P0][backend] Restrict `/store` and `/api/store/*` to teachers in `middleware.ts`, and add `app/(dashboard)/store/layout.tsx` with the owner check. Needs 3.2. Done when a non-owner is redirected to `/dashboard`.

## 4. Platform owner: stores (phase 3)

- [x] 4.1 [P0][backend] Add store list, create, change-owner and activate/deactivate routes under `app/api/admin/stores/`. Needs 3.2. Done when tests show only the platform owner can call them and `isAdmin` never changes.
- [x] 4.2 [P1][frontend] Add `/admin/stores` and its sidebar link. Needs 4.1. Done when a store can be created and deactivated from the page.

## 5. Store owner: teachers and students (phase 3)

- [x] 5.1 [P0][backend] Add invitation create, resend and revoke routes, plus the email. Needs 3.2. Done when a resent invitation makes the earlier link stop working.
- [x] 5.2 [P0][backend] Add the invitation accept route and page. Needs 5.1. Done when tests cover expired, used, wrong-account and already-in-a-store cases.
- [x] 5.3 [P0][frontend] Return people who register from an invitation to the accept page. Needs 5.2. Done when a new teacher can go from the email to membership.
- [x] 5.4 [P0][backend] Add store teacher and student read routes that select only the fields in the spec. Needs 3.2. Done when tests confirm private students, notes and money never appear in a response.
- [x] 5.5 [P0][backend] Add deactivate, reactivate and delete routes for store students. Needs 1.1 and 3.2. Done when private and other-store students get a 404.
- [x] 5.6 [P1][frontend] Build the `/store` pages and sidebar link. Needs 5.4 and 5.5. Done when they work at mobile width and pass an accessibility check.
- [x] 5.7 [P1][full-stack] Add the store/private choice to student creation and a "share with store" action. Needs 3.2. Done when teachers without a store see no change.
- [x] 5.8 [P1][backend] Stop teachers deleting store students. Needs 1.3 and 3.1. Done when the request is rejected with the message in the spec.

## 6. Store owner transfers and departures (phase 3)

- [x] 6.1 [P0][backend] Limit handovers of store students to active members of the same store, and email the store owner. Needs 2.5 and 3.2. Done when tests cover membership ending between offer and acceptance.
- [x] 6.2 [P0][backend] Add transfer preview and confirm routes for store owners under `app/api/store/transfers/`. Needs 2.2 and 3.2. Done when the preview lists already-invoiced lesson dates without amounts.
- [x] 6.3 [P0][backend] Add request-to-leave, start-removal and finish-departure routes. Needs 6.2. Done when finishing is rejected while any store student remains.
- [x] 6.4 [P1][frontend] Build the transfer and departure screens, and "leave store" in teacher settings. Needs 6.2 and 6.3. Done when students can be split between several teachers.

## 7. Store billing (phase 4)

- [x] 7.1 [P0][db] Add `StoreInvoice` and `StoreInvoiceItem`, with a unique constraint on store and invoice number. Needs 3.1.
- [x] 7.2 [P0][backend] Add create, edit, mark-paid and cancel routes under `app/api/store/invoices/`. Needs 7.1. Done when tests cover server-side totals, simultaneous creation and paid invoices being locked.
- [x] 7.3 [P0][backend] Add read access for the billed teacher, including after they leave. Needs 7.1. Done when any other teacher gets a 404.
- [x] 7.4 [P1][frontend] Add store invoice pages for the owner and a separate section on the teacher's invoices page. Needs 7.2 and 7.3. Done when earnings totals are unchanged.
- [x] 7.5 [P1][backend] Send the store invoice email. Needs 7.2.

## 8. Before each release

- [x] 8.1 [P0][test] Add a cross-account access test for every new route, including cross-store tests for store routes, following `__tests__/api/ownership.test.ts`.
- [x] 8.2 [P0][test] Run type checking, lint, unit tests, Playwright and a production build.
- [x] 8.3 [P1][docs] Update the domain rules in `.claude/CLAUDE.md` and the auth, invoicing and overview docs.
- [x] 8.4 [P0][ops] Run `prisma migrate status` against production before the first deployment that uses `scripts/vercel-build.sh`, because it applies every pending migration, including any that were missed earlier. Settled after the fact from the build log of the first deployment (`0d92f41`, 2026-12-28): it applied only the three migrations in this change, so none had been missed.
