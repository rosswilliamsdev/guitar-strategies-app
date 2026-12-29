# Tests

| Type | Framework | Location | Run |
| --- | --- | --- | --- |
| Unit and API | Vitest | `__tests__/**/*.test.ts` | `npm test` |
| Database | Vitest | `__tests__/integration/*.test.ts` | `TEST_DATABASE_URL=... npm test` |
| End-to-end | Playwright | `tests/**/*.spec.ts` | `npx playwright test` |

Keep the two apart. Vitest only picks up `__tests__/`, because it fails if it loads a Playwright spec.

- CI runs all three. End-to-end tests use `playwright.config.ci.ts` there: Chromium only, against a production build.
- `playwright/global-setup.ts` signs in as the seeded users and saves their sessions for the specs to reuse, so its credentials must match `prisma/seed.ts`.
- In end-to-end tests, wait for something visible, such as a URL or text, not for an API response.
- Find elements by role (`getByRole`) rather than `getByLabel`. While a page loads, it can briefly hold a second, hidden copy of its content, which `getByRole` ignores.
- API tests need `next/cache` mocked, because `revalidatePath` doesn't work under Vitest.
- When a route loads records by ID, test that another teacher's record is refused. See `__tests__/api/ownership.test.ts`.
- The database tests delete all users, so they only accept a local database and need it migrated first. Without `TEST_DATABASE_URL` they are skipped. CI runs them in their own job, which fails if any are skipped.

## Checks and merging

| Check | Workflow | Covers |
| --- | --- | --- |
| `quality / quality` | `checks.yml` | Types, lint, unit and API tests, build |
| `database / database` | `checks.yml` | Migrations and database tests |
| `e2e / e2e` | `checks.yml` | End-to-end tests |

The steps are shared workflows from [software-factory](https://github.com/rosswilliamsdev/software-factory), pinned to an exact version that Dependabot updates. A check fails if no tests ran or any were skipped. To allow a skip, list the test's full name in `allowed-skips` in `checks.yml`.

`audit.yml` checks dependencies daily and when they change. Don't make it a required check: a new advisory would block unrelated PRs, and PRs that don't trigger it would wait forever.

No workflow uses repository secrets, because GitHub withholds them from Dependabot.

### Protection for `main`

These settings are in GitHub under Settings → Branches, not in the repository:

- Changes arrive by pull request, with no approvals required. Authors can't approve their own.
- `quality / quality`, `database / database` and `e2e / e2e` must pass, and the branch must be up to date with `main`.
- The rules apply to administrators. Force pushes and deletion are blocked.

If you rename one of these jobs, update the settings too. Otherwise every PR waits for a check that no longer runs.

In an emergency, the owner turns off "Do not allow bypassing the above settings", merges, then turns it back on.
