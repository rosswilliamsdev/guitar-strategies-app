# Architecture Overview

## Teachers and stores

Teachers manage their own students and can work alone or belong to one store. A store owner manages the store's teachers and students, and bills the teachers. See `stores-and-transfers.md`.

This isn't the earlier multi-organization design, which was removed. Some old migrations still mention organizations.

## Roles

- **TEACHER**: manages their own students, lessons, invoices, library, curriculums and recommendations.
- **STUDENT**: belongs to one teacher. Views their schedule, lessons, recommendations and curriculums, and manages their own checklists.
- **ADMIN**: platform-wide access, for the owner only.

A store owner isn't a separate role. They are a `TEACHER` with an `OWNER` row in `StoreMembership`.

A teacher can also hold admin access through `TeacherProfile.isAdmin`. It defaults to false, registration doesn't grant it, and `scripts/set-platform-owner.ts` assigns it to one teacher.

## Hosting and services

| Concern | Service |
| --- | --- |
| App hosting | Vercel (`app.guitarstrategies.com`) |
| Database | Neon PostgreSQL |
| File storage | AWS S3 |
| Email | Resend |
| Voice-to-notes | OpenAI |
| Cache and rate limiting | Redis when `REDIS_URL` is set in production |

The marketing site at `guitarstrategies.com` is separate and hosted on GitHub Pages.

`lib/blob-storage.ts` is the S3 client. Its name and function names date from Vercel Blob.

`next.config.js` uses `output: "standalone"`. A standalone build doesn't include `public/` or `.next/static`, so copy them in before running it (`npm run build:standalone`). Without them, CSS and JavaScript return 404.

`components/providers/navigation-keep-alive.tsx` works around a React bug in Next.js 15 that sometimes leaves a page change or refresh loaded but not shown. Remove it after upgrading to a version with [React's fix](https://github.com/react/react/issues/37805).

## Deployment

Vercel deploys `main` to production by running `scripts/vercel-build.sh`. It builds the app, then applies pending migrations over the direct database connection. If either step fails, the deployment stops and the current version stays live.

- Only `main` deploys. `git.deploymentEnabled` in `vercel.json` turns off automatic preview deployments for every other branch. A preview deployed by hand doesn't run migrations.
- Until the new version goes live, the old one runs against the migrated database. Add columns and tables first, and remove old ones in a later deployment.
- `vercel.json` schedules `/api/cron/generate-lessons` daily. Set `CRON_SECRET` in production: without it, anyone can call that route.

## Key files

| Path | Purpose |
| --- | --- |
| `prisma/schema.prisma` | Database models |
| `middleware.ts` | Route protection, request size limits, security headers |
| `lib/auth.ts` | NextAuth configuration |
| `lib/ownership.ts` | Checks on who may access a record |
| `lib/validations.ts` | Shared Zod schemas |
| `lib/api-wrapper.ts`, `lib/api-responses.ts` | API route helpers |
| `lib/teacher-route.ts` | API route wrappers for teachers, store owners and the platform owner |
| `lib/store-access.ts` | Store membership and ownership |
| `lib/student-transfer.ts` | Moving students between teachers |
| `lib/scheduler.ts` | Slots, booking and conflicts |
| `lib/invoice-automation.ts` | Automatic invoices |
| `components/ui/` | shadcn/ui components |
