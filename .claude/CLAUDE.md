# Guitar Strategies

Guitar lesson management platform for guitar teachers, working alone or in a music store. Teachers manage availability, book time for students, log completed lessons, generate invoices, and track payments made directly through Venmo, PayPal or Zelle.

## Working agreement

- A request to build, fix or change something is permission to edit the files it needs. For questions, reviews and audits, report back without editing.
- Commit or push only when I ask. Each is a separate action that I initiate.

## Stack

Next.js 15 (App Router) · TypeScript 5 · Prisma 6 + Neon PostgreSQL · NextAuth v4 (JWT) · shadcn/ui + TailwindCSS 3 · Tiptap · Zod 4 · Resend · AWS S3 (file storage) · OpenAI (voice-to-notes) · Winston

The app is hosted on Vercel at `app.guitarstrategies.com`.

## Domain rules

- Teachers book **time** for students and cancel it. Students have no scheduling page: to book or cancel, they go through their teacher.
- Teachers see only their own students and records. The one exception is lesson notes a student's previous teacher chose to share, which are read-only. Being logged in as a teacher is not enough: check ownership with `lib/ownership.ts` whenever a route loads a record by ID.
- A teacher can belong to one store. Teachers bill students, and stores bill teachers.
- Store owners see only names, contact details, status and lesson counts for their store's students. They never see lesson notes, student invoices, earnings or a teacher's private students. Get the store from `lib/store-access.ts`, never from the client.
- Teachers organize library files in folders. Students see all of their current teacher's folders, read-only. Deleting a folder keeps its files and moves them to the top level. Change folders only through `lib/library-folders.ts`, which keeps their stored paths right.
- Before adding to a student's schedule, call `holdStudentAssignment()` inside the transaction, because the student may be moving to another teacher.
- Platform admin access is for the owner only. New teachers and store owners don't get it.
- Money is stored in cents.

## Commands

- `npm test`: unit tests (Vitest). The database tests in `__tests__/integration/` are skipped unless `TEST_DATABASE_URL` points to a migrated local database, and delete all its users. CI always runs them.
- `npx playwright test`: end-to-end tests
- `npx tsc --noEmit` and `npm run lint`: also run in CI
- `npm run seed`: create the test users

## Reference docs

Read these when the task touches the area. If a doc disagrees with the code, trust the code and tell me.

| Area | Location |
| --- | --- |
| Architecture: overview, auth, stores and transfers, scheduling, invoicing, library, email | `.claude/architecture/` |
| Database models | `prisma/schema.prisma` |
| API routes and validation | `.claude/api/` |
| Curriculums vs checklists, roadmap | `.claude/features/` |
| Design system, accessibility | `.claude/design/` |
| Environment variables, logging | `.claude/infrastructure/` |
| Tests | `.claude/testing/test-organization.md` |
