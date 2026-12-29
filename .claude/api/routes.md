# API Routes

Every route under `app/api` should:

1. Check the session: 401 if missing.
2. Check the role: 403 if wrong.
3. Check that the user may access this record, using `lib/ownership.ts`.
4. Validate input with Zod: 400 if invalid.
5. Sanitize text from users before saving it.
6. Log unexpected errors and return a generic 500.

## Pattern for new routes

```typescript
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return createAuthErrorResponse();

    const { id } = await params;
    const record = await prisma.libraryItem.findUnique({ where: { id } });
    if (!record) return createNotFoundResponse("Library item");
    if (!isOwnTeacherProfile(session.user, record.teacherId)) {
      return createForbiddenResponse();
    }

    const result = updateLibraryItemSchema.safeParse(await request.json());
    if (!result.success) return createValidationErrorResponse(result.error);

    // ...update using result.data
    return createSuccessResponse(updated);
  } catch (error) {
    apiLog.error("Failed to update library item", {
      error: error instanceof Error ? error.message : String(error),
    });
    return createErrorResponse("Internal server error");
  }
}
```

The response helpers are in `lib/api-responses.ts`. Older routes return plain `NextResponse.json()` with different shapes. When you edit one, keep its response shape, because the frontend depends on it.

Some older routes catch every error and return `error.message` with a 400. Don't copy that: it can expose database errors. Return a 400 only for a `ZodError`.

## Helpers

| Need | Use |
| --- | --- |
| Rate limit, login and role checks in one place | `withApiMiddleware` in `lib/api-wrapper.ts` |
| Clean rich text or plain text | `sanitizeRichText`, `sanitizePlainText` in `lib/sanitize.ts` |
| Retry a dropped database connection | `dbQuery`, or `criticalDbQuery` for writes that matter, in `lib/db-with-retry.ts` |
| Prevent two edits overwriting each other | `lib/optimistic-locking.ts`, for models with a `version` field |
| Pagination | `lib/pagination.ts` |
| Caching and invalidation | `lib/cache.ts` |
| Request size limits | `REQUEST_LIMITS` in `lib/request-validation.ts`, and `middleware.ts` |

Two things to know about `withApiMiddleware`:

- `requireRole` also lets admins through, so it doesn't replace an ownership check.
- It checks CSRF tokens unless `skipCSRF` is set, and many existing routes set it. Don't add `skipCSRF` to a route that changes data without raising it with me.

After changing data, invalidate the caches that show it (`revalidatePath`, or the helpers in `lib/cache.ts`).

## Recommendation pictures

A picture is optional. `Recommendation.imageUrl` is null without one, and the category's icon is shown instead.

| Route | Purpose |
| --- | --- |
| `GET /api/recommendations/[id]/image` | Sends the picture, for the teacher and their current students |
| `PUT /api/recommendations/[id]/image` | Adds or replaces the picture: `FormData` with a `file` (JPG, PNG or WebP, up to 2 MB) |
| `DELETE /api/recommendations/[id]/image` | Removes it |

The form shrinks the picture first (`lib/shrink-image.ts`), because phone photos are over the limit. The stored address is private and the security policy blocks images from S3, so pages use `getImagePath()` from `lib/recommendation-image.ts`.

## Emails

Send notification emails without letting a failure affect the response. See `.claude/architecture/email-system.md`.
