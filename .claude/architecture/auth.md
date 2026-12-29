# Authentication and Authorization

NextAuth v4 with the credentials provider, bcrypt passwords and JWT sessions that last 7 days. The configuration is in `lib/auth.ts`.

## Session

`session.user` holds `id`, `email`, `name`, `role`, `isAdmin`, `teacherProfile` and `studentProfile`. The profiles are copied into the token at login, so they can be days old. Read from the database when a stale value would matter, such as which teacher a student belongs to or which store a teacher owns. The token has no store information.

Admin claims are the exception: they are re-checked against the database each time the token is read, so revoking admin access takes effect immediately.

## Layers of protection

1. **Middleware** (`middleware.ts`) requires a login everywhere except public routes and restricts these paths:
   - `/admin`, `/api/admin`: admin access
   - `/students`, `/invoices`, `/scheduling`, `/dashboard/teacher`, `/api/teacher/`: teachers and `ADMIN`
   - `/store`, `/api/store/`: teachers. Middleware can't query the database, so the store layout and routes check for the store owner
   - `/dashboard/student`: students and `ADMIN`
   - `/api/test/`, `/api/debug/`: return 404 in production
2. **Pages** check for themselves. For example, `/lessons/new` is not restricted by middleware; the page redirects non-teachers. `app/(dashboard)/admin/layout.tsx` guards the admin pages.
3. **API routes** check the session, the role and record ownership.

A role check doesn't say whose record it is. Use the helpers in `lib/ownership.ts` for any record loaded by ID.

`lib/teacher-route.ts` has wrappers for API routes: `teacherRoute`, `storeOwnerRoute` and `platformOwnerRoute`. They check the session and role, and turn a `RouteError` into a response. The handler still checks who owns the record.

`canReadSharedLesson` gives a student's current teacher read-only access to lessons the previous teacher shared. Never use it to allow a change.

## Passwords and caching

- Prisma leaves `User.password` out of query results (`lib/prisma-omit.ts`). Code that verifies a password asks for it with `omit: { password: false }`.
- API responses are `private, no-store` by default (`next.config.js`), because the CDN caches by URL and not by user. Only `/api/teachers` is public.

CSRF checking is turned off in middleware because it didn't work in the Edge Runtime. `withApiMiddleware` applies it unless a route sets `skipCSRF`.

## Creating accounts

- **Teachers** register themselves. `/api/auth/register` only creates teachers. Store invitations and transfer requests also lead here when the teacher has no account, then return them to the link they opened.
- **Students** are invited by a teacher and set their password from the invitation, or are created by an admin.
