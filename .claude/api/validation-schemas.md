# Validation

Shared Zod schemas are in `lib/validations.ts`, grouped by feature. Check there before writing a new one, and read the schema itself for its fields.

- For new routes, use `safeParse`. Some older routes use `parse` or check fields by hand; leave them unless you're already changing their validation.
- Put a schema in `lib/validations.ts` if a form and a route share it. A schema used by one route can stay in that route, as in `book-for-student`.
- Get types with `z.infer<typeof schema>` instead of writing them separately.
- File uploads arrive as `FormData`. Check them with `validateFile` in `lib/blob-storage.ts`.
- Validation doesn't make HTML safe. Sanitize rich text after validating it.

`/api/auth/register` has its own `registerSchema`, which is different from the one in `lib/validations.ts`. Check which one applies before changing registration rules.
