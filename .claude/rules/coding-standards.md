# Coding Standards

Follow the patterns already in the codebase, even where general best practice differs.

## Ask before proceeding

Stop and give me the options, their tradeoffs and your recommendation when a change would:

- add a dependency
- change auth, permissions or what data is exposed
- change the Prisma schema or need a migration
- break an interface that other code depends on

For other choices, pick the option that fits the codebase and mention it.

## TypeScript

- Use `unknown` with narrowing instead of `any`.
- Use Prisma's generated types for database records and `z.infer` for validated input.
- Put shared types in `types/index.ts`.

## Next.js

- This is NextAuth **v4**: `getServerSession(authOptions)` on the server, `useSession` from `next-auth/react` on the client. Don't use v5 APIs.
- In Next.js 15, `params` is a Promise. Await it.
- Use Server Components by default, with `"use client"` only for forms, hooks or interactivity.
- Put mutations in API routes under `app/api`. The app has no Server Actions.
- Import with the `@/` alias.

## Errors and logging

- Validate input at the API boundary with Zod.
- Show users a friendly message. Never return a raw `error.message` from an unexpected error, because it can expose database details.
- Log with the loggers in `lib/logger.ts`, not `console`. Middleware is the exception: Winston doesn't run in the Edge Runtime.
